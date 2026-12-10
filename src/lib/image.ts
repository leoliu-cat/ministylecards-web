import { IMAGE_MANIFEST } from './imageManifest';

export function resolveFullImageUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '';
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

  const entry = IMAGE_MANIFEST[fullUrl];
  if (entry && entry.widths.length > 0) {
    const chosenWidth =
      entry.widths.find((w) => w >= width) ?? entry.widths[entry.widths.length - 1];
    return `/opt-img/${entry.id}-${chosenWidth}.webp`;
  }

  try {
    const parsed = new URL(fullUrl);
    if (parsed.hostname === 'images.unsplash.com') {
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('w', String(Math.round(width)));
      parsed.searchParams.set('q', String(Math.round(quality)));
      return parsed.toString();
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

  const entry = IMAGE_MANIFEST[fullUrl];
  if (entry) {
    if (entry.widths.length <= 1) return undefined;
    return entry.widths
      .map((w) => `/opt-img/${entry.id}-${w}.webp ${w}w`)
      .join(', ');
  }

  try {
    const parsed = new URL(fullUrl);
    if (parsed.hostname === 'images.unsplash.com') {
      return widths
        .map((w) => `${getOptimizedImageUrl(fullUrl, w, quality)} ${Math.round(w)}w`)
        .join(', ');
    }
  } catch {
    return undefined;
  }

  return undefined;
}
