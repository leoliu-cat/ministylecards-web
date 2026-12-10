import express from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import { Resend } from "resend";
import dotenv from "dotenv";
import { createProxyMiddleware } from "http-proxy-middleware";
import compression from "compression";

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

const STATIC_APP_ROUTES = new Set([
  "/",
  "/wedding-invitations",
  "/marriage-certificate",
  "/wedding-favors",
  "/essential-design",
  "/illustration",
  "/wedding-website",
  "/process",
  "/about",
  "/contact",
  "/terms",
  "/privacy",
  "/notice",
  "/journal",
  "/favorites",
  "/cart",
  "/checkout",
  "/order/success",
  "/api/tappay/result",
  "/collections",
  "/collections/new-arrival",
  "/new-arrival",
  "/login",
]);

async function isValidAppRoute(reqPath: string): Promise<boolean> {
  const cleanPath = reqPath.length > 1 ? reqPath.replace(/\/+$/, "") : reqPath;
  if (STATIC_APP_ROUTES.has(cleanPath)) return true;

  if (cleanPath.startsWith("/product/")) {
    const productParam = cleanPath.slice("/product/".length);
    if (!productParam || productParam.includes("/")) return false;
    let decoded = productParam;
    try {
      decoded = decodeURIComponent(productParam);
    } catch {}
    try {
      const productsRes = await fetchJsonCached("/api/products?limit=1000");
      const products = Array.isArray(productsRes) ? productsRes : productsRes?.docs || [];
      return products.some((p: any) => {
        const s = p.slug ? String(p.slug).split("/").pop() : "";
        return (
          (s && (s === productParam || s === decoded)) ||
          String(p.id) === productParam ||
          String(p.id) === decoded
        );
      });
    } catch {
      return true;
    }
  }

  if (cleanPath.startsWith("/collections/")) {
    const collectionParam = cleanPath.slice("/collections/".length);
    if (!collectionParam || collectionParam.includes("/")) return false;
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
      const matchedCol = collections.some(
        (c: any) =>
          c.slug === collectionParam ||
          c.slug === decoded ||
          String(c.id) === collectionParam ||
          String(c.id) === decoded
      );
      if (matchedCol) return true;
      return products.some(
        (p: any) => String(p.collection_id) === collectionParam || String(p.collection_id) === decoded
      );
    } catch {
      return true;
    }
  }

  if (cleanPath.startsWith("/journal/")) {
    const journalParam = cleanPath.slice("/journal/".length);
    if (!journalParam || journalParam.includes("/")) return false;
    let decoded = journalParam;
    try {
      decoded = decodeURIComponent(journalParam);
    } catch {}
    try {
      const postsRes = await fetchJsonCached("/api/posts?limit=1000");
      const posts = Array.isArray(postsRes) ? postsRes : postsRes?.docs || [];
      const foundInList = posts.some(
        (post: any) =>
          post.slug === journalParam ||
          post.slug === decoded ||
          String(post.id) === journalParam ||
          String(post.id) === decoded
      );
      if (foundInList) return true;

      const directRes = await fetch(`https://admin.ministylecards.com/api/posts/${encodeURIComponent(decoded)}`);
      if (directRes.status === 404) return false;
      if (directRes.ok) {
        const data = await directRes.json().catch(() => null);
        return Boolean(data && !data.error);
      }
      return false;
    } catch {
      return true;
    }
  }

  return false;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // App-level compression
  app.use(compression());

  // Redirect non-www apex domain to canonical www.ministylecards.com
  app.use((req, res, next) => {
    const rawHost = (req.headers["x-forwarded-host"] || req.headers.host || "").toString();
    const hostname = rawHost.split(",")[0].trim().toLowerCase().split(":")[0];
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

      const valid = await isValidAppRoute(req.path);
      if (!valid) {
        try {
          const template = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf-8");
          const html = await vite.transformIndexHtml(req.originalUrl, template);
          return res.status(404).set({ "Content-Type": "text/html" }).end(html);
        } catch (err) {
          return next(err);
        }
      }

      return next();
    });

    // We must use vite middlewares AFTER our custom API routes and 404 check
    app.use(vite.middlewares);
  } else {
    // Production setup
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", async (req, res) => {
      if (ASSET_EXT_REGEX.test(req.path)) {
        return res.status(404).end();
      }
      const valid = await isValidAppRoute(req.path);
      return res.status(valid ? 200 : 404).sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
