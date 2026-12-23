import { createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import { db, now } from "./db.mjs";

db.exec(`
  CREATE TABLE IF NOT EXISTS wecom_product_codes(
    order_id TEXT PRIMARY KEY REFERENCES orders(id),
    state TEXT NOT NULL UNIQUE,
    config_id TEXT NOT NULL,
    qr_url TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    updated TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS wecom_events(
    event_id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    order_id TEXT,
    external_user_id TEXT,
    result TEXT NOT NULL,
    created TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_wecom_events_created ON wecom_events(created);
`);

const config = () => ({
  corpId: process.env.WECOM_CORP_ID || "",
  secret: process.env.WECOM_CONTACT_SECRET || "",
  contactUserId: process.env.WECOM_CONTACT_USER_ID || "",
  token: process.env.WECOM_CALLBACK_TOKEN || "",
  encodingKey: process.env.WECOM_ENCODING_AES_KEY || "",
  appOrigin: process.env.PUBLIC_ORIGIN || "",
});
export function wecomStatus() {
  const c = config();
  const missing = [
    ["WECOM_CORP_ID", c.corpId],
    ["WECOM_CONTACT_SECRET", c.secret],
    ["WECOM_CONTACT_USER_ID", c.contactUserId],
    ["WECOM_CALLBACK_TOKEN", c.token],
    ["WECOM_ENCODING_AES_KEY", c.encodingKey],
    ["PUBLIC_ORIGIN", c.appOrigin],
  ].filter(([, v]) => !v).map(([k]) => k);
  return { configured: !missing.length, missing };
}
let tokenCache;
async function accessToken() {
  const c = config();
  if (tokenCache?.until > Date.now()) return tokenCache.value;
  const u = new URL("https://qyapi.weixin.qq.com/cgi-bin/gettoken");
  u.searchParams.set("corpid", c.corpId);
  u.searchParams.set("corpsecret", c.secret);
  const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
  const data = await r.json();
  if (!r.ok || data.errcode || !data.access_token)
    throw new Error(`企业微信凭证获取失败 (${data.errcode || r.status})`);
  tokenCache = { value: data.access_token, until: Date.now() + Math.max(60, data.expires_in - 300) * 1000 };
  return tokenCache.value;
}
async function apiPost(path, payload) {
  const u = new URL(`https://qyapi.weixin.qq.com/cgi-bin/${path}`);
  u.searchParams.set("access_token", await accessToken());
  const r = await fetch(u, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  const data = await r.json();
  if (!r.ok || data.errcode)
    throw new Error(`企业微信接口失败 (${data.errcode || r.status}) ${data.errmsg || ""}`.trim());
  return data;
}
function requireConfig() {
  const status = wecomStatus();
  if (!status.configured)
    throw new Error(`企业微信尚未配置：${status.missing.join("、")}`);
}
export async function makeProductContactQr(order) {
  requireConfig();
  const client = db.prepare("SELECT portal_active FROM clients WHERE id=? AND deleted_at IS NULL").get(order.clientId);
  if (!client?.portal_active) throw new Error("客户入口已停用，不能生成新的企业微信产品码");
  const previous = db.prepare("SELECT * FROM wecom_product_codes WHERE order_id=?").get(order.id);
  let code = previous?.active ? previous : null;
  if (!code) {
    const state = "fyd" + randomBytes(12).toString("hex");
    const created = await apiPost("externalcontact/add_contact_way", {
      type: 1,
      scene: 2,
      user: [config().contactUserId],
      remark: `FYD ${order.code}`.slice(0, 30),
      skip_verify: true,
      state,
    });
    if (!created.config_id || !created.qr_code) throw new Error("企业微信未返回有效的产品联系二维码");
    if (previous)
      db.prepare("UPDATE wecom_product_codes SET state=?,config_id=?,qr_url=?,active=1,updated=? WHERE order_id=?")
        .run(state, created.config_id, created.qr_code, now(), order.id);
    else
      db.prepare("INSERT INTO wecom_product_codes(order_id,state,config_id,qr_url,updated) VALUES(?,?,?,?,?)")
        .run(order.id, state, created.config_id, created.qr_code, now());
    code = db.prepare("SELECT * FROM wecom_product_codes WHERE order_id=?").get(order.id);
  }
  return {
    orderId: order.id,
    orderCode: order.code,
    state: code.state,
    qr: await QRCode.toDataURL(code.qr_url, { width: 640, margin: 2 }),
    note: "产品专属企业微信联系码。客户添加菲亚达企业微信后，将收到此产品对应的小程序溯源入口。",
  };
}
export function disableProductContactQr(orderId) {
  const code = db.prepare("SELECT config_id FROM wecom_product_codes WHERE order_id=? AND active=1").get(orderId);
  if (!code) return false;
  db.prepare("UPDATE wecom_product_codes SET active=0,updated=? WHERE order_id=?").run(now(), orderId);
  apiPost("externalcontact/del_contact_way", { config_id: code.config_id }).catch(() => {});
  return true;
}

function getTag(xml, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = xml.match(new RegExp(`<${escaped}>([\\s\\S]*?)</${escaped}>`));
  return match ? match[1].replaceAll("<![CDATA[", "").replaceAll("]]>", "").trim() : "";
}
function signatureValid(signature, timestamp, nonce, encrypted) {
  const token = config().token;
  if (!token || !signature || !timestamp || !nonce || !encrypted) return false;
  const expected = createHash("sha1").update([token, timestamp, nonce, encrypted].sort().join("")).digest("hex");
  const a = Buffer.from(signature), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
function decrypt(encrypted) {
  const c = config();
  const key = Buffer.from(c.encodingKey + "=", "base64");
  if (key.length !== 32) throw new Error("企业微信 EncodingAESKey 无效");
  const decipher = createDecipheriv("aes-256-cbc", key, key.subarray(0, 16));
  decipher.setAutoPadding(false);
  const padded = Buffer.concat([decipher.update(Buffer.from(encrypted, "base64")), decipher.final()]);
  const pad = padded[padded.length - 1];
  if (pad < 1 || pad > 32) throw new Error("企业微信回调解密失败");
  const clear = padded.subarray(0, padded.length - pad);
  const length = clear.readUInt32BE(16);
  if (length < 1 || length > clear.length - 20) throw new Error("企业微信回调消息长度无效");
  const message = clear.subarray(20, 20 + length).toString("utf8");
  const corpId = clear.subarray(20 + length).toString("utf8");
  if (corpId !== c.corpId) throw new Error("企业微信回调主体不匹配");
  return message;
}
export function verifyCallback(query) {
  const encrypted = query.echostr || "";
  if (!signatureValid(query.msg_signature, query.timestamp, query.nonce, encrypted)) throw new Error("企业微信回调签名校验失败");
  return decrypt(encrypted);
}
export async function handleCallback(query, body) {
  const encrypted = getTag(body, "Encrypt");
  if (!signatureValid(query.msg_signature, query.timestamp, query.nonce, encrypted)) throw new Error("企业微信回调签名校验失败");
  const message = decrypt(encrypted);
  const event = getTag(message, "Event");
  const change = getTag(message, "ChangeType");
  if (event !== "change_external_contact" || change !== "add_external_contact") return "success";
  const externalUserId = getTag(message, "ExternalUserID");
  const state = getTag(message, "State");
  const welcomeCode = getTag(message, "WelcomeCode");
  const code = state ? db.prepare("SELECT * FROM wecom_product_codes WHERE state=? AND active=1").get(state) : null;
  const order = code && db.prepare("SELECT o.* FROM orders o JOIN clients c ON c.id=o.client_id WHERE o.id=? AND c.deleted_at IS NULL AND c.portal_active=1").get(code.order_id);
  const eventId = getTag(message, "Id") || `${externalUserId}:${state}:${welcomeCode}`;
  const prior = db.prepare("SELECT result FROM wecom_events WHERE event_id=?").get(eventId);
  if (prior?.result === "welcome_sent") return "success";
  if (!order || !welcomeCode) {
    db.prepare("INSERT OR IGNORE INTO wecom_events VALUES(?,?,?,?,?,?)").run(eventId, "add_external_contact", order?.id || null, externalUserId || null, order ? "missing_welcome_code" : "unknown_or_disabled_state", now());
    return "success";
  }
  try {
    const origin = config().appOrigin.replace(/\/$/, "");
    const welcome = {
      welcome_code: welcomeCode,
      text: { content: "菲亚达门窗欢迎您！" },
      attachments: [{
        msgtype: "link",
        link: {
          title: "查看产品生产档案",
          picurl: `${origin}/assets/wecom-welcome.jpg`,
          desc: "查看订单进度与工序视频",
          url: `${origin}/app/wecom/${encodeURIComponent(state)}`,
        },
      }],
    };
    await apiPost("externalcontact/send_welcome_msg", welcome);
    db.prepare("INSERT OR IGNORE INTO wecom_events VALUES(?,?,?,?,?,?)").run(eventId, "add_external_contact", order.id, externalUserId || null, "welcome_sent", now());
  } catch (error) {
    db.prepare("INSERT OR REPLACE INTO wecom_events VALUES(?,?,?,?,?,?)").run(eventId, "add_external_contact", order.id, externalUserId || null, `welcome_failed:${String(error.message).slice(0, 180)}`, now());
    return "fail";
  }
  return "success";
}
export function resolveProductState(state) {
  if (typeof state !== "string" || !/^fyd[0-9a-f]{24}$/.test(state)) return null;
  const row = db.prepare("SELECT o.token,o.code,o.data FROM wecom_product_codes w JOIN orders o ON o.id=w.order_id JOIN clients c ON c.id=o.client_id WHERE w.state=? AND w.active=1 AND c.deleted_at IS NULL AND c.portal_active=1").get(state);
  if (!row) return null;
  return { token: row.token, orderCode: row.code };
}

