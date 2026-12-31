import { Capacitor, registerPlugin } from '@capacitor/core';

interface BiosphereNativePlugin {
  printToPdf(options: { jobName: string }): Promise<{ started: boolean }>;
  openExternal(options: { url: string }): Promise<{ opened: boolean }>;
  shareFile(options: {
    filename: string;
    content: string;
    mimeType: string;
    isBase64?: boolean;
    targetPackage?: string;
  }): Promise<{ shared: boolean; directTarget?: boolean }>;
  startBackgroundTask(options: { title: string; text: string }): Promise<{ started: boolean }>;
  updateBackgroundTask(options: { title: string; text: string }): Promise<{ updated: boolean }>;
  stopBackgroundTask(): Promise<{ stopped: boolean }>;
}

const BiosphereNative = registerPlugin<BiosphereNativePlugin>('BiosphereNative');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function printMasterPdf(jobName: string): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await BiosphereNative.printToPdf({ jobName });
      return;
    } catch {
      // Fallback to browser print if native call fails unexpectedly
    }
  }
  window.print();
}

export async function openExternalUrl(url: string): Promise<boolean> {
  if (!url) return false;
  if (isNativeAndroid()) {
    try {
      await BiosphereNative.openExternal({ url });
      return true;
    } catch {
      // Fallback to window.open if native intent fails
    }
  }
  if (/^(tel:|mailto:)/i.test(url)) {
    window.location.href = url;
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  return true;
}

export async function exportFileCrossPlatform(
  filename: string,
  content: string,
  mimeType: string
): Promise<'shared' | 'downloaded'> {
  if (isNativeAndroid()) {
    try {
      await BiosphereNative.shareFile({ filename, content, mimeType });
      return 'shared';
    } catch {
      // Fall through to standard web download attempt
    }
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}

export async function shareBinaryToDrive(
  filename: string,
  blob: Blob,
  base64: string,
  mimeType = 'application/pdf'
): Promise<'drive' | 'shared' | 'downloaded'> {
  // Android APK: send directly to Google Drive app ("Save to Drive") without any login in our app
  if (isNativeAndroid()) {
    try {
      const res = await BiosphereNative.shareFile({
        filename,
        content: base64,
        mimeType,
        isBase64: true,
        targetPackage: 'com.google.android.apps.docs',
      });
      return res.directTarget ? 'drive' : 'shared';
    } catch {
      // Fall through to web share / download
    }
  }

  // Mobile/Tablet web browser: try native Web Share API with file attachment (Drive appears in share sheet)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: mimeType });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: filename.replace(/\.pdf$/i, ''),
          text: 'Biosphere Area Audit Master PDF',
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      // If user explicitly cancelled the share sheet, treat as handled gracefully without unwanted download
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  // Desktop web fallback: download the real PDF immediately
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

// ---------------------------------------------------------------------------
// Background execution keep-alive (Android Foreground Service + Web WakeLock)
// ---------------------------------------------------------------------------

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

let webWakeLock: WakeLockSentinelLike | null = null;

async function acquireWebWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
  };
  if (!nav.wakeLock?.request) return;
  try {
    if (webWakeLock && !webWakeLock.released) return;
    webWakeLock = await nav.wakeLock.request('screen');
  } catch {
    // Non-fatal: browser may deny wake lock when tab is hidden or low power
  }
}

async function releaseWebWakeLock(): Promise<void> {
  if (!webWakeLock) return;
  const lock = webWakeLock;
  webWakeLock = null;
  try {
    await lock.release();
  } catch {
    // Already released
  }
}

export async function startBackgroundAudit(title: string, text: string): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await BiosphereNative.startBackgroundTask({ title, text });
    } catch {
      // Non-fatal on devices where notification/foreground start is restricted
    }
  }
  await acquireWebWakeLock();
}

export async function updateBackgroundAudit(title: string, text: string): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await BiosphereNative.updateBackgroundTask({ title, text });
    } catch {
      // Ignore update errors
    }
  }
}

export async function stopBackgroundAudit(): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await BiosphereNative.stopBackgroundTask();
    } catch {
      // Ignore stop errors
    }
  }
  await releaseWebWakeLock();
}

