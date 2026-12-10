import express from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import { Resend } from "resend";
import dotenv from "dotenv";
import { createProxyMiddleware } from "http-proxy-middleware";
import compression from "compression";
import sharp from "sharp";

dotenv.config();

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const apiCache = new Map<string, { data: any; expiresAt: number }>();

async function fetchJsonCached(url: string): Promise<any> {
  const now = Date.now();
  const cached = apiCache.get(url);

  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  try {
    const targetUrl = `https://admin.ministylecards.com${url}`;
    const response = await fetch(targetUrl);

    if (!response.ok) {
      const err: any = new Error(`Upstream API error: ${response.status}`);
      err.status = response.status;
      throw err;
    }

    const data = await response.json();
    apiCache.set(url, { data, expiresAt: now + CACHE_TTL });
    return data;
  } catch (err) {
    if (cached) {
      return cached.data;
    }
    throw err;
  }
}

async function fetchWithCache(url: string, res: express.Response) {
  try {
    const data = await fetchJsonCached(url);
    return res.json(data);
  } catch (err) {
    console.error(`Cache fetch error for ${url}:`, err);
    return res.status(500).json({ error: "Failed to fetch from backend" });
  }
}

const CANONICAL_ORIGIN = "https://www.ministylecards.com";
const DEFAULT_OG_IMAGE = "https://cdn.ministylecards.com/meta/ministylecards-og-cover.png";

interface RouteMeta {
  title: string;
  description: string;
  canonicalUrl?: string;
  image?: string;
  noIndex?: boolean;
  isHome?: boolean;
  preloadImage?: {
    url: string;
    widths: number[];
    defaultWidth: number;
    sizes: string;
    quality: number;
  };
}

type RouteResolution =
  | { action: "redirect"; status: 301; location: string }
  | { action: "render"; status: 200 | 404; meta: RouteMeta };

const HERO_IMAGE_URL = "https://cdn.ministylecards.com/hero/custom-wedding-rings-and-invitation.jpg";

const NOT_FOUND_META: RouteMeta = {
  title: "找不到頁面 (404) | MiniStyleCards",
  description: "很抱歉，您尋找的頁面不存在。可能是網址輸入錯誤，或該頁面已被移除。",
  noIndex: true,
};

const STATIC_ROUTE_META: Record<string, RouteMeta> = {
  "/": {
    title: "客製喜帖・結婚書約・婚禮小物｜MiniStyleCards",
    description:
      "瀏覽 MiniStyleCards 的美式喜帖、似顏繪喜帖、客製結婚書約與婚禮小物。查看設計風格、印刷材質及訂製流程，挑選適合你們的婚禮設計。",
    canonicalUrl: `${CANONICAL_ORIGIN}/`,
    isHome: true,
    preloadImage: {
      url: HERO_IMAGE_URL,
      widths: [480, 768, 1200],
      defaultWidth: 768,
      sizes: "(max-width: 768px) 100vw, 80vw",
      quality: 78,
    },
  },
  "/wedding-invitations": {
    title: "客製化喜帖 | MiniStyleCards",
    description:
      "MiniStyleCards 提供高質感的客製化喜帖設計，多種款式任您挑選，為您的婚禮增添獨特風格與心意。",
    canonicalUrl: `${CANONICAL_ORIGIN}/wedding-invitations`,
  },
  "/marriage-certificate": {
    title: "客製結婚書約 | MiniStyleCards",
    description:
      "瀏覽 MiniStyleCards 現代客製化結婚書約設計，結合質感印刷與插畫，為你們的登記時刻留下值得收藏的紀念。",
    canonicalUrl: `${CANONICAL_ORIGIN}/marriage-certificate`,
  },
  "/wedding-favors": {
    title: "客製婚禮小物 | MiniStyleCards",
    description:
      "瀏覽 MiniStyleCards 客製婚禮小物與桌上禮設計，為賓客準備一份別出心裁的婚禮感謝心意。",
    canonicalUrl: `${CANONICAL_ORIGIN}/wedding-favors`,
  },
  "/essential-design": {
    title: "必備設計 | MiniStyleCards",
    description: "打造您婚禮專屬的禮金簿、簽名軸與實用樣本，多款式自由挑選。",
    canonicalUrl: `${CANONICAL_ORIGIN}/essential-design`,
  },
  "/illustration": {
    title: "插畫繪製 | MiniStyleCards",
    description:
      "MiniStyleCards 合作多位風格獨特的人氣插畫師，為您的喜帖及婚禮周邊打造專屬的似顏繪與插畫作品。",
    canonicalUrl: `${CANONICAL_ORIGIN}/illustration`,
  },
  "/wedding-website": {
    title: "專屬婚禮網站與 RSVP | MiniStyleCards",
    description:
      "客製化設計您的專屬婚禮網站，整合婚禮故事、電子喜帖與賓客 RSVP 回覆管理，打造物理與數位一致的完美體驗。",
    canonicalUrl: `${CANONICAL_ORIGIN}/wedding-website`,
  },
  "/process": {
    title: "訂製流程 | MiniStyleCards",
    description:
      "了解 MiniStyleCards 喜帖與客製化婚禮設計的訂製流程：挑選風格、客製細節校稿到高品質印刷出貨，每一步都有專人為您服務。",
    canonicalUrl: `${CANONICAL_ORIGIN}/process`,
  },
  "/about": {
    title: "關於我們 About Us | MiniStyleCards",
    description:
      "從客製化喜帖到婚禮網站，MiniStyleCards 為現代愛情設計專屬的紀念品，創造讓賓客想永遠珍藏的細節。",
    canonicalUrl: `${CANONICAL_ORIGIN}/about`,
  },
  "/contact": {
    title: "聯絡我們 | MiniStyleCards",
    description:
      "有任何喜帖訂做、插畫繪製或婚禮設計的疑問嗎？歡迎透過線上表單、Email 或 IG 與我們聯繫。",
    canonicalUrl: `${CANONICAL_ORIGIN}/contact`,
  },
  "/terms": {
    title: "服務條款 | MiniStyleCards",
    description: "MiniStyleCards 官方服務條款，訂製商品前請先詳閱本網站的使用規範、知識產權與買賣權益說明。",
    canonicalUrl: `${CANONICAL_ORIGIN}/terms`,
  },
  "/privacy": {
    title: "隱私權政策 | MiniStyleCards",
    description: "MiniStyleCards 非常重視您的個人資料保護。請閱讀我們的隱私權政策，了解我們如何收集、處理與保護您的資訊。",
    canonicalUrl: `${CANONICAL_ORIGIN}/privacy`,
  },
  "/notice": {
    title: "購買須知與注意事項 | MiniStyleCards",
    description: "訂製 MiniStyleCards 喜帖與婚禮小物前必看！包含色差說明、燙金工藝特性、修改次數及交貨天數計算方式。",
    canonicalUrl: `${CANONICAL_ORIGIN}/notice`,
  },
  "/journal": {
    title: "婚禮誌 & 文章分享 | MiniStyleCards",
    description:
      "探索 MiniStyleCards 婚禮靈感、喜帖文案大全、美式婚禮潮流及客製化小知識，陪您輕鬆規劃夢想婚禮。",
    canonicalUrl: `${CANONICAL_ORIGIN}/journal`,
  },
  "/collections": {
    title: "精選系列 Collection | MiniStyleCards",
    description:
      "探索 MiniStyleCards 精選喜帖與婚禮設計系列，包含簡約時尚、浪漫花卉、婚紗照片與似顏繪等多元風格。",
    canonicalUrl: `${CANONICAL_ORIGIN}/collections`,
  },
  "/collections/new-arrival": {
    title: "最新商品 | MiniStyleCards",
    description: "MiniStyleCards 最新商品上架，快來看看我們為您準備的最新客製化婚禮設計與周邊商品。",
    canonicalUrl: `${CANONICAL_ORIGIN}/collections/new-arrival`,
  },
  "/favorites": {
    title: "我的收藏 | MiniStyleCards",
    description: "您的個人婚禮設計收藏清單。",
    noIndex: true,
  },
  "/cart": {
    title: "購物車 | MiniStyleCards",
    description: "確認您的客製婚禮商品與加購內容。",
    noIndex: true,
  },
  "/checkout": {
    title: "結帳 | MiniStyleCards",
    description: "MiniStyleCards 結帳付款頁面。",
    noIndex: true,
  },
  "/order/success": {
    title: "付款成功 | MiniStyleCards",
    description: "感謝您的購買，您的 MiniStyleCards 訂單已成功送出。",
    noIndex: true,
  },
  "/api/tappay/result": {
    title: "付款處理中 | MiniStyleCards",
    description: "正在處理您的付款結果。",
    noIndex: true,
  },
  "/login": {
    title: "會員登入 | MiniStyleCards",
    description: "登入 MiniStyleCards 會員帳號，收藏喜帖設計與追蹤訂單。",
    noIndex: true,
  },
};

function cleanPlainSummary(text: string | undefined | null, fallback: string, maxLen = 155): string {
  if (!text) return fallback;
  const plain = String(text)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#*_`>~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return fallback;
  return plain.length > maxLen ? `${plain.slice(0, maxLen - 1)}…` : plain;
}

function escapeHtmlAttr(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildOptimizedImgPath(rawUrl: string, width: number, quality = 78): string {
  return `/_img?url=${encodeURIComponent(rawUrl)}&w=${Math.round(width)}&q=${Math.round(quality)}`;
}

function buildPreloadTag(preload: RouteMeta["preloadImage"]): string {
  if (!preload) return "";
  const href = buildOptimizedImgPath(preload.url, preload.defaultWidth, preload.quality);
  const srcSet = preload.widths
    .map((w) => `${buildOptimizedImgPath(preload.url, w, preload.quality)} ${w}w`)
    .join(", ");
  return `<link id="lcp-preload" rel="preload" as="image" href="${escapeHtmlAttr(href)}" imagesrcset="${escapeHtmlAttr(srcSet)}" imagesizes="${escapeHtmlAttr(preload.sizes)}" fetchpriority="high" />`;
}

function injectRouteMetaHtml(html: string, meta: RouteMeta): string {
  const safeTitle = escapeHtmlText(meta.title);
  const safeAttrTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeImage = escapeHtmlAttr(meta.image || DEFAULT_OG_IMAGE);

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta[^>]*name=["']description["'][^>]*>/i,
      `<meta data-rh="true" name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta[^>]*property=["']og:title["'][^>]*>/i,
      `<meta data-rh="true" property="og:title" content="${safeAttrTitle}" />`
    )
    .replace(
      /<meta[^>]*property=["']og:description["'][^>]*>/i,
      `<meta data-rh="true" property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta[^>]*property=["']og:image["'][^>]*>/i,
      `<meta data-rh="true" property="og:image" content="${safeImage}" />`
    )
    .replace(
      /<meta[^>]*name=["']twitter:title["'][^>]*>/i,
      `<meta data-rh="true" name="twitter:title" content="${safeAttrTitle}" />`
    )
    .replace(
      /<meta[^>]*name=["']twitter:description["'][^>]*>/i,
      `<meta data-rh="true" name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta[^>]*name=["']twitter:image["'][^>]*>/i,
      `<meta data-rh="true" name="twitter:image" content="${safeImage}" />`
    );

  const preloadTag = buildPreloadTag(meta.preloadImage);
  if (/<link[^>]*id=["']lcp-preload["'][^>]*>/i.test(out)) {
    out = out.replace(/<link[^>]*id=["']lcp-preload["'][^>]*>/i, preloadTag);
  } else if (preloadTag) {
    out = out.replace("</head>", `    ${preloadTag}\n  </head>`);
  }

  const extraHeadTags = meta.noIndex
    ? `<meta data-rh="true" name="robots" content="noindex,nofollow" />`
    : meta.canonicalUrl
      ? [
          `<link data-rh="true" rel="canonical" href="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
          `<meta data-rh="true" property="og:url" content="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
          `<meta data-rh="true" name="twitter:url" content="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
        ].join("\n    ")
      : "";

  if (extraHeadTags) {
    out = out.replace("</head>", `    ${extraHeadTags}\n  </head>`);
  }

  if (!meta.isHome) {
    out = out.replace(/<div id="root">[\s\S]*?(?=<script\b|<\/body>)/i, '<div id="root"></div>');
  }

  return out;
}

async function resolveRouteRequest(reqPath: string, reqOriginalUrl: string): Promise<RouteResolution> {
  const qIdx = reqOriginalUrl.indexOf("?");
  const qs = qIdx >= 0 ? reqOriginalUrl.slice(qIdx) : "";

  if (reqPath.length > 1 && reqPath.endsWith("/")) {
    return {
      action: "redirect",
      status: 301,
      location: `${reqPath.replace(/\/+$/, "")}${qs}`,
    };
  }

  if (reqPath === "/new-arrival") {
    return {
      action: "redirect",
      status: 301,
      location: `/collections/new-arrival${qs}`,
    };
  }

  const staticMeta = STATIC_ROUTE_META[reqPath];
  if (staticMeta) {
    return { action: "render", status: 200, meta: staticMeta };
  }

  if (reqPath.startsWith("/product/")) {
    const productParam = reqPath.slice("/product/".length);
    if (!productParam || productParam.includes("/")) {
      return { action: "render", status: 404, meta: NOT_FOUND_META };
    }
    let decoded = productParam;
    try {
      decoded = decodeURIComponent(productParam);
    } catch {}

    try {
      const productsRes = await fetchJsonCached("/api/products?limit=1000");
      const products = Array.isArray(productsRes) ? productsRes : productsRes?.docs || [];
      const found = products.find((p: any) => {
        const s = p.slug ? String(p.slug).split("/").pop() : "";
        return (
          (s && (s === productParam || s === decoded)) ||
          String(p.id) === productParam ||
          String(p.id) === decoded
        );
      });

      if (!found) {
        return { action: "render", status: 404, meta: NOT_FOUND_META };
      }

      const canonicalSlug = (found.slug ? String(found.slug).split("/").pop() : "") || String(found.id);
      if (canonicalSlug !== productParam && canonicalSlug !== decoded) {
        return {
          action: "redirect",
          status: 301,
          location: `/product/${encodeURIComponent(canonicalSlug)}${qs}`,
        };
      }

      const img = found.images && found.images.length > 0 ? `https://admin.ministylecards.com${found.images[0]}` : undefined;
      return {
        action: "render",
        status: 200,
        meta: {
          title: found.seo_title || `${found.title} | Mini Style Cards`,
          description: cleanPlainSummary(
            found.seo_description || found.description,
            `Mini Style Cards ${found.title}，打造最完美的客製化婚禮設計。`
          ),
          canonicalUrl: `${CANONICAL_ORIGIN}/product/${canonicalSlug}`,
          image: img,
          preloadImage: img
            ? {
                url: img,
                widths: [400, 640, 960],
                defaultWidth: 760,
                sizes: "(max-width: 1023px) 92vw, 560px",
                quality: 80,
              }
            : undefined,
        },
      };
    } catch {
      return {
        action: "render",
        status: 200,
        meta: {
          title: "客製婚禮設計 | MiniStyleCards",
          description: STATIC_ROUTE_META["/"].description,
          canonicalUrl: `${CANONICAL_ORIGIN}${reqPath}`,
        },
      };
    }
  }

  if (reqPath.startsWith("/collections/")) {
    const collectionParam = reqPath.slice("/collections/".length);
    if (!collectionParam || collectionParam.includes("/")) {
      return { action: "render", status: 404, meta: NOT_FOUND_META };
    }
    let decoded = collectionParam;
    try {
      decoded = decodeURIComponent(collectionParam);
    } catch {}

    try {
      const [collectionsRes, productsRes] = await Promise.all([
        fetchJsonCached("/api/collections?limit=1000"),
        fetchJsonCached("/api/products?limit=1000"),
      ]);
      const collections = Array.isArray(collectionsRes) ? collectionsRes : collectionsRes?.docs || [];
      const products = Array.isArray(productsRes) ? productsRes : productsRes?.docs || [];

      const matchedCol = collections.find(
        (c: any) =>
          c.slug === collectionParam ||
          c.slug === decoded ||
          String(c.id) === collectionParam ||
          String(c.id) === decoded
      );

      if (matchedCol) {
        const canonicalSlug = matchedCol.slug || String(matchedCol.id);
        if (matchedCol.slug && canonicalSlug !== collectionParam && canonicalSlug !== decoded) {
          return {
            action: "redirect",
            status: 301,
            location: `/collections/${encodeURIComponent(canonicalSlug)}${qs}`,
          };
        }
        return {
          action: "render",
          status: 200,
          meta: {
            title: `${matchedCol.title} | MiniStyleCards`,
            description: cleanPlainSummary(matchedCol.description, `${matchedCol.title} 精選客製婚禮設計商品。`),
            canonicalUrl: `${CANONICAL_ORIGIN}/collections/${canonicalSlug}`,
            image: matchedCol.cover_image ? `https://admin.ministylecards.com${matchedCol.cover_image}` : undefined,
          },
        };
      }

      const fauxProducts = products.filter(
        (p: any) => String(p.collection_id) === collectionParam || String(p.collection_id) === decoded
      );
      if (fauxProducts.length > 0) {
        return {
          action: "render",
          status: 200,
          meta: {
            title: `系列商品 | MiniStyleCards`,
            description: `探索 MiniStyleCards 精選系列客製婚禮設計商品。`,
            canonicalUrl: `${CANONICAL_ORIGIN}/collections/${collectionParam}`,
          },
        };
      }

      return { action: "render", status: 404, meta: NOT_FOUND_META };
    } catch {
      return {
        action: "render",
        status: 200,
        meta: {
          title: "精選系列 | MiniStyleCards",
          description: STATIC_ROUTE_META["/collections"].description,
          canonicalUrl: `${CANONICAL_ORIGIN}${reqPath}`,
        },
      };
    }
  }

  if (reqPath.startsWith("/journal/")) {
    const journalParam = reqPath.slice("/journal/".length);
    if (!journalParam || journalParam.includes("/")) {
      return { action: "render", status: 404, meta: NOT_FOUND_META };
    }
    let decoded = journalParam;
    try {
      decoded = decodeURIComponent(journalParam);
    } catch {}

    try {
      const postsRes = await fetchJsonCached("/api/posts?limit=1000");
      const posts = Array.isArray(postsRes) ? postsRes : postsRes?.docs || [];
      let foundPost = posts.find(
        (post: any) =>
          post.slug === journalParam ||
          post.slug === decoded ||
          String(post.id) === journalParam ||
          String(post.id) === decoded
      );

      if (!foundPost) {
        const directRes = await fetch(`https://admin.ministylecards.com/api/posts/${encodeURIComponent(decoded)}`);
        if (directRes.status === 404) {
          return { action: "render", status: 404, meta: NOT_FOUND_META };
        }
        if (directRes.ok) {
          const data = await directRes.json().catch(() => null);
          if (data && !data.error) {
            foundPost = data;
          }
        }
      }

      if (!foundPost) {
        return { action: "render", status: 404, meta: NOT_FOUND_META };
      }

      const canonicalSlug = foundPost.slug || String(foundPost.id);
      if (foundPost.slug && canonicalSlug !== journalParam && canonicalSlug !== decoded) {
        return {
          action: "redirect",
          status: 301,
          location: `/journal/${encodeURIComponent(canonicalSlug)}${qs}`,
        };
      }

      return {
        action: "render",
        status: 200,
        meta: {
          title: `${foundPost.title} - MINI Style Cards`,
          description: cleanPlainSummary(foundPost.excerpt, `${foundPost.title} 的文章內容`),
          canonicalUrl: `${CANONICAL_ORIGIN}/journal/${canonicalSlug}`,
          image: foundPost.feature_image ? `https://admin.ministylecards.com${foundPost.feature_image}` : undefined,
        },
      };
    } catch {
      return {
        action: "render",
        status: 200,
        meta: {
          title: "婚禮誌 & 文章分享 | MiniStyleCards",
          description: STATIC_ROUTE_META["/journal"].description,
          canonicalUrl: `${CANONICAL_ORIGIN}${reqPath}`,
        },
      };
    }
  }

  return { action: "render", status: 404, meta: NOT_FOUND_META };
}

const ALLOWED_IMAGE_HOSTS = new Set([
  "admin.ministylecards.com",
  "cdn.ministylecards.com",
  "images.unsplash.com",
]);

const IMG_CACHE_TTL = 24 * 60 * 60 * 1000;
const MAX_IMG_CACHE_ENTRIES = 300;
const optimizedImageCache = new Map<string, { buffer: Buffer; contentType: string; expiresAt: number }>();
const inFlightImageRequests = new Map<string, Promise<{ buffer: Buffer; contentType: string }>>();

async function startServer() {
  const app = express();
  const PORT = 3000;
  app.set("trust proxy", 1);

  // App-level compression
  app.use(compression());

  // Redirect non-www apex domain to canonical www.ministylecards.com
  app.use((req, res, next) => {
    const rawHost = (req.headers["x-forwarded-host"] || req.headers.host || "").toString();
    const hostname =
      rawHost.split(",")[0].trim().toLowerCase().split(":")[0] ||
      (req.hostname || "").toLowerCase();
    if (
      hostname === "ministylecards.com" &&
      (req.method === "GET" || req.method === "HEAD") &&
      !req.path.startsWith("/api/")
    ) {
      return res.redirect(301, `https://www.ministylecards.com${req.originalUrl}`);
    }
    return next();
  });

  const apiProxy = createProxyMiddleware({
    target: "https://admin.ministylecards.com",
    changeOrigin: true,
  });

  app.use((req, res, next) => {
    // Intercept cacheable GET endpoints before they hit proxy
    if (req.method === 'GET' && (req.path === '/api/products' || req.path === '/api/collections' || req.path === '/api/categories')) {
      // reconstruct url to pass query params exactly (like ?limit=1000)
      return fetchWithCache(req.originalUrl, res);
    }

    if (req.path.startsWith('/api/') || req.path === '/api') {
      if (
        req.path === '/api/img' ||
        req.path === '/api/send-email' ||
        req.path === '/api/send-order-receipt' ||
        req.path === '/api/tappay/notify' ||
        req.path === '/api/pay' ||
        req.path === '/api/tappay/result'
      ) {
        return next();
      }
      return apiProxy(req, res, next);
    }
    return next();
  });

  // On-the-fly AVIF/WebP/JPEG image optimization endpoint for trusted domains
  const handleOptimizedImage = async (req: express.Request, res: express.Response) => {
    const rawUrl = typeof req.query.url === "string" ? req.query.url : "";
    if (!rawUrl) {
      return res.status(400).send("Missing url");
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return res.status(400).send("Invalid url");
    }

    if (
      (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") ||
      !ALLOWED_IMAGE_HOSTS.has(parsedUrl.hostname)
    ) {
      return res.status(403).send("Disallowed host");
    }

    const reqWidth = parseInt(String(req.query.w || "800"), 10);
    const width = Number.isFinite(reqWidth) ? Math.min(1600, Math.max(40, reqWidth)) : 800;
    const reqQuality = parseInt(String(req.query.q || "78"), 10);
    const quality = Number.isFinite(reqQuality) ? Math.min(90, Math.max(40, reqQuality)) : 78;
    const accept = req.headers.accept || "";
    const wantsAvif = accept.includes("image/avif");
    const wantsWebp = accept.includes("image/webp");
    const format = wantsAvif ? "avif" : wantsWebp ? "webp" : "jpeg";

    const cacheKey = `${parsedUrl.toString()}|w=${width}|q=${quality}|f=${format}`;
    const now = Date.now();
    const cached = optimizedImageCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.set({
        "Content-Type": cached.contentType,
        "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400",
        Vary: "Accept",
      });
      return res.send(cached.buffer);
    }

    try {
      let pending = inFlightImageRequests.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const upstream = await fetch(parsedUrl.toString());
          if (!upstream.ok) {
            throw new Error(`Upstream status ${upstream.status}`);
          }
          const origContentType = upstream.headers.get("content-type") || "image/jpeg";
          const inputBuffer = Buffer.from(await upstream.arrayBuffer());

          try {
            const pipeline = sharp(inputBuffer)
              .rotate()
              .resize({ width, withoutEnlargement: true });
            let outBuffer: Buffer;
            let outType: string;
            if (wantsAvif) {
              const avifQuality = Math.min(75, Math.max(38, quality - 20));
              outBuffer = await pipeline.avif({ quality: avifQuality, effort: 4 }).toBuffer();
              outType = "image/avif";
            } else if (wantsWebp) {
              outBuffer = await pipeline.webp({ quality, effort: 3 }).toBuffer();
              outType = "image/webp";
            } else {
              outBuffer = await pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
              outType = "image/jpeg";
            }
            return { buffer: outBuffer, contentType: outType };
          } catch {
            return { buffer: inputBuffer, contentType: origContentType };
          }
        })();
        inFlightImageRequests.set(cacheKey, pending);
      }

      const result = await pending;
      inFlightImageRequests.delete(cacheKey);

      if (optimizedImageCache.size >= MAX_IMG_CACHE_ENTRIES) {
        const oldestKey = optimizedImageCache.keys().next().value;
        if (oldestKey) optimizedImageCache.delete(oldestKey);
      }
      optimizedImageCache.set(cacheKey, {
        ...result,
        expiresAt: Date.now() + IMG_CACHE_TTL,
      });

      res.set({
        "Content-Type": result.contentType,
        "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400",
        Vary: "Accept",
      });
      return res.send(result.buffer);
    } catch (err) {
      inFlightImageRequests.delete(cacheKey);
      console.warn(`Image optimization error for ${parsedUrl.toString()}:`, err);
      return res.redirect(302, parsedUrl.toString());
    }
  };

  app.get("/_img", handleOptimizedImage);
  app.get("/api/img", handleOptimizedImage);

  // Middleware to parse JSON bodies for our own custom routes
  app.use(express.json({ limit: '25mb' }));

  // API Route for sending email
  app.post("/api/send-email", async (req, res) => {
    try {
      const { name, email, phone, subject, message } = req.body;
      const resendKey = process.env.RESEND_API_KEY;

      if (!resendKey) {
        return res.status(500).json({ error: "RESEND_API_KEY environment variable is not set." });
      }

      const resend = new Resend(resendKey);

      let subjectText = "聯絡表單";
      if (subject === "wedding-invitation") subjectText = "喜帖訂做";
      if (subject === "illustration") subjectText = "插畫繪製";
      if (subject === "other") subjectText = "其他合作";

      const htmlContent = `
        <h3>新的聯絡表單訊息</h3>
        <p><strong>姓名：</strong> ${name}</p>
        <p><strong>Email：</strong> ${email}</p>
        <p><strong>電話：</strong> ${phone || "未提供"}</p>
        <p><strong>主題：</strong> ${subjectText}</p>
        <p><strong>訊息：</strong></p>
        <p>${message}</p>
      `;

      const { data, error } = await resend.emails.send({
        from: "MINIStyleCards <info@ministylecards.com>",
        to: ["info@ministylecards.com"],
        subject: `MINIStyleCards 聯絡表單 - ${subjectText} - ${name}`,
        html: htmlContent,
      });

      if (error) {
        console.error("Resend Error:", error);
        return res.status(400).json({ error });
      }

      res.status(200).json({ success: true, data });
    } catch (error) {
      console.error("Server Error:", error);
      res.status(500).json({ error: "Failed to send email." });
    }
  });




  interface OrderEmailPayload {
    orderId?: string | number;
    amount: number;
    cardholder: {
      name: string;
      email: string;
      phone_number?: string;
    };
    orderDetails?: {
      items?: any[];
      shippingFee?: number;
    };
    receiptPdf?: string | null;
  }

  const PENDING_EMAIL_TTL = 60 * 60 * 1000; // 1 hour
  const SENT_EMAIL_TTL = 24 * 60 * 60 * 1000; // 24 hours
  const pendingOrderEmails = new Map<string, { payload: OrderEmailPayload; expiresAt: number }>();
  const sentOrderEmails = new Map<string, number>();

  const pruneEmailMaps = () => {
    const now = Date.now();
    for (const [k, v] of pendingOrderEmails.entries()) {
      if (v.expiresAt <= now) pendingOrderEmails.delete(k);
    }
    for (const [k, exp] of sentOrderEmails.entries()) {
      if (exp <= now) sentOrderEmails.delete(k);
    }
  };

  async function sendOrderReceiptEmail(payload: OrderEmailPayload): Promise<{ sent: boolean; alreadySent?: boolean; error?: string }> {
    pruneEmailMaps();
    const orderKey = payload.orderId ? String(payload.orderId).trim() : '';
    if (orderKey && sentOrderEmails.has(orderKey)) {
      return { sent: true, alreadySent: true };
    }

    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      console.warn("RESEND_API_KEY is not set; skipping order receipt email.");
      return { sent: false, error: "RESEND_API_KEY not configured" };
    }

    if (!payload.cardholder?.email) {
      console.warn("Missing cardholder email; skipping order receipt email.");
      return { sent: false, error: "Missing recipient email" };
    }

    try {
      const resend = new Resend(resendKey);
      const roundedTotal = Math.round(Number(payload.amount) || 0);
      const roundedShipping = Math.round(Number(payload.orderDetails?.shippingFee) || 0);

      const shippingFeeDisplay = roundedShipping > 0
        ? `<p>運費：NT$ ${roundedShipping.toLocaleString('zh-TW')}</p>`
        : '';

      const orderIdDisplay = orderKey ? `<p>訂單編號：#${orderKey}</p>` : '';

      const emailHtml = `
        <h2>感謝您的訂購！這是您的 Mini Style Cards 訂單明細</h2>
        <p>親愛的 ${payload.cardholder.name || '顧客'} 您好：</p>
        <p>我們已收到您的付款（訂單處理中）。</p>
        ${orderIdDisplay}
        <br/>
        <h3>訂單摘要：</h3>
        <ul>
          ${payload.orderDetails?.items?.map((item: any) => {
            const itemSubtotal = Math.round((Number(item.price) || 0) * (Number(item.quantity) || 0));
            return `
            <li>${item.name} x ${item.quantity} - NT$ ${itemSubtotal.toLocaleString('zh-TW')}
              ${item.eventDate ? `<br/><span style="color: #c98f6a">宴客 / 活動日期: ${item.eventDate}</span>` : ''}
              ${item.customizations?.length > 0 ? `<ul>${item.customizations.map((c: any) => `<li>+ ${c.name}${c.desc && c.desc !== c.name && c.desc !== '數量未滿 100 份酌收基本上機費' ? ` - ${c.desc}` : ''} ${c.price > 0 ? '(+NT$ ' + Math.round(Number(c.price)).toLocaleString('zh-TW') + ')' : ''}</li>`).join('')}</ul>` : ''}
            </li>
          `;
          }).join('') || ''}
        </ul>
        ${shippingFeeDisplay}
        <p>總金額：NT$ ${roundedTotal.toLocaleString('zh-TW')}</p>
        <p>這封郵件包含了您的訂單詳細內容與製作條款的 PDF 附檔，請查收。</p>
        <br/>
        <p style="color: #666; font-size: 0.9em; margin-bottom: 20px;">這封郵件是系統自動發出，請不要直接回覆。如有任何問題請隨時與我們聯繫：<br/>
        info@ministylecards.com / 03-4687530</p>
        <p>Mini Style Cards 團隊敬上</p>
      `;

      const attachments: Array<{ filename: string; content: Buffer; contentType: string }> = [];
      if (payload.receiptPdf && typeof payload.receiptPdf === 'string') {
        const cleanBase64 = payload.receiptPdf.includes(',')
          ? payload.receiptPdf.split(',')[1]
          : payload.receiptPdf;
        const pdfBuffer = Buffer.from(cleanBase64, 'base64');
        if (pdfBuffer.length > 0) {
          attachments.push({
            filename: orderKey ? `order-${orderKey}-receipt.pdf` : 'receipt.pdf',
            content: pdfBuffer,
            contentType: 'application/pdf',
          });
        }
      }

      const emailRes = await resend.emails.send({
        from: "Mini Style Cards <info@ministylecards.com>",
        to: [payload.cardholder.email, "info@ministylecards.com"],
        subject: orderKey
          ? `Mini Style Cards - 訂單 #${orderKey} 成功通知與明細`
          : "Mini Style Cards - 訂單成功通知與明細",
        html: emailHtml,
        attachments,
      });

      if (emailRes.error) {
        console.error("Resend API returned error:", emailRes.error);
        return { sent: false, error: emailRes.error.message || "Resend error" };
      }

      if (orderKey) {
        sentOrderEmails.set(orderKey, Date.now() + SENT_EMAIL_TTL);
      }
      console.log(`Order receipt email sent successfully to ${payload.cardholder.email} (PDF attached: ${attachments.length > 0})`);
      return { sent: true };
    } catch (emailErr: any) {
      console.error("Failed to send order email:", emailErr);
      return { sent: false, error: emailErr?.message || "Unknown email error" };
    }
  }

  async function triggerPendingOrderEmail(orderId?: string, recTradeId?: string) {
    const keys = [
      orderId ? `order:${orderId.trim()}` : '',
      recTradeId ? `trade:${recTradeId.trim()}` : '',
    ].filter(Boolean);

    for (const key of keys) {
      const entry = pendingOrderEmails.get(key);
      if (entry) {
        pendingOrderEmails.delete(key);
        if (entry.payload.orderId) {
          pendingOrderEmails.delete(`order:${String(entry.payload.orderId).trim()}`);
        }
        await sendOrderReceiptEmail(entry.payload);
        return;
      }
    }
  }

  // Fallback endpoint to send order receipt PDF email after payment / 3D Secure completion
  app.post("/api/send-order-receipt", async (req, res) => {
    const { orderId, amount, cardholder, orderDetails, receiptPdf } = req.body || {};
    if (!cardholder?.email) {
      return res.status(400).json({ success: false, error: "Missing cardholder email." });
    }
    const result = await sendOrderReceiptEmail({
      orderId,
      amount: Math.round(Number(amount) || 0),
      cardholder,
      orderDetails,
      receiptPdf,
    });
    if (!result.sent) {
      return res.status(500).json({ success: false, error: result.error });
    }
    return res.status(200).json({ success: true, alreadySent: Boolean(result.alreadySent) });
  });

  // TapPay Notify Webhook
  app.post("/api/tappay/notify", (req, res) => {
    console.log("TapPay Notify Webhook Received:", req.body);
    // 收到 webhook 後務必回覆 200 OK 告知 TapPay 已收到
    res.status(200).send("OK");
  });

  // TapPay Result Webhook (Frontend Redirect Override)
  app.get("/api/tappay/result", async (req, res) => {
    console.log("TapPay Result Webhook (GET) Received:", req.query);
    const statusStr = String(req.query.status ?? '');
    const orderId = String(req.query.order_id ?? '');
    const recTradeId = String(req.query.rec_trade_id ?? '');
    if (statusStr === '0') {
      await triggerPendingOrderEmail(orderId, recTradeId);
      const qs = orderId ? `?order_id=${encodeURIComponent(orderId)}` : '';
      res.redirect(`/order/success${qs}`);
    } else {
      res.redirect("/checkout?payment_error=true");
    }
  });

  app.post("/api/tappay/result", async (req, res) => {
    console.log("TapPay Result Webhook (POST) Received:", req.body);
    const statusStr = req.body.status !== undefined ? String(req.body.status) : String(req.query.status ?? '');
    const orderId = String(req.body.order_id ?? req.query.order_id ?? '');
    const recTradeId = String(req.body.rec_trade_id ?? req.query.rec_trade_id ?? '');
    if (statusStr === '0') {
      await triggerPendingOrderEmail(orderId, recTradeId);
      const qs = orderId ? `?order_id=${encodeURIComponent(orderId)}` : '';
      res.redirect(`/order/success${qs}`);
    } else {
      res.redirect("/checkout?payment_error=true");
    }
  });

  // TapPay Pay By Prime API
  app.post("/api/pay", async (req, res) => {
    try {
      const { prime, amount, cardholder, orderId, orderDetails, receiptPdf } = req.body;
      const roundedAmount = Math.round(Number(amount));

      if (!Number.isFinite(roundedAmount) || roundedAmount <= 0) {
        return res.status(400).json({ error: "Invalid payment amount." });
      }
      
      const partnerKey = (process.env.TAPPAY_PARTNER_KEY || "partner_ZaOrjOXKW8tatPaQsx2LDH3HOEF1FKgWp1jLVBFBYElX6vbyz0EHOorY").trim();
      const merchantId = (process.env.TAPPAY_MERCHANT_ID || "ministyle_CTBC").trim();
      const tapPayEnv = process.env.TAPPAY_ENV || 'sandbox';

      if (tapPayEnv === 'production' && partnerKey.includes('ZaOrjOXK')) {
         console.warn('【錯誤】後端宣告了正式環境 (production)，但 TAPPAY_PARTNER_KEY 使用的是測試環境金鑰！這會導致 TapPay 回傳 Invalid arguments : prime');
      }
      
      if (!process.env.TAPPAY_PARTNER_KEY || !process.env.TAPPAY_MERCHANT_ID) {
         console.warn('TapPay 測試參數缺失，將使用預設佔位符，可能導致 API 認證失敗。請在環境變數設定 TAPPAY_PARTNER_KEY 與 TAPPAY_MERCHANT_ID。');
      }

      const tapPayUrl = tapPayEnv === 'production' 
        ? 'https://prod.tappaysdk.com/tpc/payment/pay-by-prime'
        : 'https://sandbox.tappaysdk.com/tpc/payment/pay-by-prime';

      const frontendRedirectUrl = `${req.protocol}://${req.get('host')}/api/tappay/result?order_id=${orderId || ''}`;
      const backendUrl = process.env.WEBSITE_API_URL || "https://admin.ministylecards.com";
      const backendNotifyUrl = `${backendUrl}/api/tappay/notify?order_id=${orderId || ''}`;

      const response = await fetch(tapPayUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": partnerKey,
        },
        body: JSON.stringify({
          prime: prime,
          partner_key: partnerKey,
          merchant_id: merchantId,
          details: "Mini Style Cards Order",
          amount: roundedAmount,
          cardholder: cardholder,
          remember: false,
          result_url: {
            frontend_redirect_url: frontendRedirectUrl,
            backend_notify_url: backendNotifyUrl
          }
        }),
      });

      const data = await response.json();
      if (data.status !== 0) {
        console.error("TapPay Error:", data);
        return res.status(400).json({ 
          error: data.msg || "Payment failed", 
          details: data,
          debug: { merchantId, partnerKeyLength: partnerKey.length } 
        });
      }

      const emailPayload: OrderEmailPayload = {
        orderId,
        amount: roundedAmount,
        cardholder,
        orderDetails,
        receiptPdf,
      };

      // If 3D Secure is triggered, TapPay returns a payment_url; store receipt so /api/tappay/result sends it once verified.
      if (data.payment_url) {
         console.log("3D Secure required. Caching pending receipt email and returning payment_url.");
         pruneEmailMaps();
         const expiresAt = Date.now() + PENDING_EMAIL_TTL;
         if (orderId) {
           pendingOrderEmails.set(`order:${String(orderId).trim()}`, { payload: emailPayload, expiresAt });
         }
         if (data.rec_trade_id) {
           pendingOrderEmails.set(`trade:${String(data.rec_trade_id).trim()}`, { payload: emailPayload, expiresAt });
         }
         return res.status(200).json({ success: true, payment_url: data.payment_url });
      }

      const emailResult = await sendOrderReceiptEmail(emailPayload);
      res.status(200).json({ success: true, emailSent: emailResult.sent, data });
    } catch (error) {
      console.error("Payment Error:", error);
      res.status(500).json({ error: "Server payment error." });
    }
  });

  const ASSET_EXT_REGEX = /\.(js|mjs|cjs|ts|tsx|jsx|css|scss|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|eot|json|xml|txt|map|pdf|mp4|webm|html)$/i;

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.use(async (req, res, next) => {
      if (
        req.method !== "GET" ||
        req.path.startsWith("/api/") ||
        req.path.startsWith("/@") ||
        req.path.startsWith("/src/") ||
        req.path.startsWith("/node_modules/") ||
        req.path.startsWith("/assets/") ||
        ASSET_EXT_REGEX.test(req.path)
      ) {
        return next();
      }

      const accept = req.headers.accept || "";
      if (!accept.includes("text/html") && accept !== "*/*" && accept !== "") {
        return next();
      }

      const resolution = await resolveRouteRequest(req.path, req.originalUrl);
      if (resolution.action === "redirect") {
        return res.redirect(resolution.status, resolution.location);
      }

      try {
        const rawTemplate = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf-8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const finalHtml = injectRouteMetaHtml(transformed, resolution.meta);
        return res.status(resolution.status).set({ "Content-Type": "text/html" }).end(finalHtml);
      } catch (err) {
        return next(err);
      }
    });

    // We must use vite middlewares AFTER our custom API routes and route handler
    app.use(vite.middlewares);
  } else {
    // Production setup
    const distPath = path.join(process.cwd(), "dist");
    const distHtml = fs.readFileSync(path.join(distPath, "index.html"), "utf-8");
    app.use(express.static(distPath, { index: false, maxAge: "7d" }));
    app.get("*", async (req, res) => {
      if (ASSET_EXT_REGEX.test(req.path)) {
        return res.status(404).end();
      }
      const resolution = await resolveRouteRequest(req.path, req.originalUrl);
      if (resolution.action === "redirect") {
        return res.redirect(resolution.status, resolution.location);
      }
      const finalHtml = injectRouteMetaHtml(distHtml, resolution.meta);
      return res.status(resolution.status).set({ "Content-Type": "text/html" }).send(finalHtml);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
