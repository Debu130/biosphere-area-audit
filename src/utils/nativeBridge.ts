import { Capacitor, registerPlugin } from '@capacitor/core';

interface BiosphereNativePlugin {
  printToPdf(options: { jobName: string }): Promise<{ started: boolean }>;
  openExternal(options: { url: string }): Promise<{ opened: boolean }>;
  shareFile(options: {
    filename: string;
    content: string;
    mimeType: string;
  }): Promise<{ shared: boolean }>;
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
