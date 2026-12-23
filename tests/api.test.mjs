import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { resolve, dirname, basename, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
const root = resolve("storage/data");
const fixture = mkdtempSync(join(root, "test-"));
const origin = "http://127.0.0.1:5184";
let output = "";
const server = spawn(process.execPath, ["server/index.mjs"], {
  cwd: resolve("."),
  env: {
    ...process.env,
    PORT: "5184",
    DATA_DIR: fixture,
    UPLOAD_DIR: join(fixture, "uploads"),
    NODE_ENV: "test",
  },
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});
server.stdout.on("data", (d) => (output += d));
server.stderr.on("data", (d) => (output += d));
async function request(
  path,
  { method = "GET", token, body, headers = {} } = {},
) {
  const r = await fetch(origin + "/api" + path, {
    method,
    headers: {
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...headers,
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
const orderData = {
  owner: "验收客户",
  phone: "13800138000",
  address: "广东省佛山市 · 验收详细地址",
  product: "验收系统窗",
  base: "佛山基地",
  status: "生产中",
  warrantyYears: 10,
};
test("双端数据、溯源、资料与售后权限验收", async (t) => {
  t.after(async () => {
    server.kill();
    await new Promise((r) => server.once("close", r));
    const final = resolve(fixture);
    if (dirname(final) === root && basename(final).startsWith("test-"))
      rmSync(final, { recursive: true, force: true });
  });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      const r = await request("/health");
      if (r.status === 200) {
        ready = true;
        break;
      }
    } catch {}
    await delay(100);
  }
  assert.ok(ready, output);
  let admin, operator, service, order, second, stage, media, ticket;
  await t.test("未登录不能读取后台订单", async () => {
    assert.equal((await request("/orders")).status, 401);
  });
  await t.test("三种岗位可登录，密码校验生效", async () => {
    assert.equal(
      (
        await request("/auth/login", {
          method: "POST",
          body: { username: "admin", password: "incorrect" },
        })
      ).status,
      401,
    );
    for (const role of ["admin", "workshop", "service"]) {
      const r = await request("/auth/login", {
        method: "POST",
        body: { username: role, password: "FydDemo!2026" },
      });
      assert.equal(r.status, 200);
      if (role === "admin") admin = r.data.token;
      if (role === "workshop") operator = r.data.token;
      if (role === "service") service = r.data.token;
    }
  });
  await t.test("建档自动生成唯一凭证和八道工序", async () => {
    const r = await request("/orders", {
      method: "POST",
      token: admin,
      body: { ...orderData, code: "ACCEPTANCE-001" },
    });
    assert.equal(r.status, 201);
    order = r.data;
    assert.match(order.token, /^[a-f0-9]{48}$/);
    const d = await request("/orders/" + order.id, { token: admin });
    assert.equal(d.data.stages.length, 8);
    stage = d.data.stages[0];
    second = (
      await request("/orders", {
        method: "POST",
        token: admin,
        body: { ...orderData, address: "佛山市南海区桂城街道88号1201室" },
      })
    ).data;
    assert.notEqual(second.token, order.token);
    assert.equal(
      (
        await request("/orders", {
          method: "POST",
          token: admin,
          body: { ...orderData, code: "ACCEPTANCE-001" },
        })
      ).status,
      409,
    );
  });
  await t.test("客户凭码查看，客户姓名手机号与详细地址脱敏", async () => {
    const r = await request("/public/trace/" + order.token);
    assert.equal(r.status, 200);
    assert.equal(r.data.order.phone, "138****8000");
    assert.notEqual(r.data.order.owner, orderData.owner);
    assert.ok(!r.data.order.address.includes("验收详细地址"));
    const ordinaryAddress = await request("/public/trace/" + second.token);
    assert.equal(ordinaryAddress.data.order.address, "详细地址已隐藏");
    assert.equal(
      (await request("/public/trace/" + "0".repeat(48))).status,
      404,
    );
  });
  await t.test("车间账号可维护工序，不能创建订单或读取售后设置", async () => {
    assert.equal(
      (
        await request("/orders", {
          method: "POST",
          token: operator,
          body: orderData,
        })
      ).status,
      403,
    );
    assert.equal((await request("/settings", { token: operator })).status, 403);
    assert.equal((await request("/tickets", { token: operator })).status, 403);
    const r = await request("/stages/" + stage.id, {
      method: "PUT",
      token: operator,
      body: {
        name: stage.name,
        status: "completed",
        note: "验收：下料完成",
        completedAt: "2026-12-01",
      },
    });
    assert.equal(r.status, 200);
    const trace = (await request("/public/trace/" + order.token)).data;
    assert.equal(trace.stages[0].note, "验收：下料完成");
  });
  await t.test("资料上传绑定当前工序，跨订单凭证不能读取", async () => {
    const form = new FormData();
    form.append(
      "file",
      new Blob(
        [
          Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0u0AAAAASUVORK5CYII=",
            "base64",
          ),
        ],
        { type: "image/png" },
      ),
      "workshop.png",
    );
    const r = await request("/stages/" + stage.id + "/media", {
      method: "POST",
      token: operator,
      body: form,
    });
    assert.equal(r.status, 201);
    media = r.data.id;
    assert.equal((await request("/media/" + media)).status, 403);
    assert.equal(
      (await request("/media/" + media + "?key=" + second.token)).status,
      403,
    );
    const accessible = await request("/media/" + media + "?key=" + order.token);
    assert.equal(
      accessible.status,
      200,
      JSON.stringify(accessible.data) + " " + output,
    );
    assert.equal(
      (
        await request("/stages/" + stage.id + "/media", {
          method: "POST",
          token: service,
          body: new FormData(),
        })
      ).status,
      403,
    );
  });
  await t.test("视频实际转码并支持分段播放", async () => {
    const input = join(fixture, "tiny.mp4");
    execFileSync(
      process.env.FFMPEG_PATH || "ffmpeg",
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
        input,
      ],
      { windowsHide: true },
    );
    const form = new FormData();
    form.append(
      "file",
      new Blob([readFileSync(input)], { type: "video/mp4" }),
      "process.mp4",
    );
    const r = await request("/stages/" + stage.id + "/media", {
      method: "POST",
      token: operator,
      body: form,
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const stream = await request(
      "/media/" + r.data.id + "?key=" + order.token,
      { headers: { Range: "bytes=0-63" } },
    );
    assert.equal(
      stream.status,
      206,
      JSON.stringify(stream.data) + " " + output,
    );
    assert.equal(stream.data.byteLength, 64);
  });
  await t.test("专属码固定不变，更新档案后原链接展示新信息", async () => {
    const qr = (await request("/orders/" + order.id + "/qr", { token: admin }))
      .data;
    assert.ok(qr.qr.startsWith("data:image/png;base64,"));
    assert.ok(qr.url.includes("/app/customer/"));
    assert.equal(qr.customerId, order.clientId);
    await request("/orders/" + order.id, {
      method: "PUT",
      token: admin,
      body: { ...orderData, quality: "验收：质检完成" },
    });
    const o = (await request("/public/trace/" + order.token)).data.order;
    assert.equal(o.quality, "验收：质检完成");
    assert.equal(o.token, order.token);
    const batch = await request("/qr-batch", {
      method: "POST",
      token: admin,
      body: { ids: [order.id, second.id] },
    });
    assert.equal(batch.data.length, 1);
  });
  await t.test("客户提交报修，附件仅对本订单及售后开放", async () => {
    const body = {
      type: "启闭调试",
      description: "验收：客厅窗扇启闭需要检查",
      contact: "验收客户",
      phone: "13800138000",
      consent: true,
    };
    assert.equal(
      (
        await request("/public/trace/" + order.token + "/tickets", {
          method: "POST",
          body: { ...body, consent: false },
        })
      ).status,
      400,
    );
    const r = await request("/public/trace/" + order.token + "/tickets", {
      method: "POST",
      body,
    });
    assert.equal(r.status, 201);
    ticket = r.data.id;
    const form = new FormData();
    form.append(
      "file",
      new Blob([Buffer.from("test")], { type: "image/png" }),
      "repair.png",
    );
    const a = await request(
      "/public/trace/" + order.token + "/tickets/" + ticket + "/files",
      { method: "POST", body: form },
    );
    assert.equal(a.status, 201);
    assert.equal(
      (await request("/ticket-files/" + a.data.id + "?key=" + second.token))
        .status,
      403,
    );
    assert.equal(
      (await request("/ticket-files/" + a.data.id + "?key=" + order.token))
        .status,
      200,
    );
    assert.equal(
      (await request("/ticket-files/" + a.data.id, { token: operator })).status,
      403,
    );
  });
  await t.test("售后可分派与完结，客户可追踪完整处理记录", async () => {
    const body = {
      status: "已完成",
      assignee: "验收售后专员",
      result: "",
      note: "",
    };
    assert.equal(
      (
        await request("/tickets/" + ticket, {
          method: "PUT",
          token: service,
          body,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await request("/tickets/" + ticket, {
          method: "PUT",
          token: service,
          body: { ...body, status: "处理中", note: "已预约检查" },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await request("/tickets/" + ticket, {
          method: "PUT",
          token: service,
          body: { ...body, result: "检查与调试完成" },
        })
      ).status,
      200,
    );
    const t = (
      await request("/public/trace/" + order.token + "/tickets")
    ).data.find((x) => x.id === ticket);
    assert.equal(t.status, "已完成");
    assert.equal(t.history.length, 3);
    assert.equal(t.result, "检查与调试完成");
  });
  await t.test("品牌内容上架同步、下架隐藏、后台设置同步", async () => {
    const c = await request("/content", {
      method: "POST",
      token: admin,
      body: {
        type: "case",
        title: "验收案例",
        image: "/assets/living.jpg",
        description: "真实验收内容样本",
        category: "封阳台",
        visible: true,
      },
    });
    assert.equal(c.status, 201);
    assert.ok(
      (await request("/public/content")).data.items.find(
        (x) => x.id === c.data.id,
      ),
    );
    await request("/content/" + c.data.id, {
      method: "PUT",
      token: admin,
      body: { type: "case", title: "验收案例", visible: false },
    });
    assert.ok(
      !(await request("/public/content")).data.items.find(
        (x) => x.id === c.data.id,
      ),
    );
    const brand = (await request("/settings", { token: admin })).data;
    await request("/settings", {
      method: "PUT",
      token: admin,
      body: { ...brand, phone: "400-000-0000" },
    });
    assert.equal(
      (await request("/public/content")).data.brand.phone,
      "400-000-0000",
    );
  });
  await t.test("无企业配置时清楚返回微信未配置，统计使用实际记录", async () => {
    assert.equal(
      (
        await request("/auth/wechat", {
          method: "POST",
          body: { code: "unconfigured" },
        })
      ).status,
      503,
    );
    assert.equal(
      (await request("/orders/" + order.id + "/wechat-qr", { token: admin }))
        .status,
      503,
    );
    const d = (await request("/dashboard", { token: admin })).data;
    assert.equal(d.totalOrders, 5);
    assert.ok(d.scans >= 3);
    assert.ok(
      (await request("/export/orders", { token: admin })).data.byteLength > 0,
    );
  });
  await t.test(
    "企业账号配置后可生成单个及批量原生小程序码（微信接口模拟）",
    async () => {
      const configured = spawn(
        process.execPath,
        [
          "--import",
          new URL("./mock-wechat.mjs", import.meta.url).href,
          "server/index.mjs",
        ],
        {
          cwd: resolve("."),
          env: {
            ...process.env,
            PORT: "5185",
            DATA_DIR: fixture,
            UPLOAD_DIR: join(fixture, "uploads"),
            NODE_ENV: "test",
            WX_APPID: "test-appid",
            WX_SECRET: "test-secret",
          },
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        },
      );
      let configuredOutput = "";
      configured.stderr.on("data", (x) => (configuredOutput += x));
      configured.stdout.on("data", (x) => (configuredOutput += x));
      try {
        let ok = false;
        for (let i = 0; i < 100; i++) {
          if (configured.exitCode !== null) throw new Error(configuredOutput);
          try {
            const health = await fetch("http://127.0.0.1:5185/api/health").then(
              (r) => r.json(),
            );
            if (health.wechatConfigured) {
              ok = true;
              break;
            }
          } catch {}
          await delay(100);
        }
        assert.ok(ok, configuredOutput);
        const one = await fetch(
          `http://127.0.0.1:5185/api/orders/${order.id}/wechat-qr?format=json`,
          { headers: { Authorization: "Bearer " + admin } },
        ).then((r) => r.json());
        assert.equal(one.type, "wechat");
        assert.ok(one.qr.startsWith("data:image/png;base64,"));
        assert.equal(one.code, order.code);
        const batch = await fetch("http://127.0.0.1:5185/api/qr-batch", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + admin,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ids: [order.id, second.id], kind: "wechat" }),
        }).then((r) => r.json());
        assert.equal(batch.length, 2);
        assert.ok(
          batch.every((r) => r.qr.startsWith("data:image/png;base64,")),
        );
      } finally {
        if (configured.exitCode === null) {
          const closed = new Promise((r) => configured.once("close", r));
          configured.kill();
          await closed;
        }
      }
    },
  );
});
