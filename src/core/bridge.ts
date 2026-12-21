import { Capacitor, registerPlugin } from '@capacitor/core';
import { isNewerVersion } from './markdown.ts';
import type { UpdateInfo } from './types.ts';
import { APP_VERSION } from './types.ts';

interface FahmNativePlugin {
  cleanupOldApks(): Promise<{ deleted: number }>;
  downloadAndInstallApk(options: { url: string; fileName: string }): Promise<{ started: boolean }>;
  openExternalUrl(options: { url: string }): Promise<void>;
  addListener(
    eventName: 'shakeReport',
    listenerFunc: () => void
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'updateProgress',
    listenerFunc: (data: { percent: number; status: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const FahmNative = registerPlugin<FahmNativePlugin>('FahmNative');

export const isAndroidNative = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

/** Clean up any previously downloaded APK files after an update installs. */
export async function cleanupOldApks(): Promise<void> {
  if (!isAndroidNative()) return;
  try {
    await FahmNative.cleanupOldApks();
  } catch {
    // ignore on older bridge
  }
}

/** Check GitHub Releases metadata for a newer APK build. */
export async function checkGitHubUpdate(repo: string): Promise<UpdateInfo> {
  const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '');
  const resp = await fetch(`https://api.github.com/repos/${cleanRepo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });

  if (!resp.ok) {
    throw new Error(`GitHub Releases check failed (${resp.status})`);
  }

  const data = await resp.json();
  const latestVersion = String(data.tag_name || data.name || APP_VERSION).replace(/^v/i, '');
  const assets: Array<{ name: string; browser_download_url: string }> = Array.isArray(data.assets)
    ? data.assets
    : [];
  const apkAsset = assets.find((a) => a.name.toLowerCase().endsWith('.apk')) || null;

  return {
    available: isNewerVersion(latestVersion, APP_VERSION),
    latestVersion,
    currentVersion: APP_VERSION,
    releaseNotes: String(data.body || 'No release notes provided.'),
    apkUrl: apkAsset ? apkAsset.browser_download_url : null,
    apkName: apkAsset ? apkAsset.name : null,
    publishedAt: data.published_at || null,
  };
}

/** Download APK to private app storage and trigger in-app Android package installer (no browser redirect). */
export async function downloadAndInstallApk(
  url: string,
  fileName: string,
  onProgress?: (percent: number, status: string) => void
): Promise<void> {
  if (!isAndroidNative()) {
    onProgress?.(100, 'In-app APK installation runs on Android devices.');
    throw new Error('In-app APK installation is available on Android.');
  }

  let sub: { remove: () => Promise<void> } | null = null;
  if (onProgress) {
    sub = await FahmNative.addListener('updateProgress', (data) => {
      onProgress(data.percent, data.status);
    });
  }

  try {
    await FahmNative.downloadAndInstallApk({ url, fileName });
  } finally {
    if (sub) await sub.remove();
  }
}

/** Listen for 3 shakes on the phone (native SensorManager on Android + devicemotion fallback on web). */
export function subscribeShakeToReport(enabled: boolean, onTripleShake: () => void): () => void {
  if (!enabled) return () => {};

  if (isAndroidNative()) {
    let active = true;
    let removeFn: (() => Promise<void>) | null = null;
    FahmNative.addListener('shakeReport', () => {
      if (active) onTripleShake();
    })
      .then((handle) => {
        removeFn = handle.remove;
      })
      .catch(() => {});
    return () => {
      active = false;
      removeFn?.();
    };
  }

  // Browser / mobile web fallback
  let shakeCount = 0;
  let lastShakeTime = 0;
  const handler = (event: DeviceMotionEvent) => {
    const acc = event.accelerationIncludingGravity;
    if (!acc) return;
    const x = acc.x ?? 0;
    const y = acc.y ?? 0;
    const z = acc.z ?? 0;
    const magnitude = Math.sqrt(x * x + y * y + z * z);
    const now = Date.now();
    if (magnitude > 22 && now - lastShakeTime > 400) {
      if (now - lastShakeTime > 2200) shakeCount = 0;
      shakeCount++;
      lastShakeTime = now;
      if (shakeCount >= 3) {
        shakeCount = 0;
        onTripleShake();
      }
    }
  };
  window.addEventListener('devicemotion', handler);
  return () => window.removeEventListener('devicemotion', handler);
}

/** Submit a bug report or feedback directly to GitHub Issues. */
export async function submitGitHubIssue(params: {
  repo: string;
  title: string;
  body: string;
  kind: 'bug' | 'feedback';
  token?: string;
}): Promise<{ mode: 'api' | 'url'; url: string }> {
  const cleanRepo = params.repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '');
  const labels = [params.kind === 'bug' ? 'bug' : 'enhancement', 'in-app'];
  const fullBody = `${params.body.trim()}\n\n---\n*Submitted from FahmNotes v${APP_VERSION}*`;

  if (params.token && params.token.trim().length > 0) {
    const resp = await fetch(`https://api.github.com/repos/${cleanRepo}/issues`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${params.token.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: params.title.trim(), body: fullBody, labels }),
    });
    if (!resp.ok) {
      throw new Error(`GitHub Issue API error (${resp.status}). Check your token or repo.`);
    }
    const created = await resp.json();
    return { mode: 'api', url: String(created.html_url || `https://github.com/${cleanRepo}/issues`) };
  }

  const issueUrl = `https://github.com/${cleanRepo}/issues/new?title=${encodeURIComponent(
    params.title.trim()
  )}&body=${encodeURIComponent(fullBody)}&labels=${encodeURIComponent(labels.join(','))}`;
  window.open(issueUrl, '_blank', 'noopener,noreferrer');
  return { mode: 'url', url: issueUrl };
}
