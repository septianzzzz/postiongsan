import path from 'node:path';

const DEFAULT_FILEBROWSER_URL = 'https://browser.septianari.my.id';
const ALLOWED_UPLOAD_FOLDERS = new Set(['logo', 'menu', 'paket']);
const IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};
const ALLOWED_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif']);

interface CachedToken {
  token: string;
  baseUrl: string;
  expiresAt: number;
}

let cachedAuth: CachedToken | null = null;

export interface ServiceResult<T = unknown> {
  status: number;
  body: T;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

export function resolveFileBrowserBaseUrl(): string {
  const raw = (process.env.FILEBROWSER_URL || DEFAULT_FILEBROWSER_URL).trim();
  const fallback = DEFAULT_FILEBROWSER_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    if (isPrivateOrLoopbackHost(parsed.hostname)) {
      return fallback;
    }
    const configuredHost = parsed.hostname.toLowerCase();
    const allowedHosts = new Set(['browser.septianari.my.id', configuredHost]);
    if (!allowedHosts.has(configuredHost)) {
      return fallback;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

function getServerCredentials(): { username: string; password: string } {
  return {
    username: (process.env.FILEBROWSER_USERNAME || '').trim(),
    password: process.env.FILEBROWSER_PASSWORD || '',
  };
}

export function sanitizeBaseFolder(raw?: string): string {
  const source = (raw || process.env.FILEBROWSER_BASE_FOLDER || '/sajipos').trim();
  const segments = source
    .split('/')
    .map((s) => s.trim().replace(/[^a-zA-Z0-9_-]/g, ''))
    .filter((s) => s.length > 0 && s !== '.' && s !== '..');
  if (segments.length === 0) return '/sajipos';
  return `/${segments.join('/')}`;
}

function sanitizeFilename(raw: string, ext: string): string {
  const base = raw
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const safeBase = base || 'gambar';
  return `${safeBase}-${Date.now()}.${ext}`;
}

function encodeResourcePath(filePath: string): string {
  return filePath
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function isSafeRelativeFilePath(filePath: string, baseFolder: string): boolean {
  const normalized = path.posix.normalize(filePath.startsWith('/') ? filePath : `/${filePath}`);
  if (normalized.includes('..')) return false;
  if (!normalized.startsWith(`${baseFolder}/`)) return false;
  const ext = path.posix.extname(normalized).slice(1).toLowerCase();
  return ALLOWED_IMAGE_EXTENSIONS.has(ext);
}

async function loginToFileBrowser(baseUrl: string, forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedAuth &&
    cachedAuth.baseUrl === baseUrl &&
    cachedAuth.expiresAt > now
  ) {
    return cachedAuth.token;
  }

  const { username, password } = getServerCredentials();
  if (!username || !password) {
    throw new Error('FILEBROWSER_CREDENTIALS_MISSING');
  }

  const res = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });

  if (!res.ok) {
    cachedAuth = null;
    if (res.status === 401 || res.status === 403) {
      throw new Error('FILEBROWSER_AUTH_FAILED');
    }
    throw new Error(`FILEBROWSER_LOGIN_ERROR_${res.status}`);
  }

  const text = (await res.text()).trim();
  let token = text;
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as { token?: string };
      token = parsed.token || text;
    } catch {
      // Keep raw token text
    }
  }
  token = token.replace(/^"|"$/g, '');
  if (!token) {
    throw new Error('FILEBROWSER_EMPTY_TOKEN');
  }

  cachedAuth = {
    token,
    baseUrl,
    expiresAt: now + 30 * 60 * 1000,
  };
  return token;
}

async function fetchFileBrowser(
  baseUrl: string,
  endpointPath: string,
  init: RequestInit = {},
  retryOnUnauthorized = true,
): Promise<globalThis.Response> {
  const token = await loginToFileBrowser(baseUrl);
  const headers = new Headers(init.headers);
  headers.set('X-Auth', token);

  const response = await fetch(`${baseUrl}${endpointPath}`, {
    ...init,
    headers,
  });

  if ((response.status === 401 || response.status === 403) && retryOnUnauthorized) {
    const freshToken = await loginToFileBrowser(baseUrl, true);
    const retryHeaders = new Headers(init.headers);
    retryHeaders.set('X-Auth', freshToken);
    return fetch(`${baseUrl}${endpointPath}`, {
      ...init,
      headers: retryHeaders,
    });
  }

  return response;
}

async function ensureFolderExists(baseUrl: string, folderPath: string): Promise<void> {
  const segments = folderPath.split('/').filter(Boolean);
  let current = '';
  for (const segment of segments) {
    current += `/${segment}`;
    const encoded = encodeResourcePath(current);
    const checkRes = await fetchFileBrowser(baseUrl, `/api/resources/${encoded}`, {
      method: 'GET',
    });
    if (checkRes.ok) continue;
    await fetchFileBrowser(baseUrl, `/api/resources/${encoded}/`, {
      method: 'POST',
    });
  }
}

async function createOrReuseShareUrl(
  baseUrl: string,
  filePath: string,
): Promise<string | null> {
  const encoded = encodeResourcePath(filePath);
  const existingRes = await fetchFileBrowser(baseUrl, `/api/share/${encoded}`, {
    method: 'GET',
  });
  if (existingRes.ok) {
    try {
      const existing = (await existingRes.json()) as Array<{ hash?: string }>;
      if (Array.isArray(existing) && existing[0]?.hash) {
        return `${baseUrl}/api/public/dl/${encodeURIComponent(existing[0].hash)}?inline=true`;
      }
    } catch {
      // Fall through to create share
    }
  }

  const createRes = await fetchFileBrowser(baseUrl, `/api/share/${encoded}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: '', expires: '', unit: 'hours' }),
  });

  if (!createRes.ok) {
    return null;
  }

  try {
    const created = (await createRes.json()) as { hash?: string };
    if (created?.hash) {
      return `${baseUrl}/api/public/dl/${encodeURIComponent(created.hash)}?inline=true`;
    }
  } catch {
    return null;
  }
  return null;
}

export async function getStorageStatusResult(rawBaseFolder?: string): Promise<ServiceResult> {
  const baseUrl = resolveFileBrowserBaseUrl();
  const baseFolder = sanitizeBaseFolder(rawBaseFolder);
  const { username, password } = getServerCredentials();

  if (!username || !password) {
    return {
      status: 200,
      body: {
        configured: false,
        connected: false,
        url: baseUrl,
        baseFolder,
        message:
          'Kredensial FileBrowser (FILEBROWSER_USERNAME dan FILEBROWSER_PASSWORD) belum diisi pada Environment Variables / Secrets server.',
      },
    };
  }

  try {
    await loginToFileBrowser(baseUrl, true);
    return {
      status: 200,
      body: {
        configured: true,
        connected: true,
        url: baseUrl,
        baseFolder,
        message: `Terhubung ke FileBrowser (${baseUrl}).`,
      },
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'UNKNOWN';
    const detail =
      errMsg === 'FILEBROWSER_AUTH_FAILED'
        ? 'Username atau password FileBrowser tidak sesuai.'
        : 'Tidak dapat terhubung ke server FileBrowser.';
    return {
      status: 200,
      body: {
        configured: true,
        connected: false,
        url: baseUrl,
        baseFolder,
        message: detail,
      },
    };
  }
}

export async function listStorageImagesResult(
  rawFolder?: string,
  rawBaseFolder?: string,
): Promise<ServiceResult> {
  const baseUrl = resolveFileBrowserBaseUrl();
  const baseFolder = sanitizeBaseFolder(rawBaseFolder);
  const folderParam = (rawFolder || 'all').trim();

  const targetFolders =
    folderParam === 'all'
      ? ['logo', 'menu', 'paket']
      : ALLOWED_UPLOAD_FOLDERS.has(folderParam)
      ? [folderParam]
      : [];

  if (targetFolders.length === 0) {
    return { status: 400, body: { error: 'Folder storage tidak valid.' } };
  }

  try {
    const shareMap = new Map<string, string>();
    const sharesRes = await fetchFileBrowser(baseUrl, '/api/shares', { method: 'GET' });
    if (sharesRes.ok) {
      try {
        const shares = (await sharesRes.json()) as Array<{ path?: string; hash?: string }>;
        if (Array.isArray(shares)) {
          for (const s of shares) {
            if (s.path && s.hash) {
              shareMap.set(
                s.path.startsWith('/') ? s.path : `/${s.path}`,
                `${baseUrl}/api/public/dl/${encodeURIComponent(s.hash)}?inline=true`,
              );
            }
          }
        }
      } catch {
        // Abaikan error parsing shares
      }
    }

    const items: Array<{
      name: string;
      path: string;
      folder: string;
      size: number;
      modified: string;
      url: string;
      publicUrl: string | null;
    }> = [];

    for (const folder of targetFolders) {
      const dirPath = `${baseFolder}/${folder}`;
      const encodedDir = encodeResourcePath(dirPath);
      const listRes = await fetchFileBrowser(baseUrl, `/api/resources/${encodedDir}`, {
        method: 'GET',
      });
      if (!listRes.ok) continue;

      const data = (await listRes.json()) as {
        items?: Array<{
          name?: string;
          path?: string;
          size?: number;
          modified?: string;
          isDir?: boolean;
        }>;
      };

      for (const entry of data.items || []) {
        if (entry.isDir || !entry.name) continue;
        const ext = path.posix.extname(entry.name).slice(1).toLowerCase();
        if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) continue;

        const itemPath = entry.path
          ? entry.path.startsWith('/')
            ? entry.path
            : `/${entry.path}`
          : `${dirPath}/${entry.name}`;
        const publicUrl = shareMap.get(itemPath) || null;
        const proxyUrl = `/api/storage/file?path=${encodeURIComponent(itemPath)}&baseFolder=${encodeURIComponent(baseFolder)}`;

        items.push({
          name: entry.name,
          path: itemPath,
          folder,
          size: Number(entry.size || 0),
          modified: String(entry.modified || ''),
          url: publicUrl || proxyUrl,
          publicUrl,
        });
      }
    }

    items.sort((a, b) => b.modified.localeCompare(a.modified));
    return { status: 200, body: { items, baseUrl, baseFolder } };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'UNKNOWN';
    const status = msg === 'FILEBROWSER_CREDENTIALS_MISSING' ? 400 : 502;
    return {
      status,
      body: {
        error:
          msg === 'FILEBROWSER_CREDENTIALS_MISSING'
            ? 'Kredensial FileBrowser belum diatur di server.'
            : 'Gagal memuat daftar gambar dari FileBrowser.',
      },
    };
  }
}

export async function uploadStorageImageResult(payload: {
  filename?: string;
  mimeType?: string;
  dataBase64?: string;
  folder?: string;
  baseFolder?: string;
}): Promise<ServiceResult> {
  const baseUrl = resolveFileBrowserBaseUrl();
  const { filename, mimeType, dataBase64, folder, baseFolder: rawBaseFolder } = payload;

  if (!folder || !ALLOWED_UPLOAD_FOLDERS.has(folder)) {
    return { status: 400, body: { error: 'Folder tujuan tidak valid.' } };
  }

  const normalizedMime = (mimeType || '').toLowerCase().trim();
  const ext = IMAGE_MIME_TO_EXT[normalizedMime];
  if (!ext) {
    return { status: 400, body: { error: 'Format gambar harus PNG, JPG, WEBP, atau SVG.' } };
  }

  if (!dataBase64 || typeof dataBase64 !== 'string') {
    return { status: 400, body: { error: 'Data file gambar tidak ditemukan.' } };
  }

  const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > 15 * 1024 * 1024) {
    return {
      status: 400,
      body: { error: 'Ukuran file gambar tidak valid atau melebihi batas maksimal.' },
    };
  }

  const baseFolder = sanitizeBaseFolder(rawBaseFolder);
  const targetDir = `${baseFolder}/${folder}`;
  const safeName = sanitizeFilename(filename || folder, ext);
  const fullPath = `${targetDir}/${safeName}`;

  try {
    await ensureFolderExists(baseUrl, targetDir);

    const uploadRes = await fetchFileBrowser(
      baseUrl,
      `/api/resources/${encodeResourcePath(fullPath)}?override=true`,
      {
        method: 'POST',
        headers: {
          'Content-Type': normalizedMime,
        },
        body: buffer,
      },
    );

    if (!uploadRes.ok) {
      return { status: 502, body: { error: 'Gagal mengunggah gambar ke server FileBrowser.' } };
    }

    const publicUrl = await createOrReuseShareUrl(baseUrl, fullPath);
    const proxyUrl = `/api/storage/file?path=${encodeURIComponent(fullPath)}&baseFolder=${encodeURIComponent(baseFolder)}`;

    return {
      status: 200,
      body: {
        url: publicUrl || proxyUrl,
        publicUrl,
        proxyUrl,
        path: fullPath,
        name: safeName,
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'UNKNOWN';
    const status = msg === 'FILEBROWSER_CREDENTIALS_MISSING' ? 400 : 502;
    return {
      status,
      body: {
        error:
          msg === 'FILEBROWSER_CREDENTIALS_MISSING'
            ? 'Kredensial FileBrowser (FILEBROWSER_USERNAME & FILEBROWSER_PASSWORD) belum dikonfigurasi di server.'
            : msg === 'FILEBROWSER_AUTH_FAILED'
            ? 'Login ke FileBrowser gagal. Periksa kembali kredensial server.'
            : 'Terjadi kendala saat menghubungkan ke FileBrowser.',
      },
    };
  }
}

export async function getStorageFileResult(
  rawPath?: string,
  rawBaseFolder?: string,
): Promise<
  | { ok: true; status: number; contentType: string; buffer: Buffer }
  | { ok: false; status: number; message: string }
> {
  const baseUrl = resolveFileBrowserBaseUrl();
  const cleanRawPath = (rawPath || '').trim();
  const baseFolder = sanitizeBaseFolder(rawBaseFolder);

  if (!cleanRawPath || !isSafeRelativeFilePath(cleanRawPath, baseFolder)) {
    return { ok: false, status: 400, message: 'Path file tidak valid.' };
  }

  const cleanPath = path.posix.normalize(
    cleanRawPath.startsWith('/') ? cleanRawPath : `/${cleanRawPath}`,
  );

  try {
    const rawRes = await fetchFileBrowser(baseUrl, `/api/raw/${encodeResourcePath(cleanPath)}`, {
      method: 'GET',
    });

    if (!rawRes.ok) {
      return {
        ok: false,
        status: rawRes.status,
        message: 'File tidak ditemukan di FileBrowser.',
      };
    }

    const contentType = rawRes.headers.get('content-type') || 'application/octet-stream';
    const arrayBuffer = await rawRes.arrayBuffer();
    return {
      ok: true,
      status: 200,
      contentType,
      buffer: Buffer.from(arrayBuffer),
    };
  } catch {
    return {
      ok: false,
      status: 502,
      message: 'Gagal mengambil file dari FileBrowser.',
    };
  }
}
