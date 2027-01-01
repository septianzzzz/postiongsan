import type { AllowedImageFormat, GlobalSettings } from '../types';

export type StorageUploadFolder = 'logo' | 'menu' | 'paket';

export interface FileBrowserStatus {
  configured: boolean;
  connected: boolean;
  url: string;
  baseFolder: string;
  message: string;
}

export interface FileBrowserItem {
  name: string;
  path: string;
  folder: string;
  size: number;
  modified: string;
  url: string;
  publicUrl: string | null;
}

const MIME_TO_FORMAT: Record<string, AllowedImageFormat> = {
  'image/png': 'PNG',
  'image/jpeg': 'JPG',
  'image/jpg': 'JPG',
  'image/webp': 'WEBP',
  'image/svg+xml': 'SVG',
};

export function validateImageFile(
  file: File,
  settings: GlobalSettings,
): { valid: true } | { valid: false; error: string } {
  const format = MIME_TO_FORMAT[file.type.toLowerCase()];
  if (!format) {
    return {
      valid: false,
      error: 'File harus berupa gambar (PNG, JPG, WebP, atau SVG).',
    };
  }

  const allowed = settings.storageAllowedFormats?.length
    ? settings.storageAllowedFormats
    : (['PNG', 'JPG', 'WEBP'] as AllowedImageFormat[]);
  if (!allowed.includes(format)) {
    return {
      valid: false,
      error: `Format ${format} belum diaktifkan di pengaturan storage (${allowed.join(', ')}).`,
    };
  }

  const maxMb = Math.max(1, Math.min(20, Number(settings.storageMaxFileSizeMb) || 5));
  if (file.size > maxMb * 1024 * 1024 && !settings.storageAutoCompress) {
    return {
      valid: false,
      error: `Ukuran file melebihi batas maksimal ${maxMb} MB.`,
    };
  }

  return { valid: true };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(blob);
  });
}

async function maybeCompressImage(
  file: File,
  autoCompress: boolean,
  maxDimension: number,
): Promise<{ dataUrl: string; mimeType: string }> {
  const mime = file.type.toLowerCase();
  if (!autoCompress || mime === 'image/svg+xml') {
    const dataUrl = await blobToBase64(file);
    return { dataUrl, mimeType: mime };
  }

  const rawDataUrl = await blobToBase64(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width <= maxDimension && height <= maxDimension && file.size <= 350 * 1024) {
        resolve({ dataUrl: rawDataUrl, mimeType: mime });
        return;
      }

      if (width > maxDimension || height > maxDimension) {
        const ratio = Math.min(maxDimension / width, maxDimension / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawDataUrl, mimeType: mime });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputMime = mime === 'image/png' ? 'image/png' : 'image/webp';
      const compressed = canvas.toDataURL(outputMime, 0.85);
      resolve({
        dataUrl: compressed.length < rawDataUrl.length ? compressed : rawDataUrl,
        mimeType: compressed.length < rawDataUrl.length ? outputMime : mime,
      });
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, mimeType: mime });
    img.src = rawDataUrl;
  });
}

export async function readFileAsLocalDataUrl(file: File, maxBytes = 300 * 1024): Promise<string> {
  if (file.size > maxBytes) {
    throw new Error(`Ukuran gambar lokal maksimal ${Math.round(maxBytes / 1024)} KB.`);
  }
  return blobToBase64(file);
}

export async function checkFileBrowserStatus(baseFolder?: string): Promise<FileBrowserStatus> {
  const qs = baseFolder ? `?baseFolder=${encodeURIComponent(baseFolder)}` : '';
  const res = await fetch(`/api/storage/status${qs}`);
  if (!res.ok) {
    throw new Error('Gagal memeriksa status koneksi FileBrowser.');
  }
  return (await res.json()) as FileBrowserStatus;
}

export async function uploadImageToFileBrowser(
  file: File,
  folder: StorageUploadFolder,
  settings: GlobalSettings,
): Promise<{ url: string; path: string; name: string }> {
  const check = validateImageFile(file, settings);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const maxDim = folder === 'logo' ? 720 : 1280;
  const { dataUrl, mimeType } = await maybeCompressImage(
    file,
    Boolean(settings.storageAutoCompress),
    maxDim,
  );

  const res = await fetch('/api/storage/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: file.name,
      mimeType,
      dataBase64: dataUrl,
      folder,
      baseFolder: settings.storageBucketName || 'sajipos',
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    url?: string;
    path?: string;
    name?: string;
    error?: string;
  };

  if (!res.ok || !payload.url) {
    throw new Error(payload.error || 'Gagal mengunggah gambar ke FileBrowser.');
  }

  return {
    url: payload.url,
    path: payload.path || '',
    name: payload.name || file.name,
  };
}

export async function listFileBrowserImages(
  folder: StorageUploadFolder | 'all',
  baseFolder?: string,
): Promise<FileBrowserItem[]> {
  const params = new URLSearchParams({ folder });
  if (baseFolder) params.set('baseFolder', baseFolder);
  const res = await fetch(`/api/storage/list?${params.toString()}`);
  const payload = (await res.json().catch(() => ({}))) as {
    items?: FileBrowserItem[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'Gagal memuat daftar gambar FileBrowser.');
  }
  return payload.items || [];
}
