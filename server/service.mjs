import {
  createManagedClient,
  publicClient,
  listClientOrders,
  clientForOrder,
  customerQr,
} from "./customer-model.mjs";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { existsSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { db, uid, now, uploadDir } from "./db.mjs";

export function createServiceRouter({ auth, audit, limited, transcode }) {
  const router = Router();
  db.exec(`
 CREATE TABLE IF NOT EXISTS clients(id TEXT PRIMARY KEY,access_key TEXT UNIQUE NOT NULL,name TEXT NOT NULL,phone TEXT NOT NULL DEFAULT '',address TEXT NOT NULL DEFAULT '',created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS client_orders(client_id TEXT NOT NULL REFERENCES clients(id),order_id TEXT NOT NULL REFERENCES orders(id),PRIMARY KEY(client_id,order_id));
 CREATE TABLE IF NOT EXISTS conversations(id TEXT PRIMARY KEY,client_id TEXT UNIQUE NOT NULL REFERENCES clients(id),updated TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,conversation_id TEXT NOT NULL REFERENCES conversations(id),sender TEXT NOT NULL,staff_id TEXT,type TEXT NOT NULL,text TEXT NOT NULL DEFAULT '',path TEXT,mime TEXT,name TEXT,size INTEGER,created TEXT NOT NULL,seen INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id,created);
 `);
  const safeClient = publicClient;
  const findClient = (req) => {
    const k = req.get("X-Customer-Key");
    return k && /^[a-f0-9]{64}$/.test(k)
      ? db
          .prepare(
            "SELECT * FROM clients WHERE access_key=? AND deleted_at IS NULL AND (managed=0 OR portal_active=1)",
          )
          .get(k)
      : null;
  };
  const customer = (req, res, next) => {
    const c = findClient(req);
    if (!c)
      return res
        .status(401)
        .json({ error: "客户会话已失效，请刷新页面重新进入" });
    req.customerProfile = c;
    next();
  };
  const getConversation = (c) => {
    let v = db
      .prepare("SELECT * FROM conversations WHERE client_id=?")
      .get(c.id);
    if (!v) {
      v = { id: uid("conv_"), client_id: c.id, updated: now() };
      db.prepare("INSERT INTO conversations VALUES(?,?,?)").run(
        v.id,
        v.client_id,
        v.updated,
      );
    }
    return v;
  };
  const listOrders = (clientId) => {
    const c = db
      .prepare("SELECT managed FROM clients WHERE id=?")
      .get(clientId);
    if (c?.managed) return listClientOrders(clientId);
    return legacyOrders(clientId);
  };
  const legacyOrders = (clientId) =>
    db
      .prepare(
        "SELECT o.* FROM orders o JOIN client_orders c ON o.id=c.order_id WHERE c.client_id=? ORDER BY o.created DESC",
      )
      .all(clientId)
      .map((r) => {
        const d = JSON.parse(r.data);
        return {
          id: r.id,
          token: r.token,
          code: r.code,
          product: d.product,
          status: d.status,
          base: d.base,
        };
      });
  const messageRow = (m, key) => ({
    id: m.id,
    sender: m.sender,
    staffName: m.staff_id
      ? db.prepare("SELECT name FROM users WHERE id=?").get(m.staff_id)?.name
      : null,
    type: m.type,
    text: m.text,
    name: m.name,
    size: m.size,
    created: m.created,
    seen: !!m.seen,
    url: m.path
      ? `/api/chat-files/${m.id}${key ? "?key=" + encodeURIComponent(key) : ""}`
      : undefined,
  });
  const listMessages = (id, key) =>
    db
      .prepare(
        "SELECT * FROM messages WHERE conversation_id=? ORDER BY created,id",
      )
      .all(id)
      .map((m) => messageRow(m, key));
  const conversationRow = (v) => {
    const c = db.prepare("SELECT * FROM clients WHERE id=?").get(v.client_id);
    const latest = db
      .prepare(
        "SELECT * FROM messages WHERE conversation_id=? ORDER BY created DESC,id DESC LIMIT 1",
      )
      .get(v.id);
    return {
      id: v.id,
      updated: v.updated,
      client: safeClient(c),
      orders: listOrders(c.id),
      lastMessage: latest
        ? {
            text: latest.text,
            type: latest.type,
            sender: latest.sender,
            created: latest.created,
          }
        : null,
      unread: db
        .prepare(
          "SELECT COUNT(*) AS n FROM messages WHERE conversation_id=? AND sender='customer' AND seen=0",
        )
        .get(v.id).n,
    };
  };
  const saveMessage = (v, sender, staff, type, text, file) => {
    const m = {
      id: uid("msg_"),
      conversation_id: v.id,
      sender,
      staff_id: staff?.id || null,
      type,
      text: text || "",
      path: file ? resolve(file.path) : null,
      mime: file?.mimetype || null,
      name: file?.originalname || null,
      size: file?.size || 0,
      created: now(),
    };
    db.prepare(
      "INSERT INTO messages(id,conversation_id,sender,staff_id,type,text,path,mime,name,size,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    ).run(
      m.id,
      m.conversation_id,
      m.sender,
      m.staff_id,
      m.type,
      m.text,
      m.path,
      m.mime,
      m.name,
      m.size,
      m.created,
    );
    db.prepare("UPDATE conversations SET updated=? WHERE id=?").run(
      m.created,
      v.id,
    );
    return m;
  };
  router.post("/public/client/session", limited, (req, res) => {
    let c = findClient(req);
    if (!c) {
      const id = uid("client_"),
        key = randomBytes(32).toString("hex");
      db.prepare(
        "INSERT INTO clients(id,access_key,name,created,code,portal_key) VALUES(?,?,?,?,?,?)",
      ).run(
        id,
        key,
        "访客客户",
        now(),
        "VIS" + randomBytes(6).toString("hex"),
        randomBytes(24).toString("hex"),
      );
      c = db.prepare("SELECT * FROM clients WHERE id=?").get(id);
    }
    res.json({
      key: c.access_key,
      profile: safeClient(c),
      orders: listOrders(c.id),
    });
  });
  const profileSchema = z.object({
    name: z.string().trim().min(1, "请填写姓名或称呼").max(40),
    phone: z.string().regex(/^$|^1\d{10}$/, "请填写11位手机号或留空"),
    address: z.string().max(240),
  });
  router.get("/public/client/profile", customer, (req, res) =>
    res.json({
      profile: safeClient(req.customerProfile),
      orders: listOrders(req.customerProfile.id),
    }),
  );
  router.put("/public/client/profile", customer, (req, res) => {
    if (req.customerProfile.managed)
      return res
        .status(403)
        .json({ error: "客户资料由厂家维护，请联系客服修改" });
    const p = profileSchema.parse(req.body);
    db.prepare("UPDATE clients SET name=?,phone=?,address=? WHERE id=?").run(
      p.name,
      p.phone,
      p.address,
      req.customerProfile.id,
    );
    res.json({ ok: true });
  });
  router.post("/public/client/orders/:token", customer, (req, res) => {
    const o = db
      .prepare("SELECT * FROM orders WHERE token=?")
      .get(req.params.token);
    if (!o) return res.status(404).json({ error: "订单访问凭证无效" });
    if (req.customerProfile.managed && o.client_id !== req.customerProfile.id)
      return res.status(403).json({ error: "该订单不属于当前客户" });
    db.prepare("INSERT OR IGNORE INTO client_orders VALUES(?,?)").run(
      req.customerProfile.id,
      o.id,
    );
    res.json({ ok: true });
  });
  router.get("/public/chat", customer, (req, res) => {
    const v = getConversation(req.customerProfile);
    db.prepare(
      "UPDATE messages SET seen=1 WHERE conversation_id=? AND sender='staff'",
    ).run(v.id);
    res.json({
      conversationId: v.id,
      messages: listMessages(v.id, req.customerProfile.access_key),
      profile: safeClient(req.customerProfile),
      orders: listOrders(req.customerProfile.id),
    });
  });
  router.get("/public/chat/unread", customer, (req, res) => {
    const v = db
      .prepare("SELECT id FROM conversations WHERE client_id=?")
      .get(req.customerProfile.id);
    res.json({
      count: v
        ? db
            .prepare(
              "SELECT COUNT(*) AS n FROM messages WHERE conversation_id=? AND sender='staff' AND seen=0",
            )
            .get(v.id).n
        : 0,
    });
  });
  router.post("/public/chat/messages", limited, customer, (req, res) => {
    const { text } = z
      .object({ text: z.string().trim().min(1, "消息不能为空").max(4000) })
      .parse(req.body);
    const v = getConversation(req.customerProfile);
    const m = saveMessage(v, "customer", null, "text", text);
    res.status(201).json(messageRow(m, req.customerProfile.access_key));
  });
  const upload = multer({
    dest: uploadDir,
    limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  }).single("file");
  const receiveFile = (req, res, next) =>
    upload(req, res, async (err) => {
      if (err) return next(err);
      try {
        const f = req.file;
        if (!f) throw new Error("请选择图片或视频");
        if (
          !/^image\/(jpeg|png|webp)$|^video\/(mp4|quicktime)$/.test(f.mimetype)
        )
          throw new Error("支持 JPG、PNG、WebP 图片和 MP4、MOV 视频");
        if (f.mimetype.startsWith("video")) {
          await transcode(f.path);
          f.mimetype = "video/mp4";
        }
        if (req.customerProfile) {
          const latest = findClient(req);
          if (!latest) {
            const error = new Error("客户已删除或访问凭证已失效");
            error.status = 401;
            throw error;
          }
          req.customerProfile = latest;
        }
        const v = req.customerProfile
          ? getConversation(req.customerProfile)
          : db
              .prepare(
                "SELECT v.* FROM conversations v JOIN clients c ON c.id=v.client_id WHERE v.id=? AND c.deleted_at IS NULL",
              )
              .get(req.params.id);
        if (!v) throw new Error("会话不存在");
        const m = saveMessage(
          v,
          req.customerProfile ? "customer" : "staff",
          req.customerProfile ? null : req.user,
          f.mimetype.startsWith("video") ? "video" : "image",
          "",
          f,
        );
        res.status(201).json(messageRow(m, req.customerProfile?.access_key));
      } catch (e) {
        if (req.file && existsSync(req.file.path)) unlinkSync(req.file.path);
        next(e);
      }
    });
  router.post("/public/chat/files", limited, customer, receiveFile);
  router.get("/chat-files/:id", (req, res) => {
    const m = db
      .prepare(
        "SELECT m.*,c.access_key,c.managed,c.portal_active FROM messages m JOIN conversations v ON v.id=m.conversation_id JOIN clients c ON c.id=v.client_id WHERE m.id=?",
      )
      .get(req.params.id);
    if (!m?.path) return res.status(404).json({ error: "文件不存在" });
    const allowed = req.user && ["admin", "service"].includes(req.user.role);
    if (
      !allowed &&
      (req.query.key !== m.access_key || (m.managed && !m.portal_active))
    )
      return res.status(403).json({ error: "无权读取此会话附件" });
    res.type(m.mime).sendFile(m.path);
  });
  router.get("/chats", auth(["admin", "service"]), (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT v.* FROM conversations v JOIN clients c ON c.id=v.client_id WHERE c.deleted_at IS NULL ORDER BY v.updated DESC",
        )
        .all()
        .map(conversationRow),
    ),
  );
  router.get("/chats/:id", auth(["admin", "service"]), (req, res) => {
    const v = db
      .prepare(
        "SELECT v.* FROM conversations v JOIN clients c ON c.id=v.client_id WHERE v.id=? AND c.deleted_at IS NULL",
      )
      .get(req.params.id);
    if (!v) return res.status(404).json({ error: "会话不存在" });
    db.prepare(
      "UPDATE messages SET seen=1 WHERE conversation_id=? AND sender='customer'",
    ).run(v.id);
    res.json({ ...conversationRow(v), messages: listMessages(v.id) });
  });
  router.post("/chats/:id/messages", auth(["admin", "service"]), (req, res) => {
    const v = db
      .prepare(
        "SELECT v.* FROM conversations v JOIN clients c ON c.id=v.client_id WHERE v.id=? AND c.deleted_at IS NULL",
      )
      .get(req.params.id);
    if (!v) return res.status(404).json({ error: "会话不存在" });
    const { text } = z
      .object({ text: z.string().trim().min(1).max(4000) })
      .parse(req.body);
    const m = saveMessage(v, "staff", req.user, "text", text);
    audit(req, "回复客户消息", v.id);
    res.status(201).json(messageRow(m));
  });
  router.post("/chats/:id/files", auth(["admin", "service"]), receiveFile);
  router.post("/chats/:id/ticket", auth(["admin", "service"]), (req, res) => {
    const v = db
      .prepare(
        "SELECT v.* FROM conversations v JOIN clients c ON c.id=v.client_id WHERE v.id=? AND c.deleted_at IS NULL",
      )
      .get(req.params.id);
    if (!v) return res.status(404).json({ error: "会话不存在" });
    const p = z
      .object({
        orderId: z.string(),
        type: z.string().min(1).max(50),
        description: z.string().min(5).max(2000),
        assignee: z.string().max(80).default(""),
      })
      .parse(req.body);
    const attached = listOrders(v.client_id).some((o) => o.id === p.orderId);
    if (!attached)
      return res.status(400).json({ error: "请选择此客户已关联的订单" });
    const c = db.prepare("SELECT * FROM clients WHERE id=?").get(v.client_id);
    const id = uid("tkt_");
    db.prepare("INSERT INTO tickets VALUES(?,?,?,?)").run(
      id,
      p.orderId,
      JSON.stringify({
        type: p.type,
        description: p.description,
        contact: c.name,
        phone: c.phone,
        conversationId: v.id,
        visibility: "internal",
        status: "待受理",
        assignee: p.assignee,
        result: "",
        history: [
          { status: "待受理", note: "客服根据会话登记售后", at: now() },
        ],
      }),
      now(),
    );
    audit(req, "从会话登记售后", id);
    res.status(201).json({ id });
  });
  router.get(
    "/order-workspace/clients",
    auth(["admin", "operator", "service"]),
    (req, res) => {
      const rows = db
        .prepare(
          `SELECT c.id,c.name,c.phone,c.code,c.group_name,COUNT(o.id) AS order_count FROM clients c LEFT JOIN orders o ON o.client_id=c.id WHERE c.managed=1 AND c.deleted_at IS NULL GROUP BY c.id ORDER BY CASE WHEN COUNT(o.id)>0 THEN 0 ELSE 1 END,c.created DESC,c.id`,
        )
        .all();
      res.json(
        rows
          .filter((c) => req.user.role !== "operator" || c.order_count > 0)
          .map((c) => ({
            id: c.id,
            name: c.name,
            code: c.code,
            groupName: c.group_name,
            phoneTail: c.phone ? c.phone.slice(-4) : "",
            phone: req.user.role === "operator" ? "" : c.phone,
            orderCount: c.order_count,
          })),
      );
    },
  );
  router.get("/clients", auth(["admin", "service"]), (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT * FROM clients WHERE deleted_at IS NULL ORDER BY managed DESC,created DESC",
        )
        .all()
        .map((c) => ({
          ...safeClient(c),
          remarks: c.remarks,
          orders: listOrders(c.id),
          conversationId:
            db
              .prepare("SELECT id FROM conversations WHERE client_id=?")
              .get(c.id)?.id || null,
        })),
    ),
  );
  router.delete("/clients/:id", auth(["admin"]), (req, res) => {
    const { confirm } = z.object({ confirm: z.literal(true) }).parse(req.body);
    const c = db
      .prepare("SELECT * FROM clients WHERE id=? AND deleted_at IS NULL")
      .get(req.params.id);
    if (!c) return res.status(404).json({ error: "客户不存在或已删除" });
    const timestamp = now();
    const orderRows = db
      .prepare("SELECT id FROM orders WHERE client_id=?")
      .all(c.id);
    db.exec("BEGIN");
    try {
      db.prepare(
        "UPDATE clients SET deleted_at=?,portal_active=0,portal_key=?,access_key=? WHERE id=?",
      ).run(
        timestamp,
        randomBytes(24).toString("hex"),
        randomBytes(32).toString("hex"),
        c.id,
      );
      db.prepare(
        "DELETE FROM client_orders WHERE client_id=? OR order_id IN (SELECT id FROM orders WHERE client_id=?)",
      ).run(c.id, c.id);
      db.prepare(
        "DELETE FROM customer_orders WHERE order_id IN (SELECT id FROM orders WHERE client_id=?)",
      ).run(c.id);
      for (const o of orderRows)
        db.prepare("UPDATE orders SET token=? WHERE id=?").run(
          randomBytes(24).toString("hex"),
          o.id,
        );
      audit(
        req,
        "删除客户",
        JSON.stringify({
          id: c.id,
          name: c.name,
          retainedOrders: orderRows.length,
        }),
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.json({ ok: true, retainedOrders: orderRows.length });
  });
  router.put("/clients/:id", auth(["admin", "service"]), (req, res) => {
    const p = profileSchema
      .extend({
        groupName: z.string().max(120).optional(),
        remarks: z.string().max(1000).optional(),
      })
      .parse(req.body);
    const c = db
      .prepare("SELECT * FROM clients WHERE id=? AND deleted_at IS NULL")
      .get(req.params.id);
    if (!c) return res.status(404).json({ error: "客户不存在" });
    db.prepare(
      "UPDATE clients SET name=?,phone=?,address=?,group_name=?,remarks=? WHERE id=?",
    ).run(
      p.name,
      p.phone,
      p.address,
      p.groupName ?? c.group_name,
      p.remarks ?? c.remarks,
      c.id,
    );
    audit(req, "维护客户信息", c.id);
    res.json({ ok: true });
  });
  router.post("/public/visits", limited, (req, res) => {
    const { page } = z
      .object({ page: z.enum(["home", "trace", "service", "mine"]) })
      .parse(req.body);
    db.prepare("INSERT INTO events(kind,order_id,created) VALUES(?,?,?)").run(
      "page:" + page,
      null,
      now(),
    );
    res.json({ ok: true });
  });
  router.get(
    "/service-stats",
    auth(["admin", "service", "operator"]),
    (req, res) =>
      res.json({
        pageViews: db
          .prepare("SELECT COUNT(*) AS n FROM events WHERE kind LIKE 'page:%'")
          .get().n,
        customers: db
          .prepare("SELECT COUNT(*) AS n FROM clients WHERE deleted_at IS NULL")
          .get().n,
        conversations: db
          .prepare(
            "SELECT COUNT(*) AS n FROM conversations v JOIN clients c ON c.id=v.client_id WHERE c.deleted_at IS NULL",
          )
          .get().n,
        unreadMessages: db
          .prepare(
            "SELECT COUNT(*) AS n FROM messages m JOIN conversations v ON v.id=m.conversation_id JOIN clients c ON c.id=v.client_id WHERE m.sender='customer' AND m.seen=0 AND c.deleted_at IS NULL",
          )
          .get().n,
        tickets: db.prepare("SELECT COUNT(*) AS n FROM tickets").get().n,
        pages: ["home", "trace", "service", "mine"].map((page) => ({
          page,
          count: db
            .prepare("SELECT COUNT(*) AS n FROM events WHERE kind=?")
            .get("page:" + page).n,
        })),
      }),
  );
  router.get("/export/statistics", auth(["admin"]), (req, res) => {
    const rows = [
      ["指标", "数量"],
      ["溯源订单", db.prepare("SELECT COUNT(*) AS n FROM orders").get().n],
      [
        "档案访问",
        db.prepare("SELECT COUNT(*) AS n FROM events WHERE kind='scan'").get()
          .n,
      ],
      [
        "页面访问",
        db
          .prepare("SELECT COUNT(*) AS n FROM events WHERE kind LIKE 'page:%'")
          .get().n,
      ],
      ["售后工单", db.prepare("SELECT COUNT(*) AS n FROM tickets").get().n],
      [
        "客户会话",
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM conversations v JOIN clients c ON c.id=v.client_id WHERE c.deleted_at IS NULL",
          )
          .get().n,
      ],
    ];
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="statistics.csv"',
    );
    res
      .type("text/csv; charset=utf-8")
      .send("\ufeff" + rows.map((r) => r.join(",")).join("\r\n"));
  });

  const managedSchema = z.object({
    name: z.string().trim().min(1).max(40),
    phone: z
      .string()
      .regex(/^$|^1\d{10}$/)
      .default(""),
    address: z.string().max(240).default(""),
    groupName: z.string().max(120).default(""),
    remarks: z.string().max(1000).default(""),
  });
  router.post("/clients", auth(["admin"]), (req, res) => {
    const p = managedSchema.parse(req.body);
    const c = createManagedClient(p);
    audit(req, "新建客户档案", c.id);
    res
      .status(201)
      .json({ ...publicClient(c), remarks: c.remarks, orders: [] });
  });
  router.post("/client-qr-batch", auth(["admin"]), async (req, res, next) => {
    try {
      const { ids } = z
        .object({ ids: z.array(z.string().min(1).max(80)).min(1).max(100) })
        .parse(req.body);
      const people = Array.from(new Set(ids)).map((id) =>
        db
          .prepare(
            "SELECT * FROM clients WHERE id=? AND managed=1 AND deleted_at IS NULL",
          )
          .get(id),
      );
      if (people.some((c) => !c))
        return res
          .status(404)
          .json({ error: "部分客户已不存在，请刷新客户名单重新选择" });
      const origin =
        process.env.PUBLIC_ORIGIN || `${req.protocol}://${req.get("host")}`;
      const result = [];
      for (const c of people) result.push(await customerQr(c, origin));
      audit(req, "按客户生成打印码", JSON.stringify({ count: result.length }));
      res.json(result);
    } catch (e) {
      next(e);
    }
  });
  router.get(
    "/clients/:id/qr",
    auth(["admin", "service", "operator"]),
    async (req, res, next) => {
      try {
        const c = db
          .prepare(
            "SELECT * FROM clients WHERE id=? AND managed=1 AND deleted_at IS NULL",
          )
          .get(req.params.id);
        if (!c)
          return res
            .status(404)
            .json({ error: "请选择工厂客户档案，访客暂无固定客户码" });
        res.json(
          await customerQr(
            c,
            process.env.PUBLIC_ORIGIN || `${req.protocol}://${req.get("host")}`,
          ),
        );
      } catch (e) {
        next(e);
      }
    },
  );
  router.put("/clients/:id/portal", auth(["admin"]), (req, res) => {
    const { active } = z.object({ active: z.boolean() }).parse(req.body);
    const c = db
      .prepare(
        "SELECT * FROM clients WHERE id=? AND managed=1 AND deleted_at IS NULL",
      )
      .get(req.params.id);
    if (!c) return res.status(404).json({ error: "客户不存在" });
    db.prepare("UPDATE clients SET portal_active=? WHERE id=?").run(
      Number(active),
      c.id,
    );
    audit(req, active ? "启用客户入口" : "停用客户入口", c.id);
    res.json({ ok: true });
  });
  router.post("/clients/:id/portal-reset", auth(["admin"]), (req, res) => {
    const { confirm } = z.object({ confirm: z.literal(true) }).parse(req.body);
    const c = db
      .prepare(
        "SELECT * FROM clients WHERE id=? AND managed=1 AND deleted_at IS NULL",
      )
      .get(req.params.id);
    if (!c) return res.status(404).json({ error: "客户不存在" });
    db.exec("BEGIN");
    try {
      db.prepare("UPDATE clients SET portal_key=?,access_key=? WHERE id=?").run(
        randomBytes(24).toString("hex"),
        randomBytes(32).toString("hex"),
        c.id,
      );
      for (const o of db
        .prepare("SELECT id FROM orders WHERE client_id=?")
        .all(c.id))
        db.prepare("UPDATE orders SET token=? WHERE id=?").run(
          randomBytes(24).toString("hex"),
          o.id,
        );
      db.prepare(
        "DELETE FROM client_orders WHERE order_id IN (SELECT id FROM orders WHERE client_id=?)",
      ).run(c.id);
      db.prepare(
        "DELETE FROM customer_orders WHERE order_id IN (SELECT id FROM orders WHERE client_id=?)",
      ).run(c.id);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    audit(req, "重置客户专属入口", c.id);
    res.json({ ok: true });
  });
  const portalResponse = (c) => ({
    key: c.access_key,
    portalToken: c.portal_key,
    profile: publicClient(c),
    orders: listClientOrders(c.id),
  });
  router.get("/public/client/portal/:token", (req, res) => {
    const c = db
      .prepare(
        "SELECT * FROM clients WHERE portal_key=? AND managed=1 AND deleted_at IS NULL",
      )
      .get(req.params.token);
    if (!c)
      return res
        .status(404)
        .json({ error: "客户专属入口无效，请核对二维码或联系厂家" });
    if (!c.portal_active)
      return res.status(403).json({ error: "该客户入口已停用，请联系厂家" });
    res.json(portalResponse(c));
  });
  router.get("/public/client/resolve-order/:token", (req, res) => {
    const o = db
      .prepare("SELECT * FROM orders WHERE token=?")
      .get(req.params.token);
    const c = o ? clientForOrder(o.id) : null;
    if (!c)
      return res.status(404).json({ error: "未找到客户档案，请核对二维码" });
    if (!c.portal_active)
      return res.status(403).json({ error: "该客户入口已停用，请联系厂家" });
    res.json(portalResponse(c));
  });
  router.get("/public/client/demo", (req, res) => {
    if (process.env.NODE_ENV === "production")
      return res.status(404).json({ error: "未开放样板客户" });
    const c = db
      .prepare(
        "SELECT DISTINCT c.* FROM clients c JOIN orders o ON o.client_id=c.id WHERE c.managed=1 AND c.portal_active=1 AND c.deleted_at IS NULL ORDER BY c.created",
      )
      .all()
      .find((c) => listClientOrders(c.id).some((o) => o.demo));
    res.json({ portalToken: c?.portal_key || null });
  });
  return router;
}
