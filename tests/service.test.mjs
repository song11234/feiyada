import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { resolve, join, dirname, basename } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
const root = resolve("storage/data"),
  fixture = mkdtempSync(join(root, "service-test-")),
  base = "http://127.0.0.1:5191";
let output = "";
let server;
function start() {
  server = spawn(process.execPath, ["server/index.mjs"], {
    cwd: resolve("."),
    env: {
      ...process.env,
      PORT: "5191",
      DATA_DIR: fixture,
      UPLOAD_DIR: join(fixture, "uploads"),
      NODE_ENV: "test",
    },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (d) => (output += d));
  server.stderr.on("data", (d) => (output += d));
}
async function ready() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + "/api/health")).ok) return;
    } catch {}
    if (server.exitCode !== null) throw new Error(output);
    await delay(100);
  }
  throw new Error(output);
}
async function stop() {
  if (server.exitCode === null) {
    const closed = new Promise((r) => server.once("close", r));
    server.kill();
    await closed;
  }
}
async function call(path, { method = "GET", key, staff, body } = {}) {
  const r = await fetch(base + "/api" + path, {
    method,
    headers: {
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(key ? { "X-Customer-Key": key } : {}),
      ...(staff ? { Authorization: "Bearer " + staff } : {}),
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
    headers: r.headers,
  };
}
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0u0AAAAASUVORK5CYII=",
  "base64",
);
function file(data, mime, name) {
  const form = new FormData();
  form.append("file", new Blob([data], { type: mime }), name);
  return form;
}
test("网页客服、客户资料和首页内容实际联动", async (t) => {
  start();
  t.after(async () => {
    await stop();
    const final = resolve(fixture);
    if (dirname(final) === root && basename(final).startsWith("service-test-"))
      rmSync(final, { recursive: true, force: true });
  });
  await ready();
  let key, key2, admin, service, operator, conversationId, order, videoBytes;
  await t.test("客户会话独立创建，管理接口要求工作人员登录", async () => {
    key = (await call("/public/client/session", { method: "POST", body: {} }))
      .data.key;
    key2 = (await call("/public/client/session", { method: "POST", body: {} }))
      .data.key;
    assert.match(key, /^[a-f0-9]{64}$/);
    assert.notEqual(key, key2);
    assert.equal((await call("/chats")).status, 401);
    assert.equal((await call("/public/chat")).status, 401);
    for (const name of ["admin", "service", "workshop"]) {
      const d = (
        await call("/auth/login", {
          method: "POST",
          body: { username: name, password: "FydDemo!2026" },
        })
      ).data;
      if (name === "admin") admin = d.token;
      else if (name === "service") service = d.token;
      else operator = d.token;
    }
    assert.equal((await call("/chats", { staff: operator })).status, 403);
  });
  await t.test("客户保存资料，后台可查看并维护，其他客户看不到", async () => {
    assert.equal(
      (
        await call("/public/client/profile", {
          method: "PUT",
          key,
          body: {
            name: "网页验收客户",
            phone: "13800138000",
            address: "客户资料测试地址",
          },
        })
      ).status,
      200,
    );
    const me = (await call("/public/client/profile", { key })).data;
    assert.equal(me.profile.name, "网页验收客户");
    assert.notEqual(
      (await call("/public/client/profile", { key: key2 })).data.profile.name,
      me.profile.name,
    );
    const all = (await call("/clients", { staff: service })).data;
    const c = all.find((c) => c.name === "网页验收客户");
    assert.ok(c);
    assert.equal(
      (
        await call("/clients/" + c.id, {
          method: "PUT",
          staff: service,
          body: { name: c.name, phone: c.phone, address: "客服更新后的地址" },
        })
      ).status,
      200,
    );
    assert.equal(
      (await call("/public/client/profile", { key })).data.profile.address,
      "客服更新后的地址",
    );
  });
  await t.test("订单凭证关联至当前客户，其他客户不共享订单", async () => {
    const orders = (await call("/orders", { staff: admin })).data;
    order = orders[0];
    assert.equal(
      (
        await call("/public/client/orders/" + order.token, {
          method: "POST",
          key,
          body: {},
        })
      ).status,
      200,
    );
    assert.equal(
      (await call("/public/client/profile", { key })).data.orders[0].id,
      order.id,
    );
    assert.equal(
      (await call("/public/client/profile", { key: key2 })).data.orders.length,
      0,
    );
  });
  await t.test("客户发送文字，客服收到并回复，未读与历史正确", async () => {
    const sent = await call("/public/chat/messages", {
      method: "POST",
      key,
      body: { text: "需要咨询我家窗户的使用问题" },
    });
    assert.equal(sent.status, 201);
    assert.equal(
      (
        await call("/public/chat/messages", {
          method: "POST",
          key,
          body: { text: " " },
        })
      ).status,
      400,
    );
    let list = (await call("/chats", { staff: service })).data;
    const v = list.find((v) => v.client.name === "网页验收客户");
    conversationId = v.id;
    assert.equal(v.unread, 1);
    let d = (await call("/chats/" + conversationId, { staff: service })).data;
    assert.equal(d.messages[0].text, "需要咨询我家窗户的使用问题");
    assert.equal(d.orders[0].id, order.id);
    assert.equal(
      (
        await call("/chats/" + conversationId + "/messages", {
          method: "POST",
          staff: service,
          body: { text: "您好，请发一下现场图片或视频。" },
        })
      ).status,
      201,
    );
    assert.equal((await call("/public/chat/unread", { key })).data.count, 1);
    d = (await call("/public/chat", { key })).data;
    assert.equal(d.messages.length, 2);
    assert.equal(d.messages[1].sender, "staff");
    assert.equal((await call("/public/chat/unread", { key })).data.count, 0);
    assert.equal(
      (await call("/public/chat", { key: key2 })).data.messages.length,
      0,
    );
  });
  await t.test("双方可发送图片，聊天附件严格隔离", async () => {
    const sent = await call("/public/chat/files", {
      method: "POST",
      key,
      body: file(pixel, "image/png", "window.png"),
    });
    assert.equal(sent.status, 201);
    assert.equal(sent.data.type, "image");
    const path = "/chat-files/" + sent.data.id;
    assert.equal((await call(path)).status, 403);
    assert.equal((await call(path + "?key=" + key2)).status, 403);
    assert.equal((await call(path + "?key=" + key)).status, 200);
    assert.equal((await call(path, { staff: service })).status, 200);
    assert.equal((await call(path, { staff: operator })).status, 403);
    const reply = await call("/chats/" + conversationId + "/files", {
      method: "POST",
      staff: service,
      body: file(pixel, "image/png", "guide.png"),
    });
    assert.equal(reply.status, 201, JSON.stringify(reply.data) + " " + output);
    assert.ok(
      (await call("/public/chat", { key })).data.messages
        .find((m) => m.id === reply.data.id)
        .url.includes("key="),
    );
    assert.equal(
      (
        await call("/public/chat/files", {
          method: "POST",
          key,
          body: file(Buffer.from("bad"), "text/plain", "bad.txt"),
        })
      ).status,
      400,
    );
  });
  await t.test("双方可发送视频，附件支持Range播放", async () => {
    const path = join(fixture, "sample.mp4");
    execFileSync(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=gray:s=320x180:d=0.5",
        "-c:v",
        "libx264",
        "-y",
        path,
      ],
      { windowsHide: true },
    );
    videoBytes = readFileSync(path);
    const sent = await call("/public/chat/files", {
      method: "POST",
      key,
      body: file(videoBytes, "video/mp4", "window.mp4"),
    });
    assert.equal(sent.status, 201);
    assert.equal(sent.data.type, "video");
    const r = await fetch(base + sent.data.url, {
      headers: { Range: "bytes=0-31" },
    });
    assert.equal(r.status, 206);
    assert.equal((await r.arrayBuffer()).byteLength, 32);
    const reply = await call("/chats/" + conversationId + "/files", {
      method: "POST",
      staff: service,
      body: file(videoBytes, "video/mp4", "explain.mp4"),
    });
    assert.equal(reply.status, 201, JSON.stringify(reply.data) + " " + output);
    assert.equal(reply.data.type, "video");
  });
  await t.test("从会话登记内部售后，与原有处理流程相连", async () => {
    const form = {
      orderId: order.id,
      type: "启闭调试",
      description: "根据客户聊天登记，需要安排上门调试",
      assignee: "售后专员",
    };
    assert.equal(
      (
        await call("/chats/" + conversationId + "/ticket", {
          method: "POST",
          staff: service,
          body: { ...form, orderId: "invalid" },
        })
      ).status,
      400,
    );
    const r = await call("/chats/" + conversationId + "/ticket", {
      method: "POST",
      staff: service,
      body: form,
    });
    assert.equal(r.status, 201);
    const ticket = (await call("/tickets", { staff: service })).data.find(
      (t) => t.id === r.data.id,
    );
    assert.equal(ticket.conversationId, conversationId);
    assert.equal(ticket.visibility, "internal");
    const publicTickets = (
      await call("/public/trace/" + order.token + "/tickets")
    ).data;
    assert.ok(!publicTickets.find((t) => t.id === ticket.id));
    assert.ok(!JSON.stringify(publicTickets).includes(conversationId));
    const forgedAttachment = await call(
      "/public/trace/" + order.token + "/tickets/" + ticket.id + "/files",
      { method: "POST", body: file(pixel, "image/png", "forged.png") },
    );
    assert.equal(forgedAttachment.status, 404);

    assert.equal(ticket.contact, "网页验收客户");
    assert.equal(
      (
        await call("/tickets/" + ticket.id, {
          method: "PUT",
          staff: service,
          body: {
            status: "已完成",
            assignee: "售后专员",
            result: "现场调试完成",
            note: "已通过聊天向客户说明",
          },
        })
      ).status,
      200,
    );
  });
  await t.test(
    "管理员发布轮播、展示视频及排序字段，客户读取同一内容",
    async () => {
      const asset = await call("/brand-video", {
        method: "POST",
        staff: admin,
        body: file(videoBytes, "video/mp4", "brand.mp4"),
      });
      assert.equal(asset.status, 201, JSON.stringify(asset.data));
      const video = await call("/content", {
        method: "POST",
        staff: admin,
        body: {
          type: "video",
          title: "新发布的工厂视频",
          image: "/assets/workshop.jpg",
          video: asset.data.url,
          sort: 3,
          visible: true,
        },
      });
      assert.equal(video.status, 201);
      const banner = await call("/content", {
        method: "POST",
        staff: admin,
        body: {
          type: "banner",
          title: "新轮播",
          image: "/assets/house.jpg",
          sort: 10,
          visible: true,
        },
      });
      assert.equal(banner.status, 201);
      const items = (await call("/public/content")).data.items;
      assert.equal(
        items.find((c) => c.id === video.data.id).video,
        asset.data.url,
      );
      assert.equal(items.find((c) => c.id === banner.data.id).sort, 10);
      assert.equal(
        (await call(asset.data.url.replace("/api", ""))).status,
        200,
      );
      assert.equal(
        (
          await call("/brand-video", {
            method: "POST",
            staff: operator,
            body: file(videoBytes, "video/mp4", "forbidden.mp4"),
          })
        ).status,
        403,
      );
    },
  );
  await t.test("页面访问、客服与客户统计及导出有真实数据", async () => {
    await call("/public/visits", { method: "POST", body: { page: "home" } });
    await call("/public/visits", { method: "POST", body: { page: "service" } });
    const stats = (await call("/service-stats", { staff: admin })).data;
    assert.equal(stats.pageViews, 2);
    assert.equal(
      stats.customers,
      (await call("/clients", { staff: admin })).data.length,
    );
    assert.equal(stats.conversations, 2);
    assert.equal(
      (await call("/export/statistics", { staff: admin })).status,
      200,
    );
    assert.equal(
      (await call("/export/statistics", { staff: service })).status,
      403,
    );
  });
  await t.test("重启服务后保留客户资料和完整聊天记录", async () => {
    const before = (await call("/public/chat", { key })).data.messages.length;
    await stop();
    start();
    await ready();
    const after = (await call("/public/chat", { key })).data;
    assert.equal(after.messages.length, before);
    assert.equal(after.profile.name, "网页验收客户");
    assert.equal(after.orders[0].id, order.id);
  });
});
