import React, { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';

const CANONICAL_ORIGIN = 'https://www.ministylecards.com';

function normalizeCanonicalUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl, CANONICAL_ORIGIN);
    const pathname = parsed.pathname === '/' ? '/' : parsed.pathname.replace(/\/+$/, '');
    return `${CANONICAL_ORIGIN}${pathname}`;
  } catch {
    const cleanPath = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
    return `${CANONICAL_ORIGIN}${cleanPath === '/' ? '/' : cleanPath.replace(/\/+$/, '')}`;
  }
}

interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  url?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
  jsonLd?: Record<string, any>;
}

export function SEO({
  title = "客製喜帖・結婚書約・婚禮小物｜MiniStyleCards",
  description = "瀏覽 MiniStyleCards 的美式喜帖、似顏繪喜帖、客製結婚書約與婚禮小物。查看設計風格、印刷材質及訂製流程，挑選適合你們的婚禮設計。",
  keywords = "喜帖, 婚禮邀請卡, 結婚書約, 婚禮小物, 似顏繪喜帖, 美式喜帖, 客製化喜帖",
  image = "https://cdn.ministylecards.com/meta/ministylecards-og-cover.png",
  url,
  canonicalUrl,
  noIndex = false,
  jsonLd,
}: SEOProps) {
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isBeta = hostname.includes('beta') || hostname.includes('run.app') || hostname.includes('localhost');
  const rawPath = typeof window !== 'undefined' ? window.location.pathname : '/';
  const normalizedPath = rawPath === '/' ? '/' : rawPath.replace(/\/+$/, '');

  const autoUrl = `${CANONICAL_ORIGIN}${normalizedPath}`;
  const finalUrl = normalizeCanonicalUrl(url || autoUrl);
  const finalCanonicalUrl = normalizeCanonicalUrl(canonicalUrl || url || autoUrl);

  // Defensive cleanup: guarantee at most 1 description / canonical tag in <head> even if non-Helmet tags ever existed
  useEffect(() => {
    const dedupeSelector = (selector: string, keepLast = true) => {
      const nodes = Array.from(document.head.querySelectorAll(selector));
      if (nodes.length <= 1) return;
      const toRemove = keepLast ? nodes.slice(0, -1) : nodes.slice(1);
      toRemove.forEach((node) => node.parentNode?.removeChild(node));
    };
    dedupeSelector('meta[name="description"]');
    dedupeSelector('meta[property="og:title"]');
    dedupeSelector('meta[property="og:description"]');
    dedupeSelector('meta[name="twitter:title"]');
    dedupeSelector('meta[name="twitter:description"]');
    if (noIndex) {
      document.head.querySelectorAll('link[rel="canonical"]').forEach((node) => node.parentNode?.removeChild(node));
    } else {
      dedupeSelector('link[rel="canonical"]');
    }
  }, [title, description, finalCanonicalUrl, noIndex]);

  return (
    <Helmet>
      {/* Basic Metadata */}
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta name="keywords" content={keywords} />

      {/* Robots Meta */}
      {(isBeta || noIndex) && <meta name="robots" content="noindex,nofollow" />}

      {/* Single www Canonical URL (omitted on noIndex / 404 pages) */}
      {!noIndex && <link rel="canonical" href={finalCanonicalUrl} />}

      {/* Open Graph / Facebook */}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="MiniStyleCards" />
      <meta property="og:url" content={finalUrl} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={image} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:url" content={finalUrl} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />

      {/* Structured Data / JSON-LD */}
      {jsonLd && (
        <script type="application/ld+json">
          {JSON.stringify(jsonLd)}
        </script>
      )}
    </Helmet>
  );
}
