import React, { useState } from 'react';
import { X } from 'lucide-react';
import { fetchGistTree } from '../core/treeEngine';

interface GistModalProps {
  onClose: () => void;
  onImport: (content: string, filename: string) => void;
}

const EXAMPLE_GIST = 'https://gist.github.com/solancer/147dbff070d5424283f2f69be23bd8d6';

export const GistModal: React.FC<GistModalProps> = ({ onClose, onImport }) => {
  const [url, setUrl] = useState(EXAMPLE_GIST);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await fetchGistTree(url);
      onImport(result.content, result.filename);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load GitHub Gist.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="gistModalTitle">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="gistModalTitle">Import from GitHub Gist</h2>
          <button type="button" className="btn btn-icon btn-ghost" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
              Load any public GitHub Gist containing an ASCII directory tree — works just like{' '}
              <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>tree2dir --gist</code>.
            </p>
            <input
              type="text"
              className="modal-input"
              placeholder="https://gist.github.com/username/gist-id"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              autoFocus
            />
            {error && <div className="modal-error">{error}</div>}
          </div>
          <div className="modal-foot">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading || !url.trim()}>
              {loading ? 'Loading...' : 'Import Gist'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
