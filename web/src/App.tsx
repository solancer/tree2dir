import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FolderInput,
  FolderTree,
  Github,
  Link2,
  Moon,
  Search,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { PROJECT_TEMPLATES } from './core/templates';
import {
  addChildToTree,
  buildZipBlob,
  decodeTreeFromHash,
  deleteNodeFromTree,
  encodeTreeForHash,
  generateScript,
  parseTree,
  pathsToAscii,
  renameNodeInTree,
  serializeToAscii,
} from './core/treeEngine';
import type { PreviewTab, ScriptFormat, TreeNode } from './core/types';
import { GistModal } from './components/GistModal';
import { TreeExplorer } from './components/TreeExplorer';

const STORAGE_KEY = 'tree2dir_web_draft_v1';
const THEME_KEY = 'tree2dir_web_theme_v1';

function collectAllDirIds(nodes: TreeNode[]): string[] {
  const ids: string[] = [];
  for (const n of nodes) {
    if (n.type === 'directory') {
      ids.push(n.id);
      if (n.children) ids.push(...collectAllDirIds(n.children));
    }
  }
  return ids;
}

function getInitialTree(): { text: string; templateId: string | null } {
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#tree=')) {
    const decoded = decodeTreeFromHash(window.location.hash.slice('#tree='.length));
    if (decoded) return { text: decoded, templateId: null };
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { text: saved, templateId: null };
  } catch {
    // ignore storage errors
  }
  return { text: PROJECT_TEMPLATES[0].tree, templateId: PROJECT_TEMPLATES[0].id };
}

export function App() {
  const initial = useMemo(() => getInitialTree(), []);
  const [input, setInput] = useState(initial.text);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(initial.templateId);
  const [stripComments, setStripComments] = useState(true);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('tree');
  const [scriptFormat, setScriptFormat] = useState<ScriptFormat>('bash');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDiagnostics, setShowDiagnostics] = useState(true);
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [gistModalOpen, setGistModalOpen] = useState(false);
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [editingFilePath, setEditingFilePath] = useState<string | null>(null);
  const [editingFileDraft, setEditingFileDraft] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [zipping, setZipping] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const lineNumRef = useRef<HTMLDivElement | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);
  const folderUploadRef = useRef<HTMLInputElement | null>(null);
  const toastTimer = useRef<number | null>(null);

  const parsed = useMemo(() => parseTree(input, stripComments), [input, stripComments]);
  const cleanAscii = useMemo(
    () => serializeToAscii(parsed.nodes, parsed.baseFolder),
    [parsed.nodes, parsed.baseFolder]
  );
  const scriptOutput = useMemo(
    () => generateScript(parsed.nodes, parsed.baseFolder, scriptFormat, fileContents),
    [parsed.nodes, parsed.baseFolder, scriptFormat, fileContents]
  );
  const jsonOutput = useMemo(
    () =>
      JSON.stringify(
        {
          root: parsed.baseFolder,
          stats: parsed.stats,
          nodes: parsed.nodes,
        },
        null,
        2
      ),
    [parsed]
  );

  // Keep folders expanded when parsed structure updates
  useEffect(() => {
    const allIds = collectAllDirIds(parsed.nodes);
    setExpandedIds(new Set(allIds));
  }, [parsed.nodes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, input);
    } catch {
      // ignore quota errors
    }
  }, [input]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  function notify(msg: string) {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }

  function handleScroll(e: React.UIEvent<HTMLTextAreaElement>) {
    if (lineNumRef.current) {
      lineNumRef.current.scrollTop = e.currentTarget.scrollTop;
    }
  }

  function handleSelectTemplate(id: string) {
    const tpl = PROJECT_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setInput(tpl.tree);
    setActiveTemplateId(tpl.id);
    setFileContents({});
    notify(`Loaded "${tpl.name}" template`);
  }

  function handleNormalizeFormat() {
    if (parsed.nodes.length === 0) return;
    setInput(cleanAscii);
    notify('Formatted ASCII tree');
  }

  function handleToggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleAddNode(parentId: string | null, name: string, type: 'file' | 'directory') {
    const updated = addChildToTree(parsed.nodes, parentId, name, type);
    setInput(serializeToAscii(updated, parsed.baseFolder));
    setActiveTemplateId(null);
    notify(`Added ${type} "${name}"`);
  }

  function handleRenameNode(id: string, newName: string) {
    const updated = renameNodeInTree(parsed.nodes, id, newName);
    setInput(serializeToAscii(updated, parsed.baseFolder));
    setActiveTemplateId(null);
  }

  function handleDeleteNode(id: string) {
    const updated = deleteNodeFromTree(parsed.nodes, id);
    setInput(serializeToAscii(updated, parsed.baseFolder));
    setActiveTemplateId(null);
  }

  async function handleDownloadZip() {
    if (parsed.nodes.length === 0) {
      notify('Add at least one file or folder first.');
      return;
    }
    if (!parsed.validation.isValid) {
      notify('Fix validation errors before downloading ZIP.');
      setShowDiagnostics(true);
      return;
    }
    setZipping(true);
    try {
      const blob = await buildZipBlob(parsed.nodes, parsed.baseFolder, fileContents);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${parsed.baseFolder || 'tree2dir-project'}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(`Downloaded ${a.download}`);
    } catch {
      notify('Could not generate ZIP archive.');
    } finally {
      setZipping(false);
    }
  }

  function handleDownloadScript() {
    const ext = scriptFormat === 'powershell' ? 'ps1' : scriptFormat === 'bash' ? 'sh' : 'txt';
    const blob = new Blob([scriptOutput], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scaffold-${parsed.baseFolder || 'project'}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`Downloaded ${a.download}`);
  }

  async function handleCopyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${label} copied`);
    } catch {
      notify('Clipboard copy failed in this browser.');
    }
  }

  async function handleShareLink() {
    const encoded = encodeTreeForHash(input);
    const shareUrl = `${window.location.origin}${window.location.pathname}#tree=${encoded}`;
    window.history.replaceState(null, '', `#tree=${encoded}`);
    await handleCopyText(shareUrl, 'Shareable link');
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setInput(String(reader.result || ''));
      setActiveTemplateId(null);
      notify(`Loaded "${file.name}"`);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleFolderUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const paths = files
      .map((f) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name)
      .filter((p) => !p.includes('/node_modules/') && !p.includes('/.git/'));
    if (paths.length === 0) {
      notify('No files found in selected folder.');
      return;
    }
    setInput(pathsToAscii(paths));
    setActiveTemplateId(null);
    notify(`Generated tree from ${paths.length} files`);
    e.target.value = '';
  }

  const lineCount = Math.max(1, input.split('\n').length);
  const errorCount = parsed.validation.errors.length;
  const warnCount = parsed.validation.warnings.length;
  const allIssues = [...parsed.validation.errors, ...parsed.validation.warnings];

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
              <path
                d="M6 5v14h5M6 11h7"
                stroke="#fff"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="13.5" y="8" width="6" height="5" rx="1.2" fill="#10B981" />
              <rect x="11.5" y="16" width="8" height="5" rx="1.2" fill="#3B82F6" />
            </svg>
          </span>
          <span className="brand-name">tree2dir</span>
          <span className="brand-sub">ASCII Tree Studio</span>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn"
            onClick={handleShareLink}
            title="Copy shareable link with current tree"
          >
            <Link2 size={14} />
            <span className="hide-sm">Share</span>
          </button>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            aria-label="Toggle color theme"
            title="Toggle light/dark theme"
          >
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>
          <a
            href="https://github.com/solancer/tree2dir"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost"
            aria-label="View tree2dir on GitHub"
          >
            <Github size={15} />
            <span className="hide-sm">GitHub</span>
          </a>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleDownloadZip}
            disabled={zipping || parsed.nodes.length === 0}
          >
            <Download size={14} />
            <span>{zipping ? 'Building...' : 'Download ZIP'}</span>
          </button>
        </div>
      </header>

      {/* Template Pills */}
      <div className="templates-bar" role="region" aria-label="Starter templates">
        <span className="templates-label">Templates</span>
        {PROJECT_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            className={`tpl-pill${activeTemplateId === tpl.id ? ' is-active' : ''}`}
            onClick={() => handleSelectTemplate(tpl.id)}
            title={tpl.description}
          >
            {tpl.name}
          </button>
        ))}
      </div>

      {/* Mobile Segmented Switcher */}
      <div className="mobile-switch" role="tablist" aria-label="Switch pane">
        <button
          type="button"
          className={mobilePane === 'editor' ? 'is-active' : ''}
          onClick={() => setMobilePane('editor')}
        >
          Editor
        </button>
        <button
          type="button"
          className={mobilePane === 'preview' ? 'is-active' : ''}
          onClick={() => setMobilePane('preview')}
        >
          Preview ({parsed.stats.directories + parsed.stats.files})
        </button>
      </div>

      {/* Main Split Workbench */}
      <main className="workbench">
        {/* LEFT PANE: ASCII EDITOR */}
        <section
          className={`pane${mobilePane === 'preview' ? ' is-mobile-hidden' : ''}`}
          aria-label="ASCII Tree Editor"
        >
          <div className="pane-head">
            <div className="pane-title">
              <FileCode2 size={15} style={{ color: 'var(--text-secondary)' }} />
              <span>ASCII Tree Input</span>
            </div>
            <div className="pane-tools">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => fileUploadRef.current?.click()}
                title="Load a .txt or .md tree file"
              >
                <Upload size={13} />
                <span>File</span>
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => folderUploadRef.current?.click()}
                title="Pick a local folder to generate its ASCII tree"
              >
                <FolderInput size={13} />
                <span>Folder</span>
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setGistModalOpen(true)}
                title="Import tree from a public GitHub Gist"
              >
                <Github size={13} />
                <span>Gist</span>
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleNormalizeFormat}
                title="Normalize branches into clean Unicode tree"
              >
                <Sparkles size={13} />
                <span>Format</span>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  setInput('');
                  setActiveTemplateId(null);
                  setFileContents({});
                }}
                title="Clear editor"
                aria-label="Clear editor"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>

          <input
            ref={fileUploadRef}
            type="file"
            accept=".txt,.md,.tree,text/plain"
            hidden
            onChange={handleFileUpload}
          />
          <input
            ref={folderUploadRef}
            type="file"
            hidden
            multiple
            {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            onChange={handleFolderUpload}
          />

          <div className="editor-wrap">
            <div className="line-numbers" ref={lineNumRef} aria-hidden="true">
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              className="tree-textarea"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setActiveTemplateId(null);
              }}
              onScroll={handleScroll}
              spellCheck={false}
              aria-label="Paste ASCII directory tree here"
              placeholder={`my-project/\n├── src/\n│   └── index.ts\n└── README.md`}
            />
          </div>

          <div className="editor-footer">
            <label className="toggle-label">
              <input
                type="checkbox"
                checked={stripComments}
                onChange={(e) => setStripComments(e.target.checked)}
              />
              <span>Ignore inline <code># comments</code></span>
            </label>
            <span>Supports <code>├──</code>, <code>|--</code>, <code>+--</code> &amp; indented lists</span>
          </div>
        </section>

        {/* RIGHT PANE: VISUALIZER, VALIDATOR & EXPORTS */}
        <section
          className={`pane${mobilePane === 'editor' ? ' is-mobile-hidden' : ''}`}
          aria-label="Tree Preview and Exports"
        >
          <div className="pane-head">
            <div className="tab-group" role="tablist" aria-label="Output format">
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'tree'}
                className={`tab-btn${previewTab === 'tree' ? ' is-active' : ''}`}
                onClick={() => setPreviewTab('tree')}
              >
                <FolderTree size={13} />
                <span>Tree</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'ascii'}
                className={`tab-btn${previewTab === 'ascii' ? ' is-active' : ''}`}
                onClick={() => setPreviewTab('ascii')}
              >
                <FileCode2 size={13} />
                <span>ASCII</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'script'}
                className={`tab-btn${previewTab === 'script' ? ' is-active' : ''}`}
                onClick={() => setPreviewTab('script')}
              >
                <Terminal size={13} />
                <span>Script</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'json'}
                className={`tab-btn${previewTab === 'json' ? ' is-active' : ''}`}
                onClick={() => setPreviewTab('json')}
              >
                <FileJson size={13} />
                <span>JSON</span>
              </button>
            </div>

            {previewTab === 'tree' && (
              <div className="pane-tools">
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => setExpandedIds(new Set(collectAllDirIds(parsed.nodes)))}
                >
                  Expand all
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => setExpandedIds(new Set())}
                >
                  Collapse
                </button>
              </div>
            )}
          </div>

          {/* Stats & Validation Strip */}
          <div className="stats-strip">
            <div className="stats-items">
              <span>{parsed.stats.directories} folders</span>
              <span>{parsed.stats.files} files</span>
              <span>depth {parsed.stats.maxDepth}</span>
            </div>
            <button
              type="button"
              className={`status-badge ${
                errorCount > 0 ? 'is-error' : warnCount > 0 ? 'is-warn' : 'is-ok'
              }`}
              onClick={() => setShowDiagnostics((v) => !v)}
              title="Toggle validation details"
            >
              {errorCount > 0 ? (
                <>
                  <XCircle size={12} />
                  <span>
                    {errorCount} error{errorCount > 1 ? 's' : ''}
                    {warnCount > 0 ? `, ${warnCount} warn` : ''}
                  </span>
                </>
              ) : warnCount > 0 ? (
                <>
                  <AlertTriangle size={12} />
                  <span>
                    Valid · {warnCount} warning{warnCount > 1 ? 's' : ''}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={12} />
                  <span>Valid tree</span>
                </>
              )}
            </button>
          </div>

          {showDiagnostics && allIssues.length > 0 && (
            <div className="diagnostics-panel" role="list">
              {allIssues.map((issue, idx) => (
                <div
                  key={`${issue.code}-${issue.path}-${idx}`}
                  className={`diag-item ${issue.level === 'error' ? 'is-error' : 'is-warn'}`}
                  role="listitem"
                >
                  {issue.level === 'error' ? (
                    <XCircle size={13} style={{ flexShrink: 0 }} />
                  ) : (
                    <AlertTriangle size={13} style={{ flexShrink: 0 }} />
                  )}
                  <span>{issue.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Tab Body */}
          {previewTab === 'tree' && (
            <>
              <div className="explorer-toolbar">
                <div className="search-wrap">
                  <Search size={13} />
                  <input
                    type="search"
                    className="search-input"
                    placeholder="Filter files or folders..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Filter files or folders"
                  />
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Click a file to add starter content
                </span>
              </div>
              <TreeExplorer
                baseFolder={parsed.baseFolder}
                nodes={parsed.nodes}
                searchQuery={searchQuery}
                expandedIds={expandedIds}
                fileContents={fileContents}
                onToggleExpand={handleToggleExpand}
                onAddNode={handleAddNode}
                onRenameNode={handleRenameNode}
                onDeleteNode={handleDeleteNode}
                onEditFileContent={(fullPath) => {
                  setEditingFilePath(fullPath);
                  setEditingFileDraft(fileContents[fullPath] || '');
                }}
              />
            </>
          )}

          {previewTab === 'ascii' && (
            <div className="code-view">
              <div className="code-toolbar">
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Normalized Unicode tree (ready for README.md or LLM prompts)
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleCopyText(cleanAscii, 'ASCII tree')}
                >
                  <Copy size={13} />
                  <span>Copy</span>
                </button>
              </div>
              <pre className="code-pre">{cleanAscii || '(empty)'}</pre>
            </div>
          )}

          {previewTab === 'script' && (
            <div className="code-view">
              <div className="code-toolbar">
                <div className="tab-group">
                  <button
                    type="button"
                    className={`tab-btn${scriptFormat === 'bash' ? ' is-active' : ''}`}
                    onClick={() => setScriptFormat('bash')}
                  >
                    Bash / macOS / Linux
                  </button>
                  <button
                    type="button"
                    className={`tab-btn${scriptFormat === 'powershell' ? ' is-active' : ''}`}
                    onClick={() => setScriptFormat('powershell')}
                  >
                    PowerShell
                  </button>
                  <button
                    type="button"
                    className={`tab-btn${scriptFormat === 'cli' ? ' is-active' : ''}`}
                    onClick={() => setScriptFormat('cli')}
                  >
                    tree2dir CLI
                  </button>
                </div>
                <div className="pane-tools">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleCopyText(scriptOutput, 'Script')}
                  >
                    <Copy size={13} />
                    <span>Copy</span>
                  </button>
                  <button type="button" className="btn btn-sm" onClick={handleDownloadScript}>
                    <Download size={13} />
                    <span>Download</span>
                  </button>
                </div>
              </div>
              <pre className="code-pre">{scriptOutput}</pre>
            </div>
          )}

          {previewTab === 'json' && (
            <div className="code-view">
              <div className="code-toolbar">
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Parsed AST &amp; tree statistics
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleCopyText(jsonOutput, 'JSON AST')}
                >
                  <Copy size={13} />
                  <span>Copy JSON</span>
                </button>
              </div>
              <pre className="code-pre">{jsonOutput}</pre>
            </div>
          )}
        </section>
      </main>

      <footer className="app-footer">
        <span>
          Open-source web companion for{' '}
          <a href="https://github.com/solancer/tree2dir" target="_blank" rel="noopener noreferrer">
            solancer/tree2dir
          </a>{' '}
          · MIT License
        </span>
        <span>Runs 100% in your browser · No server uploads</span>
      </footer>

      {/* Import Gist Modal */}
      {gistModalOpen && (
        <GistModal
          onClose={() => setGistModalOpen(false)}
          onImport={(content, filename) => {
            setInput(content);
            setActiveTemplateId(null);
            notify(`Imported "${filename}" from Gist`);
          }}
        />
      )}

      {/* Starter File Content Modal */}
      {editingFilePath && (
        <div
          className="modal-backdrop"
          onClick={() => setEditingFilePath(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="fileContentTitle"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 id="fileContentTitle" style={{ fontFamily: 'var(--font-mono)', fontSize: 13.5 }}>
                {editingFilePath}
              </h2>
              <button
                type="button"
                className="btn btn-icon btn-ghost"
                onClick={() => setEditingFilePath(null)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 12.5 }}>
                Optional starter content included when exporting this project as a ZIP archive or
                shell script.
              </p>
              <textarea
                className="modal-textarea"
                placeholder="// Optional boilerplate code, markdown, or config..."
                value={editingFileDraft}
                onChange={(e) => setEditingFileDraft(e.target.value)}
                autoFocus
              />
            </div>
            <div className="modal-foot">
              {fileContents[editingFilePath] && (
                <button
                  type="button"
                  className="btn"
                  style={{ marginRight: 'auto', color: 'var(--danger)' }}
                  onClick={() => {
                    setFileContents((prev) => {
                      const next = { ...prev };
                      delete next[editingFilePath];
                      return next;
                    });
                    setEditingFilePath(null);
                    notify('Cleared starter content');
                  }}
                >
                  Clear content
                </button>
              )}
              <button type="button" className="btn" onClick={() => setEditingFilePath(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setFileContents((prev) => ({
                    ...prev,
                    [editingFilePath]: editingFileDraft,
                  }));
                  setEditingFilePath(null);
                  notify(`Saved starter content for ${editingFilePath.split('/').pop()}`);
                }}
              >
                <Check size={14} />
                <span>Save content</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
