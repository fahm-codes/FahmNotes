import { useState } from 'react';
import {
  Archive,
  Bug,
  Download,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { checkGitHubUpdate, downloadAndInstallApk } from '../core/bridge';
import { exportVaultZip } from '../core/storage';
import type { AppSettings, Note, UpdateInfo } from '../core/types';
import { APP_VERSION, BUILDER_HANDLE, BUILDER_NAME } from '../core/types';
import { Logo } from './Logo';

interface SettingsModalProps {
  settings: AppSettings;
  notes: Note[];
  onUpdateSettings: (next: AppSettings) => void;
  onOpenFeedback: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  notes,
  onUpdateSettings,
  onOpenFeedback,
  onNotify,
  onClose,
}: SettingsModalProps) {
  const [exporting, setExporting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateStatus, setUpdateStatus] = useState('');
  const [updatePct, setUpdatePct] = useState(0);

  const totalAttachments = notes.reduce((sum, n) => sum + n.attachments.length, 0);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await exportVaultZip(notes);
      onNotify(`Exported ${res.count} notes (${Math.max(1, Math.round(res.sizeBytes / 1024))} KB) to ${res.filename}`);
    } catch (err) {
      onNotify(`Export failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    } finally {
      setExporting(false);
    }
  };

  const handleCheckUpdate = async () => {
    setChecking(true);
    setUpdateStatus('');
    try {
      const info = await checkGitHubUpdate(settings.repo);
      setUpdateInfo(info);
      setUpdateStatus(
        info.available
          ? `New version v${info.latestVersion} available!`
          : `You are on the latest version (v${APP_VERSION}).`
      );
    } catch (err) {
      setUpdateStatus(err instanceof Error ? err.message : 'Unable to reach GitHub Releases.');
    } finally {
      setChecking(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (!updateInfo?.apkUrl || !updateInfo.apkName) {
      setUpdateStatus('No APK asset attached to this release yet.');
      return;
    }
    try {
      setUpdatePct(0);
      await downloadAndInstallApk(updateInfo.apkUrl, updateInfo.apkName, (pct, status) => {
        setUpdatePct(pct);
        setUpdateStatus(status);
      });
    } catch (err) {
      setUpdateStatus(err instanceof Error ? err.message : 'Update install failed.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
        <div className="modal-head">
          <h2 className="modal-title">Settings &amp; About</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={20} />
          </button>
        </div>

        {/* Appearance */}
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Appearance</div>
            <div style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
              {settings.theme === 'dark' ? 'Matte Black Dark Mode' : 'High-Contrast Light Mode'}
            </div>
          </div>
          <button
            className="btn-secondary"
            onClick={() =>
              onUpdateSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
          >
            {settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            {settings.theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>

        {/* Shake-to-report */}
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Shake-to-Report</div>
            <div style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
              Shake phone 3 times to open feedback dialog
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.shakeToReport}
            onChange={(e) => onUpdateSettings({ ...settings, shakeToReport: e.target.checked })}
            style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
          />
        </div>

        {/* Private Storage & Backup */}
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={15} /> Private Vault Backup
            </div>
            <div style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
              {notes.length} Markdown notes · {totalAttachments} private attachments
            </div>
          </div>
          <button className="btn-primary" onClick={handleExport} disabled={exporting}>
            <Archive size={15} />
            {exporting ? 'Exporting...' : 'Export Vault (.zip)'}
          </button>
        </div>

        {/* In-App Auto-Update */}
        <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>In-App Updates</div>
              <div style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
                Current build: v{APP_VERSION} · GitHub Releases
              </div>
            </div>
            <button className="btn-secondary" onClick={handleCheckUpdate} disabled={checking}>
              <RefreshCw size={14} />
              {checking ? 'Checking...' : 'Check'}
            </button>
          </div>
          {updateStatus && (
            <div style={{ fontSize: 12.5, color: 'var(--fg-secondary)' }}>{updateStatus}</div>
          )}
          {updatePct > 0 && updatePct < 100 && (
            <div style={{ height: 6, borderRadius: 99, background: 'var(--border)', overflow: 'hidden' }}>
              <div style={{ width: `${updatePct}%`, height: '100%', background: 'var(--accent)' }} />
            </div>
          )}
          {updateInfo?.available && updateInfo.apkUrl && (
            <button className="btn-primary" onClick={handleInstallUpdate}>
              <Download size={15} /> Download &amp; Install v{updateInfo.latestVersion}
            </button>
          )}
        </div>

        {/* GitHub Repo config */}
        <label className="field-label">
          GitHub Repository (Updates &amp; Issue Reports)
          <input
            className="field-input"
            value={settings.repo}
            onChange={(e) => onUpdateSettings({ ...settings, repo: e.target.value })}
            placeholder="fahm-codes/FahmNotes"
          />
        </label>

        {/* Report & Feedback */}
        <button
          className="btn-secondary"
          onClick={() => {
            onClose();
            onOpenFeedback();
          }}
        >
          <Bug size={15} /> Report &amp; Feedback
        </button>

        {/* Exclusive Builder Credit */}
        <div
          style={{
            marginTop: 4,
            paddingTop: 14,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <Logo size={38} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>FahmNotes v{APP_VERSION}</div>
            <div style={{ fontSize: 12.5, color: 'var(--fg-secondary)' }}>
              Built by <strong>{BUILDER_HANDLE}</strong> · {BUILDER_NAME}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--fg-muted)' }}>
              FahmWorld Personal App Ecosystem · Open Source
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
