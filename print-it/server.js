// Print Catalyst shop server. Runs on the shop PC; customers on the shop WiFi open it in a browser.
// Files stay on this PC. Only payment details go to Razorpay.
const http = require("http"), fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const { PDFDocument } = require("pdf-lib");
const { print } = require("pdf-to-printer");
const S = require("./settings.json");

const DIR = path.join(os.tmpdir(), "printcatalyst");
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
const orders = new Map();
const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

async function rzp(method, p, body) {
  const r = await fetch("https://api.razorpay.com/v1" + p, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Basic " + Buffer.from(S.razorpayKeyId + ":" + S.razorpayKeySecret).toString("base64")
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const j = await r.json();
  if (!r.ok) throw new Error((j.error && j.error.description) || "Razorpay error");
  return j;
}

async function toPdf(buf, kind) {
  if (kind === "pdf") return buf;
  const doc = await PDFDocument.create();
  const img = await doc.embedJpg(buf);
  const [W, H] = img.width > img.height ? [841.89, 595.28] : [595.28, 841.89];
  const page = doc.addPage([W, H]);
  const k = Math.min(W / img.width, H / img.height);
  page.drawImage(img, { x: (W - img.width * k) / 2, y: (H - img.height * k) / 2, width: img.width * k, height: img.height * k });
  return Buffer.from(await doc.save());
}

const bad = m => { const e = new Error(m); e.friendly = true; return e; };

function parsePages(str, total) {
  const t = String(str || "").replace(/\s/g, "");
  if (!t) return [...Array(total).keys()];
  const set = new Set();
  for (const part of t.split(",")) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw bad("Pages must look like 1-3,5");
    let a = +m[1], b = m[2] ? +m[2] : a;
    if (a > b) [a, b] = [b, a];
    if (a < 1 || b > total) throw bad(`This file has ${total} page(s).`);
    for (let i = a; i <= b; i++) set.add(i - 1);
  }
  return [...set].sort((x, y) => x - y);
}

function validCrop(c) {
  if (!c || typeof c !== "object") return null;
  const n = v => Math.min(1, Math.max(0, Number(v) || 0));
  const x = n(c.x), y = n(c.y), w = Math.min(n(c.w), 1 - x), h = Math.min(n(c.h), 1 - y);
  return w < 0.02 || h < 0.02 ? null : { x, y, w, h };
}

async function buildPdf(buf, kind, pagesStr, cropIn) {
  if (kind === "image") return { pdf: await toPdf(buf, "image"), pages: 1 };
  const src = await PDFDocument.load(buf, { ignoreEncryption: true });
  const idx = parsePages(pagesStr, src.getPageCount());
  const c = validCrop(cropIn);
  const out = await PDFDocument.create();
  if (!c) {
    (await out.copyPages(src, idx)).forEach(p => out.addPage(p));
  } else {
    for (const i of idx) {
      const sp = src.getPage(i);
      if (sp.getRotation().angle % 360) throw bad("Cropping is not supported on rotated pages.");
      const cb = sp.getCropBox();
      const box = {
        left: cb.x + c.x * cb.width, right: cb.x + (c.x + c.w) * cb.width,
        top: cb.y + cb.height - c.y * cb.height, bottom: cb.y + cb.height - (c.y + c.h) * cb.height
      };
      const emb = await out.embedPage(sp, box);
      const cw = box.right - box.left, ch = box.top - box.bottom;
      const [W, H] = cw > ch ? [841.89, 595.28] : [595.28, 841.89];
      const m = 18, k = Math.min((W - 2 * m) / cw, (H - 2 * m) / ch);
      out.addPage([W, H]).drawPage(emb, { x: (W - cw * k) / 2, y: (H - ch * k) / 2, xScale: k, yScale: k });
    }
  }
  return { pdf: Buffer.from(await out.save()), pages: idx.length };
}

async function newOrder(j) {
  if (orders.size >= 50) throw new Error("The shop is busy. Please try again in a few minutes.");
  const kind = j.kind === "pdf" ? "pdf" : "image";
  const copies = Math.min(99, Math.max(1, parseInt(j.copies, 10) || 1));
  const color = j.color === "bw" ? "bw" : "color";
  let pdf, pages;
  try {
    ({ pdf, pages } = await buildPdf(Buffer.from(String(j.data || ""), "base64"), kind, j.pages, j.crop));
  } catch (e) { throw new Error(e.friendly ? e.message : "Could not read this file."); }
  const amount = Math.round(pages * copies * (color === "bw" ? S.priceBW : S.priceColor) * 100);
  const id = crypto.randomBytes(12).toString("hex");
  const link = await rzp("POST", "/payment_links", {
    amount, currency: "INR", accept_partial: false, reference_id: id,
    description: "Print job", notify: { sms: false, email: false }, reminder_enable: false
  });
  const file = path.join(DIR, id + ".pdf");
  fs.writeFileSync(file, pdf);
  orders.set(id, { file, copies, color, amount, linkId: link.id, status: "awaiting_payment", created: Date.now() });
  log("Order", id, pages, "pages, Rs", amount / 100);
  return { id, pages, copies, amount: amount / 100, payUrl: link.short_url };
}

function drop(id) {
  const o = orders.get(id); if (!o) return;
  fs.unlink(o.file, () => {});
  if (o.status === "awaiting_payment") rzp("POST", `/payment_links/${o.linkId}/cancel`).catch(() => {});
  orders.delete(id);
}

async function printOrder(id, o) {
  try {
    await print(o.file, {
      printer: S.printer || undefined, copies: o.copies, paperSize: "A4", scale: "fit",
      monochrome: o.color === "bw", side: "simplex"
    });
    o.status = "printed"; log("Printed", id);
  } catch (e) {
    o.status = "failed";
    o.error = "Printing failed. Your payment is safe: please contact the shop.";
    log("PRINT FAILED after payment, refund may be needed:", id, "Rs", o.amount / 100, e.message);
  }
  o.finished = Date.now();
}

setInterval(async () => {
  for (const [id, o] of orders) {
    if (o.busy) continue;
    if (o.status === "awaiting_payment") {
      if (Date.now() - o.created > 30 * 60e3) { drop(id); continue; }
      o.busy = true;
      try {
        const l = await rzp("GET", "/payment_links/" + o.linkId);
        if (l.status === "paid" && l.amount_paid >= o.amount) { o.status = "printing"; await printOrder(id, o); }
      } catch (e) { log("Payment check failed", id, e.message); }
      o.busy = false;
    } else if ((o.status === "printed" || o.status === "failed") && Date.now() - o.finished > 10 * 60e3) {
      drop(id);
    }
  }
}, 4000);

function readBody(req) {
  return new Promise((res, rej) => {
    let n = 0; const chunks = [];
    req.on("data", c => { n += c.length; if (n > 16e6) { rej(new Error("File is too large (limit about 11 MB).")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { res(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch (e) { rej(new Error("Bad request.")); } });
  });
}

http.createServer(async (req, res) => {
  const send = (c, o) => { res.writeHead(c, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
  try {
    const u = req.url.split("?")[0];
    if (req.method === "GET" && (u === "/" || u === "/style.css")) {
      const f = u === "/" ? "order.html" : "style.css";
      res.writeHead(200, { "Content-Type": f.endsWith(".css") ? "text/css" : "text/html; charset=utf-8" });
      return res.end(fs.readFileSync(path.join(__dirname, "public", f)));
    }
    const VENDOR = { "/vendor/pdf.min.js": "pdf.min.js", "/vendor/pdf.worker.min.js": "pdf.worker.min.js" };
    if (req.method === "GET" && VENDOR[u]) {
      res.writeHead(200, { "Content-Type": "text/javascript" });
      return res.end(fs.readFileSync(path.join(__dirname, "node_modules", "pdfjs-dist", "build", VENDOR[u])));
    }
    if (req.method === "POST" && u === "/api/order") return send(200, await newOrder(await readBody(req)));
    const m = u.match(/^\/api\/status\/([a-f0-9]{24})$/);
    if (req.method === "GET" && m) {
      const o = orders.get(m[1]);
      return o ? send(200, { status: o.status, error: o.error }) : send(404, { error: "Order expired." });
    }
    send(404, { error: "Not found" });
  } catch (e) { send(400, { error: e.message || "Something went wrong." }); }
}).listen(S.port || 3000, "0.0.0.0", () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i.family === "IPv4" && !i.internal).map(i => i.address);
  log("Shop server running. Customers on the shop WiFi open:");
  ips.forEach(ip => log("   http://" + ip + ":" + (S.port || 3000)));
});
