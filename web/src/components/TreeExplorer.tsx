import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  File,
  FileCode,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { TreeNode } from '../core/types';

interface TreeExplorerProps {
  baseFolder: string | null;
  nodes: TreeNode[];
  searchQuery: string;
  expandedIds: Set<string>;
  fileContents: Record<string, string>;
  onToggleExpand: (id: string) => void;
  onAddNode: (parentId: string | null, name: string, type: 'file' | 'directory') => void;
  onRenameNode: (id: string, newName: string) => void;
  onDeleteNode: (id: string) => void;
  onEditFileContent: (fullPath: string) => void;
}

const CODE_EXTS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'py',
  'go',
  'rs',
  'java',
  'kt',
  'c',
  'cpp',
  'h',
  'css',
  'scss',
  'html',
  'vue',
  'svelte',
  'sh',
  'sql',
  'json',
  'yaml',
  'yml',
  'toml',
]);

function getExtBadge(filename: string): string | null {
  const parts = filename.split('.');
  if (parts.length < 2) return null;
  const ext = parts[parts.length - 1];
  return ext.length <= 5 ? ext : null;
}

function nodeMatchesQuery(node: TreeNode, q: string): boolean {
  if (!q) return true;
  if (node.name.toLowerCase().includes(q)) return true;
  if (node.children) {
    return node.children.some((c) => nodeMatchesQuery(c, q));
  }
  return false;
}

export const TreeExplorer: React.FC<TreeExplorerProps> = ({
  baseFolder,
  nodes,
  searchQuery,
  expandedIds,
  fileContents,
  onToggleExpand,
  onAddNode,
  onRenameNode,
  onDeleteNode,
  onEditFileContent,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [addingTarget, setAddingTarget] = useState<{
    parentId: string | null;
    type: 'file' | 'directory';
  } | null>(null);
  const [newName, setNewName] = useState('');

  const q = searchQuery.trim().toLowerCase();

  const visibleNodes = useMemo(
    () => (q ? nodes.filter((n) => nodeMatchesQuery(n, q)) : nodes),
    [nodes, q]
  );

  function commitRename(id: string) {
    if (editValue.trim()) {
      onRenameNode(id, editValue.trim());
    }
    setEditingId(null);
  }

  function commitAdd() {
    if (addingTarget && newName.trim()) {
      onAddNode(addingTarget.parentId, newName.trim(), addingTarget.type);
    }
    setAddingTarget(null);
    setNewName('');
  }

  function renderIcon(node: TreeNode, isOpen: boolean) {
    if (node.type === 'directory') {
      return isOpen ? (
        <FolderOpen size={15} strokeWidth={1.9} style={{ color: 'var(--blue)', flexShrink: 0 }} />
      ) : (
        <Folder size={15} strokeWidth={1.9} style={{ color: 'var(--blue)', flexShrink: 0 }} />
      );
    }
    const ext = getExtBadge(node.name)?.toLowerCase() || '';
    if (CODE_EXTS.has(ext)) {
      return <FileCode size={14} strokeWidth={1.8} style={{ color: 'var(--accent)', flexShrink: 0 }} />;
    }
    if (ext === 'md' || ext === 'txt') {
      return <FileText size={14} strokeWidth={1.8} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />;
    }
    return <File size={14} strokeWidth={1.8} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />;
  }

  function renderAddRow(parentId: string | null, depth: number) {
    if (!addingTarget || addingTarget.parentId !== parentId) return null;
    return (
      <div className="inline-add-bar" style={{ marginLeft: `${depth * 18 + 8}px` }}>
        {addingTarget.type === 'directory' ? (
          <FolderPlus size={14} />
        ) : (
          <FilePlus2 size={14} />
        )}
        <input
          className="inline-edit-input"
          autoFocus
          placeholder={addingTarget.type === 'directory' ? 'folder-name' : 'filename.ts'}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitAdd();
            if (e.key === 'Escape') {
              setAddingTarget(null);
              setNewName('');
            }
          }}
        />
        <button type="button" className="btn btn-sm btn-primary" onClick={commitAdd}>
          Add
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            setAddingTarget(null);
            setNewName('');
          }}
        >
          Cancel
        </button>
      </div>
    );
  }

  function renderList(list: TreeNode[], parentPath: string, depth: number): React.ReactNode {
    const filtered = q ? list.filter((n) => nodeMatchesQuery(n, q)) : list;
    return filtered.map((node) => {
      const fullPath = parentPath ? `${parentPath}/${node.name}` : node.name;
      const isDir = node.type === 'directory';
      const isOpen = isDir && (q.length > 0 || expandedIds.has(node.id));
      const isMatch = q.length > 0 && node.name.toLowerCase().includes(q);
      const hasContent = !isDir && Boolean(fileContents[fullPath]);
      const ext = !isDir ? getExtBadge(node.name) : null;

      return (
        <React.Fragment key={node.id}>
          <div
            className={`tree-row${isMatch ? ' is-match' : ''}${hasContent ? ' has-content' : ''}`}
            style={{ paddingLeft: `${depth * 18 + 6}px` }}
          >
            {editingId === node.id ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
                {renderIcon(node, isOpen)}
                <input
                  className="inline-edit-input"
                  autoFocus
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onBlur={() => commitRename(node.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename(node.id);
                    if (e.key === 'Escape') setEditingId(null);
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                className="tree-row-left"
                onClick={() => {
                  if (isDir) onToggleExpand(node.id);
                  else onEditFileContent(fullPath);
                }}
                title={isDir ? 'Toggle folder' : 'Click to edit starter file content for ZIP export'}
              >
                <span className="tree-chevron">
                  {isDir ? (
                    isOpen ? (
                      <ChevronDown size={13} />
                    ) : (
                      <ChevronRight size={13} />
                    )
                  ) : null}
                </span>
                {renderIcon(node, isOpen)}
                <span className={`tree-name${isDir ? ' tree-dir-name' : ''}`}>
                  {node.name}
                  {isDir ? '/' : ''}
                </span>
                {ext && <span className="tree-ext-tag">{ext}</span>}
                {hasContent && <span className="tree-content-dot" title="Contains starter content" />}
              </button>
            )}

            <div className="tree-row-actions">
              {isDir && (
                <>
                  <button
                    type="button"
                    className="row-action-btn"
                    title="Add file inside folder"
                    onClick={() => {
                      if (!expandedIds.has(node.id)) onToggleExpand(node.id);
                      setAddingTarget({ parentId: node.id, type: 'file' });
                      setNewName('');
                    }}
                  >
                    <FilePlus2 size={13} />
                  </button>
                  <button
                    type="button"
                    className="row-action-btn"
                    title="Add subfolder"
                    onClick={() => {
                      if (!expandedIds.has(node.id)) onToggleExpand(node.id);
                      setAddingTarget({ parentId: node.id, type: 'directory' });
                      setNewName('');
                    }}
                  >
                    <FolderPlus size={13} />
                  </button>
                </>
              )}
              {!isDir && (
                <button
                  type="button"
                  className="row-action-btn"
                  title="Edit starter content"
                  onClick={() => onEditFileContent(fullPath)}
                >
                  <FileText size={13} />
                </button>
              )}
              <button
                type="button"
                className="row-action-btn"
                title="Rename"
                onClick={() => {
                  setEditingId(node.id);
                  setEditValue(node.name);
                }}
              >
                <Pencil size={12.5} />
              </button>
              <button
                type="button"
                className="row-action-btn is-danger"
                title="Delete"
                onClick={() => onDeleteNode(node.id)}
              >
                <Trash2 size={12.5} />
              </button>
            </div>
          </div>

          {isDir && isOpen && (
            <>
              {renderAddRow(node.id, depth + 1)}
              {node.children && renderList(node.children, fullPath, depth + 1)}
            </>
          )}
        </React.Fragment>
      );
    });
  }

  return (
    <div className="tree-body">
      <div className="tree-root-header">
        <span className="tree-root-label">
          <FolderOpen size={15} style={{ color: 'var(--blue)' }} />
          <span>{baseFolder ? `${baseFolder}/` : '(root)/'}</span>
        </span>
        <div style={{ display: 'inline-flex', gap: 4 }}>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="Add file at root"
            onClick={() => {
              setAddingTarget({ parentId: null, type: 'file' });
              setNewName('');
            }}
          >
            <FilePlus2 size={13} />
            <span>File</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="Add folder at root"
            onClick={() => {
              setAddingTarget({ parentId: null, type: 'directory' });
              setNewName('');
            }}
          >
            <FolderPlus size={13} />
            <span>Folder</span>
          </button>
        </div>
      </div>

      {renderAddRow(null, 0)}

      {visibleNodes.length === 0 ? (
        <div className="empty-box">
          <strong>{q ? 'No matching files or folders' : 'No structure yet'}</strong>
          <span>
            {q
              ? `Try clearing the search query "${searchQuery}".`
              : 'Paste an ASCII tree on the left or pick a template above.'}
          </span>
        </div>
      ) : (
        renderList(visibleNodes, baseFolder || '', 0)
      )}
    </div>
  );
};
