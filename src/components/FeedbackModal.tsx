import { useState } from 'react';
import { Bug, MessageSquarePlus, Send, X } from 'lucide-react';
import { submitGitHubIssue } from '../core/bridge';
import type { AppSettings } from '../core/types';

interface FeedbackModalProps {
  settings: AppSettings;
  triggeredByShake?: boolean;
  onUpdateToken: (token: string) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function FeedbackModal({
  settings,
  triggeredByShake,
  onUpdateToken,
  onNotify,
  onClose,
}: FeedbackModalProps) {
  const [kind, setKind] = useState<'bug' | 'feedback'>('bug');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify('Please enter a short summary.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitGitHubIssue({
        repo: settings.repo,
        title,
        body: body || 'No additional details provided.',
        kind,
        token: settings.githubToken,
      });
      onNotify(
        res.mode === 'api'
          ? 'Issue submitted directly to GitHub!'
          : 'Opened pre-filled GitHub Issue form.'
      );
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Report and Feedback"
      >
        <div className="modal-head">
          <h2 className="modal-title">Report &amp; Feedback</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close feedback">
            <X size={20} />
          </button>
        </div>

        {triggeredByShake && (
          <div className="callout-box" style={{ margin: 0 }}>
            Shake detected (3×). Describe what happened and send it straight to{' '}
            <strong>{settings.repo}</strong>.
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="pill-toggle" style={{ alignSelf: 'flex-start' }}>
            <button
              type="button"
              className={kind === 'bug' ? 'active' : ''}
              onClick={() => setKind('bug')}
            >
              <Bug size={14} /> Bug Report
            </button>
            <button
              type="button"
              className={kind === 'feedback' ? 'active' : ''}
              onClick={() => setKind('feedback')}
            >
              <MessageSquarePlus size={14} /> Feedback
            </button>
          </div>

          <label className="field-label">
            Summary
            <input
              className="field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === 'bug' ? 'What broke?' : 'What should we improve?'}
              required
            />
          </label>

          <label className="field-label">
            Details
            <textarea
              className="field-textarea"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Steps to reproduce or your suggestion..."
            />
          </label>

          <label className="field-label">
            Optional GitHub Token (for direct background submission)
            <input
              className="field-input"
              type="password"
              value={settings.githubToken}
              onChange={(e) => onUpdateToken(e.target.value)}
              placeholder="Leave blank to submit via GitHub issue page"
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              <Send size={14} /> {submitting ? 'Submitting...' : 'Submit to GitHub'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
