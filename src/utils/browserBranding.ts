const SAFE_IMAGE_DATA_URL_RE =
  /^data:image\/(png|jpe?g|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon);/i;

export function sanitizeFaviconUrl(rawUrl?: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/api/storage/file?')) {
    return trimmed;
  }

  if (SAFE_IMAGE_DATA_URL_RE.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
}

function escapeXmlChar(ch: string): string {
  switch (ch) {
    case '&':
      return '&amp;';
    case '<':
      return '&lt;';
    case '>':
      return '&gt;';
    case '"':
      return '&quot;';
    case "'":
      return '&apos;';
    default:
      return ch;
  }
}

export function buildFallbackFaviconDataUrl(businessName: string): string {
  const firstChar = Array.from(businessName.trim())[0] || 'S';
  const safeInitial = escapeXmlChar(firstChar.toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0F5132"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="34" font-weight="700">${safeInitial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function isSvgUrl(url: string): boolean {
  if (url.startsWith('data:image/svg+xml')) return true;
  const withoutHashQuery = url.split(/[?#]/)[0]?.toLowerCase() || '';
  return withoutHashQuery.endsWith('.svg');
}

function upsertHeadLink(id: string, rel: string, href: string) {
  let link = document.getElementById(id) as HTMLLinkElement | null;
  if (!link) {
    link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  }
  if (!link) {
    link = document.createElement('link');
    link.id = id;
    link.rel = rel;
    document.head.appendChild(link);
  } else {
    link.id = id;
    link.rel = rel;
  }

  if (isSvgUrl(href)) {
    link.type = 'image/svg+xml';
  } else {
    link.removeAttribute('type');
  }

  if (link.getAttribute('href') !== href) {
    link.setAttribute('href', href);
  }
}

export interface BrowserBrandingOptions {
  businessName?: string;
  logoUrl?: string;
  pageTitle?: string;
}

export function syncBrowserTabBranding({
  businessName,
  logoUrl,
  pageTitle,
}: BrowserBrandingOptions) {
  const brandName = (businessName || '').trim() || 'SajiPOS';
  const nextTitle = pageTitle ? `${brandName} — ${pageTitle}` : brandName;
  document.title = nextTitle;

  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) {
    ogTitle.setAttribute('content', nextTitle);
  }

  const iconHref = sanitizeFaviconUrl(logoUrl) || buildFallbackFaviconDataUrl(brandName);
  upsertHeadLink('app-favicon', 'icon', iconHref);
  upsertHeadLink('app-apple-touch-icon', 'apple-touch-icon', iconHref);
}
