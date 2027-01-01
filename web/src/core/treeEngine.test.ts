import { describe, expect, it } from 'vitest';
import {
  addChildToTree,
  deleteNodeFromTree,
  extractGistId,
  generateScript,
  parseTree,
  pathsToAscii,
  removeComments,
  renameNodeInTree,
  serializeToAscii,
} from './treeEngine';

describe('treeEngine', () => {
  it('parses a standard Unicode ASCII tree with root folder', () => {
    const input = `my-app/
├── src/
│   ├── index.ts
│   └── utils/
│       └── math.ts
└── README.md`;

    const result = parseTree(input);
    expect(result.baseFolder).toBe('my-app');
    expect(result.validation.isValid).toBe(true);
    expect(result.stats).toEqual({
      directories: 2,
      files: 3,
      maxDepth: 3,
      emptyDirectories: 0,
    });
  });

  it('supports inline comment stripping and ASCII fallback branches', () => {
    const input = `app/
|-- src/ # source directory
|   \`-- main.ts # entry point
\`-- package.json`;

    const stripped = removeComments(input);
    expect(stripped).not.toContain('source directory');
    const result = parseTree(input, true);
    expect(result.validation.isValid).toBe(true);
    expect(result.stats.directories).toBe(1);
    expect(result.stats.files).toBe(2);
    expect(result.nodes[0].name).toBe('src');
  });

  it('detects duplicate paths, invalid chars, and empty directories', () => {
    const input = `proj/
├── bad:name.ts
├── empty/
├── dup.txt
└── dup.txt`;

    const result = parseTree(input);
    expect(result.validation.isValid).toBe(false);
    expect(result.validation.errors.some((e) => e.code === 'invalid-char')).toBe(true);
    expect(result.validation.errors.some((e) => e.code === 'duplicate')).toBe(true);
    expect(result.validation.warnings.some((w) => w.code === 'empty-dir')).toBe(true);
  });

  it('round-trips AST back to clean ASCII and supports interactive edits', () => {
    const parsed = parseTree(`demo/\n├── src/\n│   └── a.ts\n└── README.md`);
    const added = addChildToTree(parsed.nodes, parsed.nodes[0].id, 'b.ts', 'file');
    const renamed = renameNodeInTree(added, parsed.nodes[1].id, 'GUIDE.md');
    const finalNodes = deleteNodeFromTree(renamed, parsed.nodes[0].children![0].id);

    const ascii = serializeToAscii(finalNodes, parsed.baseFolder);
    expect(ascii).toContain('├── src/');
    expect(ascii).toContain('│   └── b.ts');
    expect(ascii).toContain('└── GUIDE.md');
    expect(ascii).not.toContain('a.ts');
  });

  it('converts file path lists into sorted ASCII tree', () => {
    const ascii = pathsToAscii([
      'starter/README.md',
      'starter/src/main.ts',
      'starter/src/utils/format.ts',
    ]);
    expect(ascii).toContain('starter/');
    expect(ascii).toContain('├── src/');
    expect(ascii).toContain('└── README.md');
  });

  it('generates safely escaped Bash, PowerShell, and CLI scripts', () => {
    const parsed = parseTree(`my app/\n├── notes/\n│   └── hello world.txt\n└── init.sh`);
    const bash = generateScript(parsed.nodes, parsed.baseFolder, 'bash');
    expect(bash).toContain("mkdir -p 'my app/notes'");
    expect(bash).toContain("touch 'my app/notes/hello world.txt'");

    const ps = generateScript(parsed.nodes, parsed.baseFolder, 'powershell');
    expect(ps).toContain("New-Item -ItemType Directory -Force -Path 'my app/notes'");

    const cli = generateScript(parsed.nodes, parsed.baseFolder, 'cli');
    expect(cli).toContain('npx tree2dir generate --file ./tree.txt');
  });

  it('extracts Gist IDs from URLs and raw IDs', () => {
    expect(extractGistId('https://gist.github.com/solancer/147dbff070d5424283f2f69be23bd8d6')).toBe(
      '147dbff070d5424283f2f69be23bd8d6'
    );
    expect(extractGistId('147dbff070d5424283f2f69be23bd8d6')).toBe(
      '147dbff070d5424283f2f69be23bd8d6'
    );
    expect(extractGistId('https://example.com/nope')).toBeNull();
  });
});
