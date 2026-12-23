import { db, uid, now, createOrder } from "./db.mjs";
import { randomBytes } from "node:crypto";
import QRCode from "qrcode";

// Canonical ownership is orders.client_id. Legacy client_orders only stores old
// visitor bookmarks and must never decide who owns an order.
db.exec("BEGIN IMMEDIATE");
try {
  db.exec(
    `CREATE TABLE IF NOT EXISTS clients(id TEXT PRIMARY KEY,access_key TEXT UNIQUE NOT NULL,name TEXT NOT NULL,phone TEXT NOT NULL DEFAULT '',address TEXT NOT NULL DEFAULT '',created TEXT NOT NULL);`,
  );
  const clientColumns = new Set(
    db
      .prepare("PRAGMA table_info(clients)")
      .all()
      .map((c) => c.name),
  );
  for (const [name, type] of [
    ["code", "TEXT NOT NULL DEFAULT ''"],
    ["group_name", "TEXT NOT NULL DEFAULT ''"],
    ["remarks", "TEXT NOT NULL DEFAULT ''"],
    ["portal_key", "TEXT NOT NULL DEFAULT ''"],
    ["portal_active", "INTEGER NOT NULL DEFAULT 1"],
    ["managed", "INTEGER NOT NULL DEFAULT 0"],
    ["deleted_at", "TEXT"],
  ])
    if (!clientColumns.has(name))
      db.exec(`ALTER TABLE clients ADD COLUMN ${name} ${type}`);
  const orderColumns = new Set(
    db
      .prepare("PRAGMA table_info(orders)")
      .all()
      .map((c) => c.name),
  );
  if (!orderColumns.has("client_id"))
    db.exec(
      "ALTER TABLE orders ADD COLUMN client_id TEXT REFERENCES clients(id)",
    );
  for (const c of db
    .prepare(
      "SELECT id,code,portal_key FROM clients WHERE code='' OR portal_key=''",
    )
    .all())
    db.prepare("UPDATE clients SET code=?,portal_key=? WHERE id=?").run(
      c.code || "FYK" + randomBytes(6).toString("hex").toUpperCase(),
      c.portal_key || randomBytes(24).toString("hex"),
      c.id,
    );
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_client_code ON clients(code);CREATE UNIQUE INDEX IF NOT EXISTS idx_client_portal ON clients(portal_key);CREATE INDEX IF NOT EXISTS idx_orders_client ON orders(client_id)",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS order_scenes(scene_key TEXT PRIMARY KEY,order_id TEXT UNIQUE NOT NULL REFERENCES orders(id),order_token TEXT NOT NULL)",
  );
  for (const o of db
    .prepare("SELECT * FROM orders WHERE client_id IS NULL")
    .all()) {
    const d = JSON.parse(o.data);
    const c = resolveOrderClient(d);
    db.prepare("UPDATE orders SET client_id=? WHERE id=?").run(c.id, o.id);
  }
  db.exec("COMMIT");
} catch (e) {
  db.exec("ROLLBACK");
  throw e;
}
export function createManagedClient(data) {
  const id = uid("client_");
  db.prepare(
    "INSERT INTO clients(id,access_key,name,phone,address,created,code,group_name,remarks,portal_key,managed) VALUES(?,?,?,?,?,?,?,?,?,?,1)",
  ).run(
    id,
    randomBytes(32).toString("hex"),
    data.name,
    data.phone || "",
    data.address || "",
    now(),
    "FYK" + randomBytes(6).toString("hex").toUpperCase(),
    data.groupName || "",
    data.remarks || "",
    randomBytes(24).toString("hex"),
  );
  return db.prepare("SELECT * FROM clients WHERE id=?").get(id);
}
export function resolveOrderClient(data, existingId) {
  const requested = data.clientId || existingId;
  if (requested) {
    const c = db
      .prepare(
        "SELECT * FROM clients WHERE id=? AND managed=1 AND deleted_at IS NULL",
      )
      .get(requested);
    if (!c) throw new Error("请选择有效的工厂客户档案");
    return c;
  }
  const existing = data.phone
    ? db
        .prepare(
          "SELECT * FROM clients WHERE phone=? AND managed=1 AND deleted_at IS NULL ORDER BY created LIMIT 1",
        )
        .get(data.phone)
    : null;
  return (
    existing ||
    createManagedClient({
      name: data.owner || "待完善客户",
      phone: data.phone || "",
      address: data.address || "",
    })
  );
}
export const publicClient = (c) => ({
  id: c.id,
  code: c.code,
  name: c.name,
  phone: c.phone,
  address: c.address,
  groupName: c.group_name,
  managed: !!c.managed,
  portalActive: !!c.portal_active,
  created: c.created,
});
export function listClientOrders(id) {
  return db
    .prepare("SELECT * FROM orders WHERE client_id=? ORDER BY created DESC")
    .all(id)
    .map((r) => {
      const d = JSON.parse(r.data);
      return {
        id: r.id,
        code: r.code,
        token: r.token,
        product: d.product,
        status: d.status,
        base: d.base,
        created: r.created,
        delivery: d.delivery || "",
        demo: !!d.demo,
      };
    });
}
export function clientForOrder(id) {
  return db
    .prepare(
      "SELECT c.* FROM clients c JOIN orders o ON o.client_id=c.id WHERE o.id=?",
    )
    .get(id);
}
export async function customerQr(c, origin) {
  if (c.deleted_at) {
    const error = new Error("客户已删除，无法生成专属码");
    error.status = 404;
    throw error;
  }
  const url = origin.replace(/\/$/, "") + "/app/customer/" + c.portal_key;
  return {
    customerId: c.id,
    code: c.code,
    customerName: c.name,
    groupName: c.group_name,
    portalActive: !!c.portal_active,
    type: "web",
    url,
    qr: await QRCode.toDataURL(url, {
      width: 640,
      margin: 2,
      color: { dark: "#333b30", light: "#ffffff" },
    }),
    note: "客户固定入口：同一客户的所有订单共用此码，新增订单与更新资料无需换码。",
  };
}

// Local demonstration only: show two independent orders under one customer.
// Existing real orders are never changed; isolated test fixtures stay stable.
if (
  !["production", "test"].includes(process.env.NODE_ENV) &&
  !db.prepare("SELECT id FROM settings WHERE id='portal_demo_v3'").get()
) {
  db.exec("BEGIN");
  try {
    const sample = db
      .prepare(
        "SELECT o.* FROM orders o JOIN clients c ON c.id=o.client_id WHERE c.deleted_at IS NULL ORDER BY o.created",
      )
      .all()
      .find((o) => JSON.parse(o.data).demo);
    if (sample) {
      const d = JSON.parse(sample.data);
      const c = clientForOrder(sample.id);
      if (c && listClientOrders(c.id).length === 1) {
        const id = createOrder({
          ...d,
          code: sample.code + "-B",
          clientId: c.id,
          product: "阳台补单（示例）",
          status: "待生产",
          delivery: "",
          shippedAt: "",
          warrantyStart: "",
          quality: "样板补单，工序资料待上传",
          demo: true,
        });
        db.prepare("UPDATE orders SET client_id=? WHERE id=?").run(c.id, id);
        if (!c.group_name)
          db.prepare("UPDATE clients SET group_name=? WHERE id=?").run(
            c.name + "门窗服务群（示例）",
            c.id,
          );
      }
    }
    db.prepare("INSERT INTO settings VALUES(?,?)").run("portal_demo_v3", "{}");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export const activeOrdersSql =
  "SELECT o.* FROM orders o JOIN clients c ON c.id=o.client_id WHERE c.deleted_at IS NULL ORDER BY o.created DESC";
