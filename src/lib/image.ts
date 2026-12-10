const OPTIMIZABLE_HOSTS = new Set([
  'admin.ministylecards.com',
  'cdn.ministylecards.com',
  'images.unsplash.com',
]);

export function resolveFullImageUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('/_img?') || rawUrl.startsWith('/api/img?')) return rawUrl;
  if (rawUrl.startsWith('/uploads/')) {
    return `https://admin.ministylecards.com${rawUrl}`;
  }
  return rawUrl;
}

export function getOptimizedImageUrl(
  rawUrl: string | undefined | null,
  width: number,
  quality = 78
): string {
  const fullUrl = resolveFullImageUrl(rawUrl);
  if (!fullUrl) return '';
  if (fullUrl.startsWith('/_img?') || fullUrl.startsWith('/api/img?')) return fullUrl;

  try {
    const parsed = new URL(fullUrl);
    if (OPTIMIZABLE_HOSTS.has(parsed.hostname)) {
      return `/_img?url=${encodeURIComponent(fullUrl)}&w=${Math.round(width)}&q=${Math.round(quality)}`;
    }
  } catch {
    // Non-absolute local assets pass through unchanged
  }
  return fullUrl;
}

export function getResponsiveSrcSet(
  rawUrl: string | undefined | null,
  widths: number[],
  quality = 78
): string | undefined {
  const fullUrl = resolveFullImageUrl(rawUrl);
  if (!fullUrl) return undefined;

  try {
    const parsed = new URL(fullUrl);
    if (!OPTIMIZABLE_HOSTS.has(parsed.hostname)) {
      return undefined;
    }
  } catch {
    return undefined;
  }

  return widths
    .map((w) => `${getOptimizedImageUrl(fullUrl, w, quality)} ${Math.round(w)}w`)
    .join(', ');
}
