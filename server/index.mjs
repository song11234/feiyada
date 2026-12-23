import {
  filterOrders,
  orderStatuses,
  productionBases,
  validOrderDate,
} from "../shared/order-filters.mjs";
import {
  resolveOrderClient,
  clientForOrder,
  customerQr,
  activeOrdersSql,
} from "./customer-model.mjs";
import { createServiceRouter } from "./service.mjs";
import { disableProductContactQr, handleCallback, makeProductContactQr, resolveProductState, verifyCallback, wecomStatus } from "./wecom.mjs";
import express from "express";
import multer from "multer";
import QRCode from "qrcode";
import { z } from "zod";
import { spawn } from "node:child_process";
import { scryptSync, timingSafeEqual, randomBytes } from "node:crypto";
import {
  existsSync,
  readFileSync,
  unlinkSync,
  statSync,
  renameSync,
} from "node:fs";
import { resolve, extname } from "node:path";
import { db, uid, now, uploadDir, createOrder, addUser } from "./db.mjs";
const app = express();
function transcode(input) {
  return new Promise((resolvePromise, reject) => {
    const output = input + ".mp4";
    const args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      input,
      "-vf",
      "scale='min(1280,iw)':-2",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "25",
      "-c:a",
      "aac",
      "-b:a",
      "96k",
      "-movflags",
      "+faststart",
      output,
    ];
    const child = spawn(process.env.FFMPEG_PATH || "ffmpeg", args, {
      windowsHide: true,
    });
    let errors = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("视频处理超时，请上传较短的视频"));
    }, 180000);
    child.stderr.on("data", (x) => {
      errors += x.toString();
    });
    child.on("error", () => {
      clearTimeout(timer);
      reject(new Error("未找到视频转码工具，请安装 FFmpeg 或配置 FFMPEG_PATH"));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) {
        unlinkSync(input);
        renameSync(output, input);
        resolvePromise();
      } else {
        if (existsSync(output)) unlinkSync(output);
        reject(new Error("视频转码失败，请上传可正常播放的 MP4 视频"));
      }
    });
  });
}

const dev = process.argv.includes("--dev");
const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || "127.0.0.1";
app.disable("x-powered-by");
// The production nginx listener supplies the client IP and always replaces forwarded headers.
if (process.env.TRUST_PROXY === "loopback") app.set("trust proxy", "loopback");
// WeCom sends XML; parse it before the general JSON parser consumes request streams.
app.use("/api/wecom/callback", express.text({ type: "*/*", limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.path.startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
  next();
});
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
const audit = (req, action, target) =>
  db
    .prepare("INSERT INTO audit(user_id,action,target,created) VALUES(?,?,?,?)")
    .run(req.user?.id || null, action, target, now());
const cookie = (req) => {
  const found = (req.headers.cookie || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith("fyd_session="));
  return found ? found.slice(12) : "";
};
app.use("/api", (req, res, next) => {
  const token =
    req.headers.authorization?.replace(/^Bearer /, "") || cookie(req);
  if (token) {
    const row = db
      .prepare(
        "SELECT u.id,u.name,u.username,u.role,u.active FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.token=? AND s.expires>?",
      )
      .get(token, Date.now());
    if (row?.active) req.user = row;
  }
  next();
});
const auth = (roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: "请先登录" });
  if (roles && !roles.includes(req.user.role))
    return res.status(403).json({ error: "当前账号没有此操作权限" });
  next();
};
const staff = ["admin", "operator", "service"];
const parse = (schema, value) => schema.parse(value);
const publicBrand = () =>
  JSON.parse(
    db.prepare("SELECT data FROM settings WHERE id='brand'").get().data,
  );
const rowOrder = (row) =>
  row
    ? {
        id: row.id,
        token: row.token,
        code: row.code,
        created: row.created,
        ...JSON.parse(row.data),
        clientId: row.client_id,
      }
    : null;
const getOrder = (id) =>
  rowOrder(
    db
      .prepare(
        "SELECT o.* FROM orders o JOIN clients c ON c.id=o.client_id WHERE o.id=? AND c.deleted_at IS NULL",
      )
      .get(id),
  );
const getStages = (id, key) =>
  db
    .prepare("SELECT * FROM stages WHERE order_id=? ORDER BY position")
    .all(id)
    .map((s) => ({
      id: s.id,
      position: s.position,
      ...JSON.parse(s.data),
      media: db
        .prepare(
          "SELECT id,name,mime,size,created FROM media WHERE stage_id=? ORDER BY created",
        )
        .all(s.id)
        .map((m) => ({
          ...m,
          url: `/api/media/${m.id}${key ? "?key=" + encodeURIComponent(key) : ""}`,
        })),
    }));
const isInternalTicket = (row) => {
  const d = JSON.parse(row.data);
  return d.visibility === "internal" || !!d.conversationId;
};
const getTicket = (row, key) => ({
  id: row.id,
  orderId: row.order_id,
  created: row.created,
  ...JSON.parse(row.data),
  files: db
    .prepare("SELECT id,name,mime FROM ticket_files WHERE ticket_id=?")
    .all(row.id)
    .map((f) => ({
      ...f,
      url: `/api/ticket-files/${f.id}${key ? "?key=" + encodeURIComponent(key) : ""}`,
    })),
});
const validToken = (t) =>
  typeof t === "string" && t.length >= 32 && t.length <= 100;
const byToken = (token) =>
  validToken(token)
    ? db.prepare("SELECT * FROM orders WHERE token=?").get(token)
    : null;
const attempts = new Map();
function limited(req, res, next) {
  const key = req.ip + req.path;
  const p = attempts.get(key) || { n: 0, at: Date.now() };
  if (Date.now() - p.at > 600000) {
    p.n = 0;
    p.at = Date.now();
  }
  p.n++;
  attempts.set(key, p);
  if (attempts.size > 5000) attempts.clear();
  if (p.n > 30)
    return res.status(429).json({ error: "操作过于频繁，请稍后再试" });
  next();
}
app.get("/api/wecom/callback", (req, res) => {
  try {
    res.type("text/plain").send(verifyCallback(req.query));
  } catch {
    res.status(403).type("text/plain").send("forbidden");
  }
});
app.post("/api/wecom/callback", (req, res) => {
  handleCallback(req.query, typeof req.body === "string" ? req.body : "")
    .then((result) => res.type("text/plain").send(result))
    .catch(() => res.status(403).type("text/plain").send("forbidden"));
});
app.delete("/api/orders/:id/wecom-qr", auth(["admin"]), (req, res) => {
  const order = getOrder(req.params.id);
  if (!order) return res.status(404).json({ error: "订单不存在" });
  disableProductContactQr(order.id);
  audit(req, "停用企业微信产品码", order.id);
  res.json({ ok: true });
});
app.get("/api/public/wecom/product/:state", (req, res) => {
  const result = resolveProductState(req.params.state);
  if (!result) return res.status(404).json({ error: "产品入口已失效，请联系菲亚达获取帮助" });
  res.json(result);
});
app.get("/api/admin/wecom/status", auth(["admin"]), (req, res) =>
  res.json(wecomStatus()),
);
app.post("/api/orders/:id/wecom-qr", auth(["admin"]), wrap(async (req, res) => {
  const order = getOrder(req.params.id);
  if (!order) return res.status(404).json({ error: "订单不存在" });
  res.json(await makeProductContactQr(order));
}));
app.get("/api/health", (req, res) =>
  res.json({
    ok: true,
    version: "0.4.5",
    mode: process.env.NODE_ENV === "production" ? "production" : "local",
    wechatConfigured: !!(process.env.WX_APPID && process.env.WX_SECRET),
  }),
);
app.post("/api/auth/login", limited, (req, res) => {
  const { username, password } = parse(
    z.object({
      username: z.string().min(1).max(64),
      password: z.string().min(1).max(128),
    }),
    req.body,
  );
  const user = db
    .prepare("SELECT * FROM users WHERE username=? AND active=1")
    .get(username);
  const salt = user?.salt || "dummy",
    hash = scryptSync(password, salt, 64);
  if (!user || !timingSafeEqual(hash, Buffer.from(user.hash, "hex")))
    return res.status(401).json({ error: "账号或密码不正确" });
  const token = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
    token,
    user.id,
    Date.now() + 86400000,
  );
  res.cookie("fyd_session", token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.SECURE_COOKIES === "true",
    maxAge: 86400000,
    path: "/",
  });
  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      username: user.username,
    },
  });
});
app.post("/api/auth/logout", (req, res) => {
  const token =
    req.headers.authorization?.replace(/^Bearer /, "") || cookie(req);
  if (token) db.prepare("DELETE FROM sessions WHERE token=?").run(token);
  res.clearCookie("fyd_session", { path: "/" });
  res.json({ ok: true });
});
app.get("/api/auth/me", auth(), (req, res) => res.json(req.user));
app.post(
  "/api/auth/wechat",
  limited,
  wrap(async (req, res) => {
    const { code } = parse(
      z.object({ code: z.string().min(1).max(256) }),
      req.body,
    );
    if (!process.env.WX_APPID || !process.env.WX_SECRET)
      return res
        .status(503)
        .json({ error: "企业微信小程序账号尚未配置，请先通过订单专属码访问" });
    const url = new URL("https://api.weixin.qq.com/sns/jscode2session");
    Object.entries({
      appid: process.env.WX_APPID,
      secret: process.env.WX_SECRET,
      js_code: code,
      grant_type: "authorization_code",
    }).forEach(([k, v]) => url.searchParams.set(k, v));
    const result = await fetch(url, {
      signal: AbortSignal.timeout(10000),
    }).then((r) => r.json());
    if (!result.openid)
      return res.status(400).json({ error: "微信登录失败，请重新尝试" });
    let user = db
      .prepare("SELECT * FROM users WHERE username=?")
      .get("wx_" + result.openid);
    if (!user) {
      addUser({
        username: "wx_" + result.openid,
        name: "微信客户",
        role: "customer",
        password: randomBytes(32).toString("hex"),
      });
      user = db
        .prepare("SELECT * FROM users WHERE username=?")
        .get("wx_" + result.openid);
    }
    const token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
      token,
      user.id,
      Date.now() + 86400000,
    );
    res.json({
      token,
      user: { id: user.id, name: user.name, role: user.role },
    });
  }),
);
app.get("/api/public/content", (req, res) =>
  res.json({
    brand: publicBrand(),
    items: db
      .prepare("SELECT * FROM content")
      .all()
      .map((r) => ({ id: r.id, type: r.type, ...JSON.parse(r.data) }))
      .filter((x) => x.visible)
      .sort((a, b) => (a.sort || 0) - (b.sort || 0)),
  }),
);
app.get("/api/public/demo", (req, res) => {
  if (process.env.NODE_ENV === "production")
    return res.status(404).json({ error: "未开放样板订单" });
  const sample = db
    .prepare(activeOrdersSql)
    .all()
    .find((r) => JSON.parse(r.data).demo);
  res.json({ token: sample?.token || null });
});
app.use("/api/public/trace/:token", (req, res, next) => {
  const row = byToken(req.params.token);
  const c = row ? clientForOrder(row.id) : null;
  if (c && !c.portal_active)
    return res.status(403).json({ error: "该客户入口已停用，请联系厂家" });
  next();
});
app.get("/api/public/trace/:token", (req, res) => {
  const row = byToken(req.params.token);
  if (!row)
    return res
      .status(404)
      .json({ error: "未找到溯源档案，请核对二维码或联系厂家" });
  const customer = clientForOrder(row.id);
  if (customer && !customer.portal_active)
    return res.status(403).json({ error: "该客户入口已停用，请联系厂家" });
  const order = rowOrder(row);
  const { phone, address, owner, ...rest } = order;
  const safe = {
    ...rest,
    owner: owner ? owner.slice(0, 1) + "**" : "客户",
    address: address ? "详细地址已隐藏" : "未提供",
    phone: phone ? phone.slice(0, 3) + "****" + phone.slice(-4) : "",
  };
  db.prepare("INSERT INTO events(kind,order_id,created) VALUES(?,?,?)").run(
    "scan",
    row.id,
    now(),
  );
  res.json({
    order: safe,
    stages: getStages(row.id, req.params.token),
    brand: publicBrand(),
  });
});
app.get("/api/public/trace/:token/tickets", (req, res) => {
  const row = byToken(req.params.token);
  if (!row) return res.status(404).json({ error: "订单访问凭证无效" });
  res.json(
    db
      .prepare("SELECT * FROM tickets WHERE order_id=? ORDER BY created DESC")
      .all(row.id)
      .filter((r) => !isInternalTicket(r))
      .map((r) => {
        const t = getTicket(r, req.params.token);
        return {
          ...t,
          phone: t.phone?.slice(0, 3) + "****" + t.phone?.slice(-4),
        };
      }),
  );
});
const ticketSchema = z.object({
  type: z.enum(["异响", "漏水", "启闭调试", "配件更换", "其他问题"]),
  description: z.string().min(5, "请填写至少5个字的问题描述").max(2000),
  contact: z.string().min(1).max(40),
  phone: z.string().regex(/^1\d{10}$/, "请填写11位手机号"),
  consent: z.literal(true),
});
const ticketUpload = multer({
  dest: uploadDir,
  limits: { fileSize: 30 * 1024 * 1024, files: 4 },
}).array("files", 4);
app.post("/api/public/trace/:token/tickets", limited, (req, res, next) => {
  if (!byToken(req.params.token))
    return res.status(404).json({ error: "订单访问凭证无效" });
  ticketUpload(req, res, (err) => {
    if (err) return next(err);
    try {
      const fields = {
        ...req.body,
        consent: req.body.consent === true || req.body.consent === "true",
      };
      const data = parse(ticketSchema, fields);
      const files = req.files || [];
      if (
        files.some(
          (f) =>
            !/^image\/(jpeg|png|webp)$|^video\/(mp4|quicktime)$/.test(
              f.mimetype,
            ),
        )
      )
        throw new Error("仅支持 JPG、PNG、WebP 图片与 MP4、MOV 视频");
      const row = byToken(req.params.token),
        id = uid("tkt_");
      const timestamp = now();
      db.exec("BEGIN");
      try {
        db.prepare("INSERT INTO tickets VALUES(?,?,?,?)").run(
          id,
          row.id,
          JSON.stringify({
            ...data,
            status: "待受理",
            assignee: "",
            result: "",
            history: [
              { status: "待受理", note: "客户提交报修", at: timestamp },
            ],
          }),
          timestamp,
        );
        for (const f of files)
          db.prepare("INSERT INTO ticket_files VALUES(?,?,?,?,?,?)").run(
            uid("tf_"),
            id,
            resolve(f.path),
            f.originalname,
            f.mimetype,
            f.size,
          );
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      res.status(201).json({ id });
    } catch (e) {
      for (const f of req.files || [])
        if (existsSync(f.path)) unlinkSync(f.path);
      next(e);
    }
  });
});
const customerAttachment = multer({
  dest: uploadDir,
  limits: { fileSize: 30 * 1024 * 1024, files: 1 },
}).single("file");
app.post(
  "/api/public/trace/:token/tickets/:id/files",
  limited,
  (req, res, next) => {
    const order = byToken(req.params.token);
    const ticket = db
      .prepare("SELECT * FROM tickets WHERE id=?")
      .get(req.params.id);
    if (
      !order ||
      !ticket ||
      ticket.order_id !== order.id ||
      isInternalTicket(ticket)
    )
      return res.status(404).json({ error: "工单访问凭证无效" });
    if (
      db
        .prepare("SELECT COUNT(*) AS n FROM ticket_files WHERE ticket_id=?")
        .get(ticket.id).n >= 4
    )
      return res.status(400).json({ error: "每份工单最多4个附件" });
    customerAttachment(req, res, (err) => {
      if (err) return next(err);
      try {
        const currentOrder = byToken(req.params.token);
        const owner = currentOrder ? clientForOrder(currentOrder.id) : null;
        if (!currentOrder || !owner?.portal_active || owner.deleted_at)
          throw new Error("客户入口已失效，附件未保存");
        const f = req.file;
        if (!f) throw new Error("请选择附件");
        if (
          !/^image\/(jpeg|png|webp)$|^video\/(mp4|quicktime)$/.test(f.mimetype)
        )
          throw new Error("不支持此附件格式");
        const id = uid("tf_");
        db.prepare("INSERT INTO ticket_files VALUES(?,?,?,?,?,?)").run(
          id,
          ticket.id,
          resolve(f.path),
          f.originalname,
          f.mimetype,
          f.size,
        );
        res.status(201).json({ id });
      } catch (e) {
        if (req.file && existsSync(req.file.path)) unlinkSync(req.file.path);
        next(e);
      }
    });
  },
);
app.get("/api/media/:id", (req, res) => {
  const m = db.prepare("SELECT * FROM media WHERE id=?").get(req.params.id);
  if (!m) return res.status(404).json({ error: "文件不存在" });
  const order = db
    .prepare("SELECT token FROM orders WHERE id=?")
    .get(m.order_id);
  if (
    !(req.user && staff.includes(req.user.role)) &&
    req.query.key !== order.token
  )
    return res.status(403).json({ error: "无权访问该文件" });
  if (!(req.user && staff.includes(req.user.role))) {
    const c = clientForOrder(m.order_id || m.owner_order_id);
    if (c && !c.portal_active)
      return res.status(403).json({ error: "客户入口已停用" });
  }
  res.type(m.mime).sendFile(m.path);
});
app.get("/api/ticket-files/:id", (req, res) => {
  const m = db
    .prepare(
      "SELECT f.*,o.token,o.id AS owner_order_id,t.data AS ticket_data FROM ticket_files f JOIN tickets t ON f.ticket_id=t.id JOIN orders o ON t.order_id=o.id WHERE f.id=?",
    )
    .get(req.params.id);
  if (!m) return res.status(404).json({ error: "文件不存在" });
  if (
    !(req.user && ["admin", "service"].includes(req.user.role)) &&
    (req.query.key !== m.token || isInternalTicket({ data: m.ticket_data }))
  )
    return res.status(403).json({ error: "无权访问该文件" });
  if (!(req.user && staff.includes(req.user.role))) {
    const c = clientForOrder(m.order_id || m.owner_order_id);
    if (c && !c.portal_active)
      return res.status(403).json({ error: "客户入口已停用" });
  }
  res.type(m.mime).sendFile(m.path);
});
app.post("/api/customer/orders/:token", auth(["customer"]), (req, res) => {
  const row = byToken(req.params.token);
  if (!row) return res.status(404).json({ error: "订单访问凭证无效" });
  db.prepare("INSERT OR IGNORE INTO customer_orders VALUES(?,?)").run(
    req.user.id,
    row.id,
  );
  res.json({ ok: true });
});
app.get("/api/customer/orders", auth(["customer"]), (req, res) =>
  res.json(
    db
      .prepare(
        "SELECT o.* FROM orders o JOIN customer_orders c ON c.order_id=o.id WHERE c.user_id=?",
      )
      .all(req.user.id)
      .map((r) => {
        const o = rowOrder(r);
        return {
          id: o.id,
          token: o.token,
          code: o.code,
          product: o.product,
          status: o.status,
        };
      }),
  ),
);
app.get("/api/dashboard", auth(staff), (req, res) => {
  const orders = db.prepare(activeOrdersSql).all().map(rowOrder);
  const tickets = db
    .prepare("SELECT * FROM tickets")
    .all()
    .map((r) => getTicket(r));
  const trend = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    const date = d.toISOString().slice(0, 10);
    return {
      date,
      label: date.slice(5).replace("-", "/"),
      count: db
        .prepare("SELECT COUNT(*) AS n FROM events WHERE created LIKE ?")
        .get(date + "%").n,
    };
  });
  res.json({
    totalOrders: orders.length,
    inProduction: orders.filter((o) => o.status === "生产中").length,
    delivered: orders.filter((o) => o.status === "已交付").length,
    pendingTickets: tickets.filter((t) => t.status !== "已完成").length,
    scans: db
      .prepare("SELECT COUNT(*) AS n FROM events WHERE kind='scan'")
      .get().n,
    trend,
    orders: orders.slice(0, 5),
    tickets:
      req.user.role === "operator"
        ? []
        : tickets.filter((t) => t.status !== "已完成").slice(0, 4),
    bases: ["佛山基地", "湖北基地"].map((base) => ({
      base,
      count: orders.filter((o) => o.base === base).length,
    })),
    demo: orders.some((o) => o.demo),
  });
});
app.get("/api/orders", auth(staff), (req, res) =>
  res.json(db.prepare(activeOrdersSql).all().map(rowOrder)),
);
const orderSchema = z.object({
  clientId: z.string().max(80).optional(),
  code: z.string().max(40).optional(),
  owner: z.string().min(1).max(40),
  phone: z.string().regex(/^1\d{10}$/, "请填写11位手机号"),
  address: z.string().max(240).default(""),
  layout: z.string().max(80).default(""),
  product: z.string().min(1).max(120),
  profile: z.string().max(200).default(""),
  glass: z.string().max(200).default(""),
  hardware: z.string().max(200).default(""),
  base: z.enum(["佛山基地", "湖北基地"]),
  status: z
    .enum(["待生产", "生产中", "待交付", "已交付", "已归档"])
    .default("待生产"),
  delivery: z.string().max(20).default(""),
  shippedAt: z.string().max(20).default(""),
  warrantyStart: z.string().max(20).default(""),
  warrantyYears: z.coerce.number().int().min(0).max(50).default(10),
  quality: z.string().max(4000).default(""),
});
app.post("/api/orders", auth(["admin"]), (req, res) => {
  const data = parse(orderSchema, req.body);
  let id;
  db.exec("BEGIN");
  try {
    const client = resolveOrderClient(data);
    id = createOrder({ ...data, clientId: client.id });
    db.prepare("UPDATE orders SET client_id=? WHERE id=?").run(client.id, id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  audit(req, "创建订单", id);
  res.status(201).json(getOrder(id));
});
app.get("/api/orders/:id", auth(staff), (req, res) => {
  const order = getOrder(req.params.id);
  if (!order) return res.status(404).json({ error: "订单不存在" });
  res.json({
    order,
    stages: getStages(order.id),
    tickets:
      req.user.role === "operator"
        ? []
        : db
            .prepare("SELECT * FROM tickets WHERE order_id=?")
            .all(order.id)
            .map((r) => getTicket(r)),
  });
});
app.put("/api/orders/:id", auth(["admin"]), (req, res) => {
  const old = getOrder(req.params.id);
  if (!old) return res.status(404).json({ error: "订单不存在" });
  const data = parse(orderSchema, req.body);
  const client = resolveOrderClient(data, old.clientId);
  const moved = client.id !== old.clientId;
  if (moved) {
    db.prepare("DELETE FROM client_orders WHERE order_id=?").run(old.id);
    db.prepare("DELETE FROM customer_orders WHERE order_id=?").run(old.id);
  }
  db.prepare(
    "UPDATE orders SET code=?,data=?,client_id=?,token=? WHERE id=?",
  ).run(
    data.code || old.code,
    JSON.stringify({
      ...data,
      clientId: client.id,
      code: data.code || old.code,
      demo: old.demo || false,
    }),
    client.id,
    moved ? randomBytes(24).toString("hex") : old.token,
    old.id,
  );
  audit(req, moved ? "变更订单归属客户" : "更新订单", old.id);
  res.json(getOrder(old.id));
});
app.get(
  "/api/orders/:id/qr",
  auth(["admin", "operator"]),
  wrap(async (req, res) => {
    const order = getOrder(req.params.id);
    if (!order) return res.status(404).json({ error: "订单不存在" });
    const client = clientForOrder(order.id);
    if (!client) return res.status(404).json({ error: "订单尚未关联客户" });
    const base =
      process.env.PUBLIC_ORIGIN || `${req.protocol}://${req.get("host")}`;
    res.json({ ...(await customerQr(client, base)), orderCode: order.code });
  }),
);
let wxToken = { value: "", until: 0 };
async function generateNativeQr(order) {
  let scene = db
    .prepare("SELECT * FROM order_scenes WHERE order_id=? AND order_token=?")
    .get(order.id, order.token);
  if (!scene) {
    scene = { scene_key: randomBytes(16).toString("hex") };
    db.prepare(
      "INSERT INTO order_scenes(scene_key,order_id,order_token) VALUES(?,?,?) ON CONFLICT(order_id) DO UPDATE SET scene_key=excluded.scene_key,order_token=excluded.order_token",
    ).run(scene.scene_key, order.id, order.token);
  }

  if (!process.env.WX_APPID || !process.env.WX_SECRET) {
    const error = new Error("请先配置企业微信小程序 AppID 和 Secret");
    error.status = 503;
    throw error;
  }
  if (Date.now() > wxToken.until) {
    const p = new URL("https://api.weixin.qq.com/cgi-bin/token");
    Object.entries({
      grant_type: "client_credential",
      appid: process.env.WX_APPID,
      secret: process.env.WX_SECRET,
    }).forEach(([k, v]) => p.searchParams.set(k, v));
    const j = await fetch(p, { signal: AbortSignal.timeout(10000) }).then((r) =>
      r.json(),
    );
    if (!j.access_token)
      throw new Error("微信接口凭证获取失败，请核对企业配置");
    wxToken = {
      value: j.access_token,
      until: Date.now() + (j.expires_in - 300) * 1000,
    };
  }
  const r = await fetch(
    `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${wxToken.value}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scene: scene.scene_key,
        page: "pages/trace/index",
        check_path: true,
        env_version: process.env.WX_ENV_VERSION || "release",
      }),
      signal: AbortSignal.timeout(15000),
    },
  );
  const buffer = Buffer.from(await r.arrayBuffer());
  const png = buffer
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = buffer[0] === 255 && buffer[1] === 216;
  if (!r.ok || (!png && !jpeg))
    throw new Error("微信小程序码生成失败，请核对发布版本和页面路径");
  return {
    buffer,
    mime: png ? "image/png" : "image/jpeg",
    extension: png ? "png" : "jpg",
  };
}
app.get(
  "/api/orders/:id/wechat-qr",
  auth(["admin", "operator"]),
  wrap(async (req, res) => {
    const order = getOrder(req.params.id);
    if (!order) return res.status(404).json({ error: "订单不存在" });
    const result = await generateNativeQr(order);
    if (req.query.format === "json")
      return res.json({
        qr: `data:${result.mime};base64,${result.buffer.toString("base64")}`,
        code: order.code,
        type: "wechat",
        extension: result.extension,
        note: "微信小程序专属码：扫码进入本订单的原生小程序档案。",
      });
    res.type(result.mime).send(result.buffer);
  }),
);
app.get("/api/public/scene/:id", (req, res) => {
  const o = db
    .prepare(
      "SELECT o.* FROM order_scenes s JOIN orders o ON o.id=s.order_id AND o.token=s.order_token JOIN clients c ON c.id=o.client_id WHERE s.scene_key=? AND c.portal_active=1",
    )
    .get(req.params.id);
  if (!o)
    return res
      .status(404)
      .json({ error: "二维码已失效或入口已停用，请向厂家获取最新客户码" });
  res.json({ token: o.token });
});
app.put("/api/stages/:id", auth(["admin", "operator"]), (req, res) => {
  const row = db.prepare("SELECT * FROM stages WHERE id=?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "工序不存在" });
  const data = parse(
    z.object({
      name: z.string().min(1).max(40),
      status: z.enum(["pending", "processing", "completed"]),
      note: z.string().max(2000),
      completedAt: z.string().max(30),
    }),
    req.body,
  );
  db.prepare("UPDATE stages SET data=? WHERE id=?").run(
    JSON.stringify(data),
    row.id,
  );
  audit(req, "更新工序", row.id);
  res.json({ ok: true });
});
const mediaUpload = multer({
  dest: uploadDir,
  limits: { fileSize: 100 * 1024 * 1024, files: 1 },
}).single("file");
app.post(
  "/api/stages/:id/media",
  auth(["admin", "operator"]),
  (req, res, next) => {
    const stage = db
      .prepare("SELECT * FROM stages WHERE id=?")
      .get(req.params.id);
    if (!stage) return res.status(404).json({ error: "工序不存在" });
    mediaUpload(req, res, async (err) => {
      if (err) return next(err);
      try {
        const file = req.file;
        if (!file) throw new Error("请选择文件");
        if (
          !/^video\/(mp4|quicktime)$|^image\/(jpeg|png|webp)$/.test(
            file.mimetype,
          )
        )
          throw new Error("仅支持 MP4、MOV、JPG、PNG、WebP");
        if (file.mimetype.startsWith("video")) {
          await transcode(file.path);
          file.mimetype = "video/mp4";
          file.size = statSync(file.path).size;
        }
        const id = uid("med_");
        db.prepare("INSERT INTO media VALUES(?,?,?,?,?,?,?,?)").run(
          id,
          stage.order_id,
          stage.id,
          resolve(file.path),
          file.originalname,
          file.mimetype,
          file.size,
          now(),
        );
        audit(req, "上传工序资料", id);
        res.status(201).json({ id });
      } catch (e) {
        if (req.file && existsSync(req.file.path)) unlinkSync(req.file.path);
        next(e);
      }
    });
  },
);
app.delete("/api/media/:id", auth(["admin", "operator"]), (req, res) => {
  const row = db.prepare("SELECT * FROM media WHERE id=?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "资料不存在" });
  db.prepare("DELETE FROM media WHERE id=?").run(row.id);
  if (existsSync(row.path)) unlinkSync(row.path);
  audit(req, "删除工序资料", row.id);
  res.json({ ok: true });
});
app.get("/api/tickets", auth(["admin", "service"]), (req, res) =>
  res.json(
    db
      .prepare("SELECT * FROM tickets ORDER BY created DESC")
      .all()
      .map((r) => ({ ...getTicket(r), order: getOrder(r.order_id) })),
  ),
);
app.put("/api/tickets/:id", auth(["admin", "service"]), (req, res) => {
  const row = db.prepare("SELECT * FROM tickets WHERE id=?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "工单不存在" });
  const data = parse(
    z.object({
      status: z.enum(["待受理", "处理中", "已完成"]),
      assignee: z.string().max(80),
      result: z.string().max(2000),
      note: z.string().max(2000),
    }),
    req.body,
  );
  if (data.status === "已完成" && !data.result.trim())
    return res.status(400).json({ error: "完结工单前请填写处理结果" });
  const old = JSON.parse(row.data);
  db.prepare("UPDATE tickets SET data=? WHERE id=?").run(
    JSON.stringify({
      ...old,
      ...data,
      history: [
        ...old.history,
        {
          status: data.status,
          note: data.note || data.result || "更新工单状态",
          at: now(),
        },
      ],
    }),
    row.id,
  );
  audit(req, "处理工单", row.id);
  res.json({ ok: true });
});
const imageUpload = multer({
  dest: uploadDir,
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
}).single("file");
app.post("/api/content-assets", auth(["admin"]), (req, res, next) =>
  imageUpload(req, res, (err) => {
    if (err) return next(err);
    try {
      const f = req.file;
      if (!f) throw new Error("请选择图片");
      if (!/^image\/(jpeg|png|webp)$/.test(f.mimetype))
        throw new Error("仅支持 JPG、PNG、WebP 图片");
      const id = uid("asset_");
      db.prepare("INSERT INTO assets VALUES(?,?,?)").run(
        id,
        resolve(f.path),
        f.mimetype,
      );
      res.status(201).json({ url: "/api/content-assets/" + id });
    } catch (e) {
      if (req.file && existsSync(req.file.path)) unlinkSync(req.file.path);
      next(e);
    }
  }),
);
app.get("/api/content-assets/:id", (req, res) => {
  const a = db.prepare("SELECT * FROM assets WHERE id=?").get(req.params.id);
  if (!a) return res.status(404).json({ error: "图片不存在" });
  res.type(a.mime).sendFile(a.path);
});
app.post(
  "/api/qr-batch",
  auth(["admin", "operator"]),
  wrap(async (req, res) => {
    const { ids, kind } = parse(
      z.object({
        ids: z.array(z.string().max(80)).min(1).max(100),
        kind: z.enum(["web", "wechat"]).default("web"),
      }),
      req.body,
    );
    if (kind === "wechat" && ids.length > 20)
      return res
        .status(400)
        .json({ error: "微信小程序码每批最多20份，请缩小订单筛选范围" });
    const base = (
      process.env.PUBLIC_ORIGIN || `${req.protocol}://${req.get("host")}`
    ).replace(/\/$/, "");
    const rows = [];
    const includedClients = new Set();
    for (const id of ids) {
      const o = getOrder(id);
      if (!o) continue;
      if (kind === "wechat") {
        const r = await generateNativeQr(o);
        rows.push({
          code: o.code,
          owner: o.owner,
          qr: `data:${r.mime};base64,${r.buffer.toString("base64")}`,
        });
      } else {
        const c = clientForOrder(o.id);
        if (!c || includedClients.has(c.id)) continue;
        includedClients.add(c.id);
        const qr = await customerQr(c, base);
        rows.push({ ...qr, owner: c.name });
      }
    }
    res.json(rows);
  }),
);
const brandVideoUpload = multer({
  dest: uploadDir,
  limits: { fileSize: 100 * 1024 * 1024, files: 1 },
}).single("file");
app.post("/api/brand-video", auth(["admin"]), (req, res, next) =>
  brandVideoUpload(req, res, async (err) => {
    if (err) return next(err);
    try {
      const f = req.file;
      if (!f || !/^video\/(mp4|quicktime)$/.test(f.mimetype))
        throw new Error("请选择MP4或MOV视频");
      await transcode(f.path);
      const id = uid("asset_");
      db.prepare("INSERT INTO assets VALUES(?,?,?)").run(
        id,
        resolve(f.path),
        "video/mp4",
      );
      res.status(201).json({ url: "/api/brand-video/" + id });
    } catch (e) {
      if (req.file && existsSync(req.file.path)) unlinkSync(req.file.path);
      next(e);
    }
  }),
);
app.get("/api/brand-video/:id", (req, res) => {
  const a = db.prepare("SELECT * FROM assets WHERE id=?").get(req.params.id);
  if (!a || !a.mime.startsWith("video"))
    return res.status(404).json({ error: "视频不存在" });
  res.type(a.mime).sendFile(a.path);
});
app.get("/api/content", auth(["admin"]), (req, res) =>
  res.json(
    db
      .prepare("SELECT * FROM content")
      .all()
      .map((r) => ({ id: r.id, type: r.type, ...JSON.parse(r.data) })),
  ),
);
const contentSchema = z.object({
  type: z.enum(["product", "case", "brand", "banner", "video"]),
  title: z.string().min(1).max(100),
  subtitle: z.string().max(160).default(""),
  category: z.string().max(60).default(""),
  image: z
    .string()
    .max(1000)
    .refine(
      (v) =>
        !v ||
        v.startsWith("/assets/") ||
        v.startsWith("/api/content-assets/") ||
        v.startsWith("https://"),
      "图片须为站内地址或 HTTPS 链接",
    )
    .default(""),
  description: z.string().max(10000).default(""),
  video: z
    .string()
    .max(1000)
    .refine(
      (v) =>
        !v || v.startsWith("/api/brand-video/") || v.startsWith("https://"),
      "视频须为上传文件或HTTPS地址",
    )
    .default(""),
  sort: z.coerce.number().int().min(0).max(9999).default(0),
  parameters: z.string().max(4000).default(""),
  visible: z.boolean().default(true),
  demo: z.boolean().optional(),
});
app.post("/api/content", auth(["admin"]), (req, res) => {
  const { type, ...data } = parse(contentSchema, req.body),
    id = uid("cnt_");
  db.prepare("INSERT INTO content VALUES(?,?,?)").run(
    id,
    type,
    JSON.stringify(data),
  );
  audit(req, "新增内容", id);
  res.status(201).json({ id });
});
app.put("/api/content/:id", auth(["admin"]), (req, res) => {
  if (!db.prepare("SELECT id FROM content WHERE id=?").get(req.params.id))
    return res.status(404).json({ error: "内容不存在" });
  const { type, ...data } = parse(contentSchema, req.body);
  db.prepare("UPDATE content SET type=?,data=? WHERE id=?").run(
    type,
    JSON.stringify(data),
    req.params.id,
  );
  audit(req, "更新内容", req.params.id);
  res.json({ ok: true });
});
app.delete("/api/content/:id", auth(["admin"]), (req, res) => {
  db.prepare("DELETE FROM content WHERE id=?").run(req.params.id);
  audit(req, "删除内容", req.params.id);
  res.json({ ok: true });
});
app.get("/api/settings", auth(["admin"]), (req, res) =>
  res.json(publicBrand()),
);
app.put("/api/settings", auth(["admin"]), (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(80),
    tagline: z.string().max(160),
    intro: z.string().max(6000),
    phone: z.string().max(40),
    wechat: z.string().max(100),
    address: z.string().max(240),
    warrantyScope: z.string().max(6000),
    privacy: z.string().min(20).max(16000),
    terms: z.string().min(20).max(16000),
  });
  const data = parse(schema, req.body);
  db.prepare("UPDATE settings SET data=? WHERE id='brand'").run(
    JSON.stringify(data),
  );
  audit(req, "修改品牌设置", "brand");
  res.json({ ok: true });
});
app.get("/api/users", auth(["admin"]), (req, res) =>
  res.json(
    db
      .prepare(
        "SELECT id,username,name,role,active FROM users WHERE role!='customer'",
      )
      .all(),
  ),
);
app.post("/api/users", auth(["admin"]), (req, res) => {
  const data = parse(
    z.object({
      username: z.string().regex(/^[a-zA-Z0-9_-]{3,30}$/),
      name: z.string().min(1).max(40),
      role: z.enum(["admin", "operator", "service"]),
      password: z.string().min(10).max(128),
    }),
    req.body,
  );
  const id = addUser(data);
  audit(req, "创建账号", id);
  res.status(201).json({ id });
});
app.put("/api/users/:id", auth(["admin"]), (req, res) => {
  const data = parse(
    z.object({
      name: z.string().min(1).max(40),
      role: z.enum(["admin", "operator", "service"]),
      active: z.boolean(),
      password: z.string().min(10).max(128).optional(),
    }),
    req.body,
  );
  if (req.params.id === req.user.id && (!data.active || data.role !== "admin"))
    return res.status(400).json({ error: "不能停用自己或移除自己的管理权限" });
  db.prepare("UPDATE users SET name=?,role=?,active=? WHERE id=?").run(
    data.name,
    data.role,
    Number(data.active),
    req.params.id,
  );
  if (data.password) {
    const salt = randomBytes(16).toString("hex");
    db.prepare("UPDATE users SET salt=?,hash=? WHERE id=?").run(
      salt,
      scryptSync(data.password, salt, 64).toString("hex"),
      req.params.id,
    );
  }
  db.prepare("DELETE FROM sessions WHERE user_id=?").run(req.params.id);
  audit(req, "修改账号", req.params.id);
  res.json({ ok: true });
});
app.get("/api/export/orders", auth(["admin"]), (req, res) => {
  const filters = z
    .object({
      customer: z.string().max(80).optional(),
      q: z.string().max(200).optional(),
      status: z.enum(orderStatuses).optional(),
      base: z.enum(productionBases).optional(),
      dateFrom: z.string().refine(validOrderDate, "开始日期无效").optional(),
      dateTo: z.string().refine(validOrderDate, "结束日期无效").optional(),
    })
    .parse(req.query);
  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo)
    return res.status(400).json({ error: "开始日期不能晚于结束日期" });
  const rows = filterOrders(
    db.prepare(activeOrdersSql).all().map(rowOrder),
    filters,
  );
  const safe = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@\-]/, "'")
      .replaceAll('"', '""') +
    '"';
  const csv =
    "\ufeff" +
    [
      ["订单编号", "客户", "手机", "产品", "基地", "状态", "预计交付"],
      ...rows.map((o) => [
        o.code,
        o.owner,
        o.phone,
        o.product,
        o.base,
        o.status,
        o.delivery,
      ]),
    ]
      .map((r) => r.map(safe).join(","))
      .join("\r\n");
  audit(req, "导出订单", JSON.stringify({ ...filters, count: rows.length }));
  res.setHeader("Content-Disposition", 'attachment; filename="orders.csv"');
  res.type("text/csv; charset=utf-8").send(csv);
});
app.get("/api/audit", auth(["admin"]), (req, res) =>
  res.json(
    db
      .prepare(
        "SELECT a.*,u.name FROM audit a LEFT JOIN users u ON a.user_id=u.id ORDER BY a.id DESC LIMIT 100",
      )
      .all(),
  ),
);
app.use("/api", createServiceRouter({ auth, audit, limited, transcode }));
app.use("/assets", express.static(resolve("public/assets")));
app.use("/api", (req, res) => res.status(404).json({ error: "接口不存在" }));
if (dev) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(resolve("releases/dist")));
  app.get("/{*path}", (req, res) =>
    res.sendFile(resolve("releases/dist/index.html")),
  );
}
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.type("application/json");
  if ([401, 403, 404].includes(err.status))
    return res.status(err.status).json({ error: err.message });
  if (err.status === 503) return res.status(503).json({ error: err.message });
  if (err instanceof z.ZodError)
    return res
      .status(400)
      .json({ error: err.issues[0]?.message || "请检查填写内容" });
  if (
    err.code === "SQLITE_CONSTRAINT_UNIQUE" ||
    String(err.message).includes("UNIQUE constraint")
  )
    return res.status(409).json({ error: "编号或账号已存在，请更换" });
  if (err instanceof multer.MulterError)
    return res.status(400).json({
      error:
        err.code === "LIMIT_FILE_SIZE"
          ? "文件过大：工序资料上限100MB，报修附件上限30MB"
          : "文件上传失败，请检查数量与格式",
    });
  console.error(err.message);
  res.status(400).json({
    error:
      process.env.NODE_ENV === "production"
        ? "操作失败，请检查输入或稍后重试"
        : err.message || "操作失败",
  });
});
const server = app.listen(port, host, () =>
  console.log(
    `FIYADAR API ready at http://${host}:${port}`,
  ),
);
process.on("SIGTERM", () =>
  server.close(() => {
    db.close();
    process.exit(0);
  }),
);
