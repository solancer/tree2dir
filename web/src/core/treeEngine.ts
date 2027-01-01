import JSZip from 'jszip';
import type {
  ParsedTree,
  ScriptFormat,
  TreeNode,
  TreeStats,
  ValidationIssue,
  ValidationResult,
} from './types';

// Mirrors upstream tree2dir invalid character rules (Windows + POSIX safety)
const INVALID_NAME_CHARS = /[<>:"|?*\\/\x00-\x1F]/;
const RESERVED_WINDOWS_NAMES = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..*)?$/i;

let idCounter = 0;
function nextNodeId(path: string): string {
  idCounter += 1;
  return `${path}::${idCounter}`;
}

/**
 * Strips inline comments beginning with " #" (mirrors src/utils/removeComments.ts).
 */
export function removeComments(input: string): string {
  return input
    .split('\n')
    .map((line) => {
      const commentIndex = line.indexOf(' #');
      if (commentIndex !== -1) {
        return line.substring(0, commentIndex).replace(/\s+$/, '');
      }
      if (/^\s*#/.test(line)) {
        return '';
      }
      return line;
    })
    .join('\n');
}

/**
 * Normalizes line endings, tabs, and common ASCII branch variants (like +-- or `--).
 */
export function normalizeAsciiInput(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\t/g, '    ')
    // Support plain ASCII fallbacks commonly emitted by Windows `tree /A` or some LLMs
    .replace(/\|-- /g, '├── ')
    .replace(/\+-- /g, '├── ')
    .replace(/`-- /g, '└── ')
    .replace(/\\-- /g, '└── ')
    .replace(/^([│| ]+)(?=├──|└──)/gm, (prefix) => prefix.replace(/\|/g, '│'));
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name;
}

/**
 * Parses an ASCII directory tree into a structured AST with full validation and stats.
 * Supports Unicode box-drawing (`├──`, `└──`, `│`), plain ASCII fallbacks (`|--`, `` `-- ``),
 * and simple indented lists.
 */
export function parseTree(rawInput: string, stripComments = true): ParsedTree {
  idCounter = 0;
  const cleaned = stripComments ? removeComments(rawInput) : rawInput;
  const normalized = normalizeAsciiInput(cleaned);
  const rawLines = normalized.split('\n').map((l) => l.replace(/\s+$/, ''));
  const lines = rawLines.filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return {
      baseFolder: null,
      nodes: [],
      validation: {
        isValid: true,
        errors: [],
        warnings: [],
      },
      stats: { directories: 0, files: 0, maxDepth: 0, emptyDirectories: 0 },
    };
  }

  let baseFolder: string | null = null;
  const nodes: TreeNode[] = [];
  const stack: Array<{ node: TreeNode; level: number; path: string }> = [];
  const extraErrors: ValidationIssue[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // Detect optional root directory header (first non-empty line with no branch markers)
    if (i === 0 && !/(├──|└──)/.test(line)) {
      const trimmed = line.trim();
      const withoutSlash = trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
      if (withoutSlash && withoutSlash !== '.') {
        if (withoutSlash.includes('..') || INVALID_NAME_CHARS.test(withoutSlash)) {
          extraErrors.push({
            level: 'error',
            code: 'invalid-root',
            path: withoutSlash,
            message: `Invalid root folder name: "${withoutSlash}"`,
          });
        } else {
          baseFolder = withoutSlash;
        }
      }
      continue;
    }

    let level = 0;
    let content = '';

    const branchMatch = line.match(/^([│ \t]*)(├──|└──)\s*(.+)$/);
    if (branchMatch) {
      const prefix = branchMatch[1];
      // Count 4-space / `│   ` indentation steps accurately
      const normalizedPrefix = prefix.replace(/│/g, '|');
      level = Math.round(normalizedPrefix.length / 4);
      content = branchMatch[3].trim();
    } else if (/^\s+/.test(line)) {
      // Allow plain indented tree lines when users paste simple outlines
      const leadingSpaces = (line.match(/^(\s+)/) || ['', ''])[1].length;
      level = Math.max(0, Math.floor(leadingSpaces / 2) - (baseFolder ? 1 : 0));
      content = line.trim();
    } else {
      // Root-level item without branch marker
      content = line.trim();
      level = 0;
    }

    if (!content) continue;

    // Ignore Windows `tree` footer summary lines like "12 directories, 34 files"
    if (/^\d+\s+(director(y|ies)|folders?)(,\s*\d+\s+files?)?$/i.test(content)) {
      continue;
    }

    const isDirectory = content.endsWith('/');
    const nodeName = isDirectory ? content.slice(0, -1).trim() : content;
    if (!nodeName) continue;

    while (stack.length > 0 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }

    const parentPath = stack.length > 0 ? stack[stack.length - 1].path : baseFolder || '';
    const fullPath = joinPath(parentPath, nodeName);

    const node: TreeNode = {
      id: nextNodeId(fullPath),
      type: isDirectory ? 'directory' : 'file',
      name: nodeName,
      children: isDirectory ? [] : undefined,
    };

    if (stack.length === 0) {
      nodes.push(node);
    } else {
      const parent = stack[stack.length - 1].node;
      if (!parent.children) {
        parent.children = [];
      }
      parent.children.push(node);
    }

    if (isDirectory) {
      stack.push({ node, level, path: fullPath });
    }
  }

  const validation = validateNodes(nodes, baseFolder, extraErrors);
  const stats = computeStats(nodes);

  return {
    baseFolder,
    nodes,
    validation,
    stats,
  };
}

export function validateNodes(
  nodes: TreeNode[],
  baseFolder: string | null,
  initialErrors: ValidationIssue[] = []
): ValidationResult {
  const errors: ValidationIssue[] = [...initialErrors];
  const warnings: ValidationIssue[] = [];
  const seenPaths = new Set<string>();
  const lowerPaths = new Set<string>();

  function walk(node: TreeNode, parentPath: string, depth: number): void {
    const fullPath = joinPath(parentPath, node.name);

    if (seenPaths.has(fullPath)) {
      errors.push({
        level: 'error',
        code: 'duplicate',
        path: fullPath,
        message: `Duplicate path detected: ${fullPath}`,
      });
    } else {
      seenPaths.add(fullPath);
    }

    const lower = fullPath.toLowerCase();
    if (lowerPaths.has(lower) && !errors.some((e) => e.code === 'duplicate' && e.path === fullPath)) {
      warnings.push({
        level: 'warning',
        code: 'case-conflict',
        path: fullPath,
        message: `Case-sensitivity conflict on macOS/Windows: ${fullPath}`,
      });
    }
    lowerPaths.add(lower);

    if (node.name.includes('..') || node.name.includes('./')) {
      errors.push({
        level: 'error',
        code: 'traversal',
        path: fullPath,
        message: `Path traversal segment is not allowed: ${fullPath}`,
      });
    } else if (INVALID_NAME_CHARS.test(node.name)) {
      errors.push({
        level: 'error',
        code: 'invalid-char',
        path: fullPath,
        message: `Invalid character in name: ${fullPath}`,
      });
    }

    if (RESERVED_WINDOWS_NAMES.test(node.name)) {
      warnings.push({
        level: 'warning',
        code: 'reserved-name',
        path: fullPath,
        message: `Reserved filename on Windows: ${node.name}`,
      });
    }

    if (depth > 15) {
      warnings.push({
        level: 'warning',
        code: 'deep-nesting',
        path: fullPath,
        message: `Deep nesting (${depth} levels): ${fullPath}`,
      });
    }

    if (node.type === 'directory') {
      if (!node.children || node.children.length === 0) {
        warnings.push({
          level: 'warning',
          code: 'empty-dir',
          path: fullPath,
          message: `Empty directory: ${fullPath}/`,
        });
      } else {
        node.children.forEach((child) => walk(child, fullPath, depth + 1));
      }
    } else if (node.children && node.children.length > 0) {
      errors.push({
        level: 'error',
        code: 'file-children',
        path: fullPath,
        message: `File cannot contain children: ${fullPath}`,
      });
    }
  }

  nodes.forEach((node) => walk(node, baseFolder || '', 1));

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

export function computeStats(nodes: TreeNode[]): TreeStats {
  let directories = 0;
  let files = 0;
  let maxDepth = 0;
  let emptyDirectories = 0;

  function walk(list: TreeNode[], depth: number): void {
    for (const node of list) {
      if (depth > maxDepth) maxDepth = depth;
      if (node.type === 'directory') {
        directories += 1;
        if (!node.children || node.children.length === 0) {
          emptyDirectories += 1;
        } else {
          walk(node.children, depth + 1);
        }
      } else {
        files += 1;
      }
    }
  }

  walk(nodes, 1);
  return { directories, files, maxDepth, emptyDirectories };
}

/**
 * Serializes a structured TreeNode array back to clean Unicode ASCII tree format.
 */
export function serializeToAscii(nodes: TreeNode[], baseFolder: string | null): string {
  const lines: string[] = [];
  if (baseFolder) {
    lines.push(`${baseFolder}/`);
  }

  function write(list: TreeNode[], prefix: string): void {
    list.forEach((node, idx) => {
      const isLast = idx === list.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const suffix = node.type === 'directory' ? '/' : '';
      lines.push(`${prefix}${connector}${node.name}${suffix}`);
      if (node.type === 'directory' && node.children && node.children.length > 0) {
        write(node.children, `${prefix}${isLast ? '    ' : '│   '}`);
      }
    });
  }

  write(nodes, '');
  return lines.join('\n');
}

/**
 * Converts a list of relative file paths (e.g. from drag-and-drop folder picker) into ASCII tree text.
 */
export function pathsToAscii(paths: string[], fallbackRoot?: string): string {
  interface MapNode {
    name: string;
    isDir: boolean;
    children: Map<string, MapNode>;
  }

  const root = new Map<string, MapNode>();

  for (const raw of paths) {
    const clean = raw.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!clean) continue;
    const parts = clean.split('/').filter(Boolean);
    const endsWithSlash = raw.trim().endsWith('/');
    let cursor = root;

    parts.forEach((part, idx) => {
      const isLast = idx === parts.length - 1;
      const isDir = !isLast || endsWithSlash;
      if (!cursor.has(part)) {
        cursor.set(part, { name: part, isDir, children: new Map() });
      } else if (isDir) {
        cursor.get(part)!.isDir = true;
      }
      cursor = cursor.get(part)!.children;
    });
  }

  function toTreeNodes(map: Map<string, MapNode>): TreeNode[] {
    const sorted = Array.from(map.values()).sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    return sorted.map((item) => ({
      id: nextNodeId(item.name),
      type: item.isDir ? 'directory' : 'file',
      name: item.name,
      children: item.isDir ? toTreeNodes(item.children) : undefined,
    }));
  }

  const nodes = toTreeNodes(root);
  if (nodes.length === 1 && nodes[0].type === 'directory') {
    return serializeToAscii(nodes[0].children || [], nodes[0].name);
  }
  return serializeToAscii(nodes, fallbackRoot || null);
}

/**
 * Generates an immutable updated copy of nodes with a child added, renamed, or deleted.
 */
export function addChildToTree(
  nodes: TreeNode[],
  parentId: string | null,
  name: string,
  type: 'file' | 'directory'
): TreeNode[] {
  const newNode: TreeNode = {
    id: nextNodeId(name),
    type,
    name: name.trim().replace(/\/+$/, ''),
    children: type === 'directory' ? [] : undefined,
  };

  if (parentId === null) {
    return [...nodes, newNode];
  }

  function mapList(list: TreeNode[]): TreeNode[] {
    return list.map((node) => {
      if (node.id === parentId && node.type === 'directory') {
        return {
          ...node,
          children: [...(node.children || []), newNode],
        };
      }
      if (node.children) {
        return { ...node, children: mapList(node.children) };
      }
      return node;
    });
  }

  return mapList(nodes);
}

export function renameNodeInTree(nodes: TreeNode[], targetId: string, newName: string): TreeNode[] {
  const cleanName = newName.trim().replace(/\/+$/, '');
  if (!cleanName) return nodes;
  return nodes.map((node) => {
    if (node.id === targetId) {
      return { ...node, name: cleanName };
    }
    if (node.children) {
      return { ...node, children: renameNodeInTree(node.children, targetId, cleanName) };
    }
    return node;
  });
}

export function deleteNodeFromTree(nodes: TreeNode[], targetId: string): TreeNode[] {
  return nodes
    .filter((node) => node.id !== targetId)
    .map((node) => {
      if (node.children) {
        return { ...node, children: deleteNodeFromTree(node.children, targetId) };
      }
      return node;
    });
}

function escapeSh(str: string): string {
  return `'${str.replace(/'/g, `'\\''`)}'`;
}

function escapePs(str: string): string {
  return `'${str.replace(/'/g, "''")}'`;
}

export function collectPaths(
  nodes: TreeNode[],
  baseFolder: string | null
): { dirs: string[]; files: string[] } {
  const dirs: string[] = [];
  const files: string[] = [];

  if (baseFolder) {
    dirs.push(baseFolder);
  }

  function walk(list: TreeNode[], parent: string): void {
    for (const node of list) {
      const fullPath = joinPath(parent, node.name);
      if (node.type === 'directory') {
        dirs.push(fullPath);
        if (node.children && node.children.length > 0) {
          walk(node.children, fullPath);
        }
      } else {
        files.push(fullPath);
      }
    }
  }

  walk(nodes, baseFolder || '');
  return { dirs, files };
}

export function generateScript(
  nodes: TreeNode[],
  baseFolder: string | null,
  format: ScriptFormat,
  fileContents: Record<string, string> = {}
): string {
  const { dirs, files } = collectPaths(nodes, baseFolder);

  if (format === 'cli') {
    const ascii = serializeToAscii(nodes, baseFolder);
    return [
      '# Run with the official tree2dir CLI (Node.js required)',
      '# Save the ASCII tree to tree.txt, then execute:',
      'cat << \'EOF\' > tree.txt',
      ascii,
      'EOF',
      '',
      'npx tree2dir generate --file ./tree.txt',
    ].join('\n');
  }

  if (format === 'powershell') {
    const lines = ['# Generated by tree2dir web app (PowerShell)'];
    for (const dir of dirs) {
      lines.push(`New-Item -ItemType Directory -Force -Path ${escapePs(dir)} | Out-Null`);
    }
    for (const file of files) {
      const parent = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
      if (parent && !dirs.includes(parent)) {
        lines.push(`New-Item -ItemType Directory -Force -Path ${escapePs(parent)} | Out-Null`);
      }
      if (fileContents[file]) {
        lines.push(
          `Set-Content -Path ${escapePs(file)} -Value ${escapePs(fileContents[file])}`
        );
      } else {
        lines.push(`if (!(Test-Path ${escapePs(file)})) { New-Item -ItemType File -Path ${escapePs(file)} | Out-Null }`);
      }
    }
    return lines.join('\n');
  }

  // Default: Bash / POSIX shell
  const lines = ['#!/usr/bin/env bash', 'set -euo pipefail', '# Generated by tree2dir web app'];
  if (dirs.length > 0) {
    lines.push('');
    for (const dir of dirs) {
      lines.push(`mkdir -p ${escapeSh(dir)}`);
    }
  }
  if (files.length > 0) {
    lines.push('');
    for (const file of files) {
      if (fileContents[file]) {
        lines.push(`printf '%s' ${escapeSh(fileContents[file])} > ${escapeSh(file)}`);
      } else {
        lines.push(`touch ${escapeSh(file)}`);
      }
    }
  }
  return lines.join('\n');
}

/**
 * Packages the parsed directory tree into a downloadable ZIP Blob completely client-side.
 */
export async function buildZipBlob(
  nodes: TreeNode[],
  baseFolder: string | null,
  fileContents: Record<string, string> = {}
): Promise<Blob> {
  const zip = new JSZip();
  const { dirs, files } = collectPaths(nodes, baseFolder);

  for (const dir of dirs) {
    zip.folder(dir);
  }
  for (const file of files) {
    zip.file(file, fileContents[file] ?? '');
  }

  return zip.generateAsync({ type: 'blob' });
}

/**
 * Extracts a GitHub Gist ID from a full URL or raw hex ID.
 */
export function extractGistId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-f0-9]{16,40}$/i.test(trimmed)) return trimmed;
  const match = trimmed.match(/gist\.github\.com\/(?:[^/]+\/)?([a-f0-9]{16,40})/i);
  return match ? match[1] : null;
}

/**
 * Fetches ASCII tree content from a public GitHub Gist in the browser.
 */
export async function fetchGistTree(urlOrId: string): Promise<{ filename: string; content: string }> {
  const gistId = extractGistId(urlOrId);
  if (!gistId) {
    throw new Error('Please enter a valid GitHub Gist URL or ID.');
  }

  const res = await fetch(`https://api.github.com/gists/${gistId}`);
  if (!res.ok) {
    throw new Error(`Could not load Gist (HTTP ${res.status}). Make sure it is public.`);
  }

  const data = (await res.json()) as {
    files?: Record<string, { filename?: string; content?: string }>;
  };

  const fileEntries = Object.values(data.files || {});
  if (fileEntries.length === 0) {
    throw new Error('This Gist does not contain any files.');
  }

  const preferred =
    fileEntries.find((f) => f.content && /(├──|└──|\|--|\+--)/.test(f.content)) || fileEntries[0];

  if (!preferred.content) {
    throw new Error('The Gist file is empty.');
  }

  return {
    filename: preferred.filename || 'gist.txt',
    content: preferred.content,
  };
}

/**
 * Safe URL hash encoding for sharing a tree directly in a link.
 */
export function encodeTreeForHash(tree: string): string {
  const bytes = new TextEncoder().encode(tree);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeTreeFromHash(encoded: string): string | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}
