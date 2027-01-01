import {
  getStorageFileResult,
  getStorageStatusResult,
  listStorageImagesResult,
  uploadStorageImageResult,
} from '../../server/filebrowserService.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function extractSubRoute(pathname: string): string {
  const apiMatch = pathname.match(/\/api\/storage\/([^/?#]+)/i);
  if (apiMatch?.[1]) return apiMatch[1].toLowerCase();
  const fnMatch = pathname.match(/\/\.netlify\/functions\/storage\/([^/?#]+)/i);
  if (fnMatch?.[1]) return fnMatch[1].toLowerCase();
  return '';
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const route = extractSubRoute(url.pathname);
  const method = req.method.toUpperCase();

  if (route === 'status' && method === 'GET') {
    const result = await getStorageStatusResult(url.searchParams.get('baseFolder') || undefined);
    return jsonResponse(result.body, result.status);
  }

  if (route === 'list' && method === 'GET') {
    const result = await listStorageImagesResult(
      url.searchParams.get('folder') || undefined,
      url.searchParams.get('baseFolder') || undefined,
    );
    return jsonResponse(result.body, result.status);
  }

  if (route === 'upload' && method === 'POST') {
    let payload: {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
      folder?: string;
      baseFolder?: string;
    };
    try {
      payload = (await req.json()) as typeof payload;
    } catch {
      return jsonResponse({ error: 'Format payload JSON tidak valid.' }, 400);
    }

    const result = await uploadStorageImageResult(payload || {});
    return jsonResponse(result.body, result.status);
  }

  if (route === 'file' && method === 'GET') {
    const result = await getStorageFileResult(
      url.searchParams.get('path') || undefined,
      url.searchParams.get('baseFolder') || undefined,
    );
    if (!result.ok) {
      return new Response(result.message, {
        status: result.status,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    return new Response(new Uint8Array(result.buffer), {
      status: result.status,
      headers: {
        'Content-Type': result.contentType,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  return jsonResponse({ error: 'Endpoint storage tidak ditemukan.' }, 404);
}

export const config = {
  path: '/api/storage/*',
};
