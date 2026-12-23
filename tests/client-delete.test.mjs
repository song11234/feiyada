import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { resolve, join, dirname, basename } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
const root = resolve("storage/data"),
  fixture = mkdtempSync(join(root, "delete-client-test-")),
  origin = "http://127.0.0.1:5195";
let server,
  output = "";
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
      : r.headers.get("content-type")?.includes("text")
        ? await r.text()
        : await r.arrayBuffer(),
  };
}
function start() {
  server = spawn(process.execPath, ["server/index.mjs"], {
    cwd: resolve("."),
    env: {
      ...process.env,
      PORT: "5195",
      DATA_DIR: fixture,
      UPLOAD_DIR: join(fixture, "uploads"),
      NODE_ENV: "test",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  server.stdout.on("data", (d) => (output += d));
  server.stderr.on("data", (d) => (output += d));
}
async function stop() {
  if (server.exitCode === null) {
    const done = new Promise((r) => server.once("close", r));
    server.kill();
    await done;
  }
}
async function ready() {
  for (let i = 0; i < 200; i++) {
    try {
      if ((await call("/health")).status === 200) return;
    } catch {}
    if (server.exitCode !== null) throw new Error(output);
    await delay(100);
  }
  throw new Error(output);
}
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0u0AAAAASUVORK5CYII=",
  "base64",
);
function attachment() {
  const f = new FormData();
  f.append("file", new Blob([pixel], { type: "image/png" }), "window.png");
  return f;
}
test("客户删除、历史保留和访问撤销", async (t) => {
  start();
  await ready();
  t.after(async () => {
    await stop();
    if (
      dirname(fixture) === root &&
      basename(fixture).startsWith("delete-client-test-")
    )
      rmSync(fixture, { recursive: true, force: true });
  });
  let admin,
    service,
    operator,
    client,
    empty,
    key,
    qr,
    order,
    media,
    chatId,
    ticket,
    visitorKey;
  for (const username of ["admin", "service", "workshop"]) {
    const r = await call("/auth/login", {
      method: "POST",
      body: { username, password: "FydDemo!2026" },
    });
    if (username === "admin") admin = r.data.token;
    else if (username === "service") service = r.data.token;
    else operator = r.data.token;
  }
  client = (
    await call("/clients", {
      method: "POST",
      staff: admin,
      body: {
        name: "待删除业务客户",
        phone: "13800000999",
        groupName: "待删除客户群",
      },
    })
  ).data;
  empty = (
    await call("/clients", {
      method: "POST",
      staff: admin,
      body: { name: "待删除空客户", phone: "13900000888" },
    })
  ).data;
  order = (
    await call("/orders", {
      method: "POST",
      staff: admin,
      body: {
        clientId: client.id,
        owner: client.name,
        phone: client.phone,
        product: "DELETE-ORDER-KEEP",
        base: "佛山基地",
        status: "生产中",
      },
    })
  ).data;
  qr = (await call("/clients/" + client.id + "/qr", { staff: admin })).data;
  key = (await call("/public/client/portal/" + qr.url.split("/").pop())).data
    .key;
  const stage = (await call("/orders/" + order.id, { staff: admin })).data
    .stages[0];
  media = (
    await call("/stages/" + stage.id + "/media", {
      method: "POST",
      staff: operator,
      body: attachment(),
    })
  ).data;
  await call("/public/chat/messages", {
    method: "POST",
    key,
    body: { text: "这份历史沟通记录应当保留" },
  });
  const chat = (await call("/public/chat", { key })).data;
  chatId = chat.conversationId;
  const chatFile = (
    await call("/public/chat/files", {
      method: "POST",
      key,
      body: attachment(),
    })
  ).data;
  ticket = (
    await call("/chats/" + chatId + "/ticket", {
      method: "POST",
      staff: service,
      body: {
        orderId: order.id,
        type: "其他问题",
        description: "客户删除时应保留的售后记录",
        assignee: "售后",
      },
    })
  ).data;
  visitorKey = (
    await call("/public/client/session", { method: "POST", body: {} })
  ).data.key;
  await call("/public/client/orders/" + order.token, {
    method: "POST",
    key: visitorKey,
    body: {},
  });
  const fixtureDb = new DatabaseSync(join(fixture, "platform.sqlite"));
  fixtureDb
    .prepare("INSERT INTO order_scenes VALUES(?,?,?)")
    .run("d".repeat(32), order.id, order.token);
  fixtureDb.close();
  await t.test("删除必须管理员确认，车间售后和未登录均拒绝", async () => {
    for (const staff of [undefined, service, operator])
      assert.equal(
        (
          await call("/clients/" + client.id, {
            method: "DELETE",
            staff,
            body: { confirm: true },
          })
        ).status,
        staff ? 403 : 401,
      );
    assert.equal(
      (
        await call("/clients/" + client.id, {
          method: "DELETE",
          staff: admin,
          body: { confirm: false },
        })
      ).status,
      400,
    );
    assert.ok(
      (await call("/clients", { staff: admin })).data.find(
        (c) => c.id === client.id,
      ),
    );
  });
  await t.test("没有订单的客户可以删除，名单与打印来源随即移除", async () => {
    assert.equal(
      (
        await call("/clients/" + empty.id, {
          method: "DELETE",
          staff: admin,
          body: { confirm: true },
        })
      ).status,
      200,
    );
    assert.ok(
      !(await call("/clients", { staff: admin })).data.find(
        (c) => c.id === empty.id,
      ),
    );
    assert.ok(
      !(await call("/order-workspace/clients", { staff: admin })).data.find(
        (c) => c.id === empty.id,
      ),
    );
    assert.equal(
      (await call("/clients/" + empty.id + "/qr", { staff: admin })).status,
      404,
    );
    assert.equal(
      (
        await call("/client-qr-batch", {
          method: "POST",
          staff: admin,
          body: { ids: [empty.id] },
        })
      ).status,
      404,
    );
  });
  await t.test(
    "有订单与会话的客户同样可删除，历史文件和业务记录保留",
    async () => {
      const r = await call("/clients/" + client.id, {
        method: "DELETE",
        staff: admin,
        body: { confirm: true },
      });
      assert.equal(r.status, 200);
      assert.equal(r.data.retainedOrders, 1);
      const check = new DatabaseSync(join(fixture, "platform.sqlite"));
      const c = check
        .prepare("SELECT * FROM clients WHERE id=?")
        .get(client.id);
      assert.ok(c.deleted_at);
      assert.equal(c.portal_active, 0);
      assert.equal(
        check
          .prepare("SELECT COUNT(*) AS n FROM orders WHERE client_id=?")
          .get(client.id).n,
        1,
      );
      assert.equal(
        check
          .prepare("SELECT COUNT(*) AS n FROM stages WHERE order_id=?")
          .get(order.id).n,
        8,
      );
      assert.ok(
        check.prepare("SELECT id FROM tickets WHERE id=?").get(ticket.id),
      );
      assert.equal(
        check
          .prepare("SELECT COUNT(*) AS n FROM messages WHERE conversation_id=?")
          .get(chatId).n,
        2,
      );
      const m = check
        .prepare("SELECT path FROM media WHERE id=?")
        .get(media.id);
      assert.ok(existsSync(m.path));
      const f = check
        .prepare("SELECT path FROM messages WHERE id=?")
        .get(chatFile.id);
      assert.ok(existsSync(f.path));
      assert.ok(
        check.prepare("SELECT id FROM audit WHERE action='删除客户'").get(),
      );
      check.close();
    },
  );
  await t.test("旧客户码、旧访问凭证、订单与附件链接全部失效", async () => {
    assert.equal(
      (await call("/public/client/portal/" + qr.url.split("/").pop())).status,
      404,
    );
    assert.equal((await call("/public/client/profile", { key })).status, 401);
    assert.equal((await call("/public/chat", { key })).status, 401);
    assert.equal((await call("/public/trace/" + order.token)).status, 404);
    assert.equal(
      (await call("/public/client/resolve-order/" + order.token)).status,
      404,
    );
    assert.equal((await call("/public/scene/" + "d".repeat(32))).status, 404);
    assert.equal(
      (await call("/media/" + media.id + "?key=" + order.token)).status,
      403,
    );
    assert.equal(
      (await call("/chat-files/" + chatFile.id + "?key=" + key)).status,
      403,
    );
    assert.equal(
      (await call("/public/client/profile", { key: visitorKey })).data.orders
        .length,
      0,
    );
  });
  await t.test(
    "日常订单、客户、客服、导出和统计不再包含已删除客户",
    async () => {
      assert.ok(
        !(await call("/clients", { staff: admin })).data.find(
          (c) => c.id === client.id,
        ),
      );
      assert.ok(
        !(
          await call("/order-workspace/clients", { staff: operator })
        ).data.find((c) => c.id === client.id),
      );
      assert.ok(
        !(await call("/orders", { staff: admin })).data.find(
          (o) => o.id === order.id,
        ),
      );
      assert.equal(
        (await call("/orders/" + order.id, { staff: admin })).status,
        404,
      );
      assert.ok(
        !(await call("/chats", { staff: service })).data.find(
          (c) => c.id === chatId,
        ),
      );
      assert.equal(
        (await call("/chats/" + chatId, { staff: service })).status,
        404,
      );
      assert.equal(
        (
          await call("/chats/" + chatId + "/messages", {
            method: "POST",
            staff: service,
            body: { text: "不能重新接待已删除客户" },
          })
        ).status,
        404,
      );
      assert.ok(
        !(await call("/export/orders", { staff: admin })).data.includes(
          "DELETE-ORDER-KEEP",
        ),
      );
      assert.equal(
        (await call("/dashboard", { staff: admin })).data.totalOrders,
        3,
      );
    },
  );
  await t.test(
    "不能编辑、重新启用、重置或绑定已删除客户，可用相同电话另建客户",
    async () => {
      assert.equal(
        (
          await call("/clients/" + client.id, {
            method: "PUT",
            staff: admin,
            body: { name: "重新启用", phone: client.phone, address: "" },
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await call("/clients/" + client.id + "/portal", {
            method: "PUT",
            staff: admin,
            body: { active: true },
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await call("/clients/" + client.id + "/portal-reset", {
            method: "POST",
            staff: admin,
            body: { confirm: true },
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await call("/orders", {
            method: "POST",
            staff: admin,
            body: {
              clientId: client.id,
              owner: client.name,
              phone: client.phone,
              product: "禁止绑定",
              base: "佛山基地",
            },
          })
        ).status,
        400,
      );
      const replacement = (
        await call("/clients", {
          method: "POST",
          staff: admin,
          body: { name: "新客户", phone: client.phone },
        })
      ).data;
      assert.notEqual(replacement.id, client.id);
      assert.equal(replacement.orders.length, 0);
      assert.equal(
        (
          await call("/clients/" + client.id, {
            method: "DELETE",
            staff: admin,
            body: { confirm: true },
          })
        ).status,
        404,
      );
    },
  );
  await t.test("咨询访客也可删除，重启后客户仍保持删除状态", async () => {
    const visitors = (await call("/clients", { staff: admin })).data.filter(
      (c) => !c.managed,
    );
    assert.ok(visitors.length);
    assert.equal(
      (
        await call("/clients/" + visitors[0].id, {
          method: "DELETE",
          staff: admin,
          body: { confirm: true },
        })
      ).status,
      200,
    );
    await stop();
    start();
    await ready();
    assert.ok(
      !(await call("/clients", { staff: admin })).data.find(
        (c) => c.id === client.id,
      ),
    );
    assert.equal(
      (await call("/public/client/portal/" + qr.url.split("/").pop())).status,
      404,
    );
  });
});
