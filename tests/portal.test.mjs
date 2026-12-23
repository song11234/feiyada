import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve, join, dirname, basename } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
const root = resolve("storage/data"),
  fixture = mkdtempSync(join(root, "portal-test-")),
  origin = "http://127.0.0.1:5193";
let server,
  log = "";
async function call(path, { method = "GET", staff, key, body } = {}) {
  const r = await fetch(origin + "/api" + path, {
    method,
    headers: {
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(staff ? { Authorization: "Bearer " + staff } : {}),
      ...(key ? { "X-Customer-Key": key } : {}),
    },
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
  return {
    status: r.status,
    data: r.headers.get("content-type")?.includes("json")
      ? await r.json()
      : await r.arrayBuffer(),
  };
}
function start() {
  server = spawn(process.execPath, ["server/index.mjs"], {
    cwd: resolve("."),
    env: {
      ...process.env,
      PORT: "5193",
      DATA_DIR: fixture,
      UPLOAD_DIR: join(fixture, "uploads"),
      NODE_ENV: "test",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  server.stdout.on("data", (x) => (log += x));
  server.stderr.on("data", (x) => (log += x));
}
async function ready() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await call("/health")).status === 200) return;
    } catch {}
    if (server.exitCode !== null) throw new Error(log);
    await delay(100);
  }
  throw new Error(log);
}
async function stop() {
  if (server.exitCode === null) {
    const done = new Promise((r) => server.once("close", r));
    server.kill();
    await done;
  }
}
test("一客一码、多订单、免登录与入口权限", async (t) => {
  start();
  t.after(async () => {
    await stop();
    if (
      dirname(fixture) === root &&
      basename(fixture).startsWith("portal-test-")
    )
      rmSync(fixture, { recursive: true, force: true });
  });
  await ready();
  let admin,
    service,
    operator,
    client,
    other,
    qr,
    key,
    order1,
    order2,
    oldToken,
    visitorKey,
    chatFile;
  for (const username of ["admin", "service", "workshop"]) {
    const r = await call("/auth/login", {
      method: "POST",
      body: { username, password: "FydDemo!2026" },
    });
    if (username === "admin") admin = r.data.token;
    else if (username === "service") service = r.data.token;
    else operator = r.data.token;
  }
  const payload = (clientId, product) => ({
    clientId,
    owner: "张客户",
    phone: "13900000111",
    address: "真实安装地址",
    layout: "三室两厅",
    product,
    base: "佛山基地",
    status: "生产中",
    warrantyYears: 10,
  });
  await t.test("既有订单自动迁移至客户，不丢失八道工序与资料", async () => {
    const orders = (await call("/orders", { staff: admin })).data;
    assert.equal(orders.length, 3);
    const clients = (await call("/clients", { staff: admin })).data;
    for (const o of orders) {
      assert.ok(o.clientId);
      const c = clients.find((c) => c.id === o.clientId);
      assert.ok(c?.managed);
      assert.ok(c.orders.find((r) => r.id === o.id));
      assert.equal(
        (await call("/orders/" + o.id, { staff: admin })).data.stages.length,
        8,
      );
    }
  });
  await t.test(
    "管理员建立带微信群备注的客户，客户码在无订单时即可生成",
    async () => {
      const r = await call("/clients", {
        method: "POST",
        staff: admin,
        body: {
          name: "张客户",
          phone: "13900000111",
          address: "张客户联系地址",
          groupName: "张客户装修服务群",
          remarks: "仅供后台工作人员查看",
        },
      });
      assert.equal(r.status, 201);
      client = r.data;
      assert.ok(client.managed);
      qr = (await call("/clients/" + client.id + "/qr", { staff: admin })).data;
      assert.ok(qr.url.includes("/app/customer/"));
      assert.ok(qr.qr.startsWith("data:image/png;base64,"));
      const token = qr.url.split("/").pop();
      const entered = await call("/public/client/portal/" + token);
      assert.equal(entered.status, 200);
      assert.equal(entered.data.orders.length, 0);
      assert.equal(entered.data.profile.groupName, "张客户装修服务群");
      assert.equal(entered.data.profile.remarks, undefined);
      key = entered.data.key;
    },
  );
  await t.test("同一客户新增两笔订单，共用原客户码，其他客户隔离", async () => {
    const p1 = await call("/orders", {
      method: "POST",
      staff: admin,
      body: payload(client.id, "一楼门窗"),
    });
    assert.equal(p1.status, 201, JSON.stringify(p1.data));
    order1 = p1.data;
    const p2 = await call("/orders", {
      method: "POST",
      staff: admin,
      body: { ...payload(client.id, "二楼门窗"), status: "已交付" },
    });
    order2 = p2.data;
    assert.equal(p2.status, 201);
    const unchanged = (
      await call("/clients/" + client.id + "/qr", { staff: admin })
    ).data;
    assert.equal(unchanged.url, qr.url);
    assert.equal(unchanged.qr, qr.qr);
    const portal = (
      await call("/public/client/portal/" + qr.url.split("/").pop())
    ).data;
    assert.deepEqual(
      new Set(portal.orders.map((o) => o.id)),
      new Set([order1.id, order2.id]),
    );
    const q1 = (await call("/orders/" + order1.id + "/qr", { staff: admin }))
      .data;
    const q2 = (await call("/orders/" + order2.id + "/qr", { staff: admin }))
      .data;
    assert.equal(q1.url, qr.url);
    assert.equal(q2.url, qr.url);
    const batch = (
      await call("/qr-batch", {
        method: "POST",
        staff: admin,
        body: { ids: [order1.id, order2.id] },
      })
    ).data;
    assert.equal(batch.length, 1);
    other = (
      await call("/clients", {
        method: "POST",
        staff: admin,
        body: { name: "另一个客户", phone: "13700000111" },
      })
    ).data;
    const otherQr = (
      await call("/clients/" + other.id + "/qr", { staff: admin })
    ).data;
    const otherPortal = (
      await call("/public/client/portal/" + otherQr.url.split("/").pop())
    ).data;
    assert.equal(otherPortal.orders.length, 0);
    assert.notEqual(otherPortal.key, key);
    assert.equal(
      (
        await call("/public/client/orders/" + order1.token, {
          method: "POST",
          key: otherPortal.key,
          body: {},
        })
      ).status,
      403,
    );
  });
  await t.test(
    "无需登录，跨设备打开客户码即获得同一订单及客服会话",
    async () => {
      const one = (
        await call("/public/client/portal/" + qr.url.split("/").pop())
      ).data;
      const two = (
        await call("/public/client/portal/" + qr.url.split("/").pop())
      ).data;
      assert.equal(one.key, two.key);
      assert.deepEqual(one.orders, two.orders);
      assert.equal(
        (
          await call("/public/chat/messages", {
            method: "POST",
            key: one.key,
            body: { text: "从客户群扫码进入，咨询多笔订单" },
          })
        ).status,
        201,
      );
      const chat = (await call("/public/chat", { key: two.key })).data;
      assert.equal(chat.messages[0].text, "从客户群扫码进入，咨询多笔订单");
      assert.equal(chat.orders.length, 2);
      const clients = (await call("/clients", { staff: service })).data;
      assert.equal(clients.find((c) => c.id === client.id).orders.length, 2);
    },
  );
  await t.test("客户资料由厂家维护，扫码者不能修改后台客户记录", async () => {
    assert.equal(
      (
        await call("/public/client/profile", {
          method: "PUT",
          key,
          body: { name: "擅自修改", phone: "13800000000", address: "错误地址" },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call("/clients/" + client.id, {
          method: "PUT",
          staff: service,
          body: {
            name: "张客户更新",
            phone: "13900000111",
            address: "厂家更新地址",
            groupName: "张客户新群名",
            remarks: "新的后台备注",
          },
        })
      ).status,
      200,
    );
    const p = (await call("/public/client/profile", { key })).data;
    assert.equal(p.profile.name, "张客户更新");
    assert.equal(p.profile.groupName, "张客户新群名");
    assert.equal(p.orders.length, 2);
    assert.equal(p.profile.remarks, undefined);
    assert.equal(
      (await call("/clients/" + client.id + "/qr", { staff: admin })).data.url,
      qr.url,
    );
  });
  await t.test("工序更新与归档不会改变客户码和订单归属", async () => {
    const detail = (await call("/orders/" + order1.id, { staff: admin })).data;
    const s = detail.stages[0];
    await call("/stages/" + s.id, {
      method: "PUT",
      staff: operator,
      body: {
        name: s.name,
        status: "completed",
        note: "客户工单下料完成",
        completedAt: "2026-12-01",
      },
    });
    assert.equal(
      (await call("/public/trace/" + order1.token)).data.stages[0].note,
      "客户工单下料完成",
    );
    const updated = await call("/orders/" + order2.id, {
      method: "PUT",
      staff: admin,
      body: { ...payload(client.id, "二楼门窗"), status: "已归档" },
    });
    assert.equal(updated.data.clientId, client.id);
    assert.equal(
      (await call("/clients/" + client.id + "/qr", { staff: admin })).data.url,
      qr.url,
    );
    assert.equal(
      (await call("/public/client/profile", { key })).data.orders.find(
        (o) => o.id === order2.id,
      ).status,
      "已归档",
    );
  });
  await t.test("旧单笔订单链接可解析到所属客户，不改变订单归属", async () => {
    const legacy = (await call("/public/client/resolve-order/" + order1.token))
      .data;
    assert.equal(legacy.profile.id, client.id);
    assert.equal(legacy.orders.length, 2);
    assert.equal(legacy.portalToken, qr.url.split("/").pop());
    assert.equal((await call("/public/scene/" + order1.id)).status, 404);
    const sceneDb = new DatabaseSync(join(fixture, "platform.sqlite"));
    sceneDb
      .prepare(
        "INSERT INTO order_scenes VALUES(?,?,?) ON CONFLICT(order_id) DO UPDATE SET scene_key=excluded.scene_key,order_token=excluded.order_token",
      )
      .run("a".repeat(32), order1.id, order1.token);
    sceneDb.close();
    assert.equal(
      (await call("/public/scene/" + "a".repeat(32))).data.token,
      order1.token,
    );
    visitorKey = (
      await call("/public/client/session", { method: "POST", body: {} })
    ).data.key;
    await call("/public/client/orders/" + order1.token, {
      method: "POST",
      key: visitorKey,
      body: {},
    });
    assert.equal(
      (await call("/orders/" + order1.id, { staff: admin })).data.order
        .clientId,
      client.id,
    );
  });
  await t.test(
    "停用客户码后不能使用旧凭证浏览、聊天或直接访问旧订单",
    async () => {
      assert.equal(
        (
          await call("/clients/" + client.id + "/portal", {
            method: "PUT",
            staff: service,
            body: { active: false },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await call("/clients/" + client.id + "/portal", {
            method: "PUT",
            staff: admin,
            body: { active: false },
          })
        ).status,
        200,
      );
      assert.equal(
        (await call("/public/client/portal/" + qr.url.split("/").pop())).status,
        403,
      );
      assert.equal((await call("/public/client/profile", { key })).status, 401);
      assert.equal(
        (
          await call("/public/chat/messages", {
            method: "POST",
            key,
            body: { text: "不应发送成功" },
          })
        ).status,
        401,
      );
      assert.equal((await call("/public/trace/" + order1.token)).status, 403);
      assert.equal((await call("/public/scene/" + "a".repeat(32))).status, 404);
      assert.equal(
        (await call("/public/trace/" + order1.token + "/tickets")).status,
        403,
      );
      const deniedAttachment = new FormData();
      assert.equal(
        (
          await call(
            "/public/trace/" + order1.token + "/tickets/any-ticket/files",
            { method: "POST", body: deniedAttachment },
          )
        ).status,
        403,
      );

      await call("/clients/" + client.id + "/portal", {
        method: "PUT",
        staff: admin,
        body: { active: true },
      });
      assert.equal(
        (await call("/clients/" + client.id + "/qr", { staff: admin })).data
          .url,
        qr.url,
      );
      assert.equal((await call("/public/client/profile", { key })).status, 200);
    },
  );
  await t.test(
    "重置客户码使旧码、旧会话凭证和旧订单链接失效，保留资料",
    async () => {
      assert.equal(
        (
          await call("/clients/" + client.id + "/portal-reset", {
            method: "POST",
            staff: service,
            body: { confirm: true },
          })
        ).status,
        403,
      );
      oldToken = order1.token;
      const messages = (await call("/public/chat", { key })).data.messages
        .length;
      assert.equal(
        (
          await call("/clients/" + client.id + "/portal-reset", {
            method: "POST",
            staff: admin,
            body: { confirm: true },
          })
        ).status,
        200,
      );
      assert.equal(
        (await call("/public/client/portal/" + qr.url.split("/").pop())).status,
        404,
      );
      assert.equal((await call("/public/client/profile", { key })).status, 401);
      assert.equal((await call("/public/trace/" + oldToken)).status, 404);
      assert.equal((await call("/public/scene/" + order1.id)).status, 404);
      assert.equal((await call("/public/scene/" + "a".repeat(32))).status, 404);

      assert.equal(
        (await call("/public/client/profile", { key: visitorKey })).data.orders
          .length,
        0,
      );
      qr = (await call("/clients/" + client.id + "/qr", { staff: admin })).data;
      const next = (
        await call("/public/client/portal/" + qr.url.split("/").pop())
      ).data;
      key = next.key;
      assert.equal(next.orders.length, 2);
      assert.equal(
        (await call("/public/chat", { key })).data.messages.length,
        messages,
      );
      order1 = next.orders.find((o) => o.id === order1.id);
    },
  );
  await t.test("更正订单归属时更新客户列表并撤销旧订单访问凭证", async () => {
    const old = order1.token;
    const sceneDb = new DatabaseSync(join(fixture, "platform.sqlite"));
    sceneDb
      .prepare(
        "INSERT INTO order_scenes VALUES(?,?,?) ON CONFLICT(order_id) DO UPDATE SET scene_key=excluded.scene_key,order_token=excluded.order_token",
      )
      .run("b".repeat(32), order1.id, old);
    sceneDb.close();

    const moved = await call("/orders/" + order1.id, {
      method: "PUT",
      staff: admin,
      body: payload(other.id, "归属更正的门窗"),
    });
    assert.equal(moved.status, 200);
    assert.notEqual(moved.data.token, old);
    assert.equal((await call("/public/scene/" + order1.id)).status, 404);
    assert.equal((await call("/public/scene/" + "b".repeat(32))).status, 404);

    assert.equal((await call("/public/trace/" + old)).status, 404);
    assert.equal(
      (await call("/public/client/profile", { key })).data.orders.length,
      1,
    );
    const otherQr = (
      await call("/clients/" + other.id + "/qr", { staff: admin })
    ).data;
    assert.equal(
      (await call("/public/client/portal/" + otherQr.url.split("/").pop())).data
        .orders.length,
      1,
    );
  });
  await t.test("重启后客户码和多订单关系保持不变", async () => {
    const before = qr.url;
    await stop();
    start();
    await ready();
    const after = (
      await call("/clients/" + client.id + "/qr", { staff: admin })
    ).data;
    assert.equal(after.url, before);
    assert.equal(
      (await call("/public/client/profile", { key })).data.orders.length,
      1,
    );
    assert.equal(
      (await call("/public/client/profile", { key })).data.profile.name,
      "张客户更新",
    );
  });
});
