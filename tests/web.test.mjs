import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve, join, dirname, basename } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
const root = resolve("storage/data"),
  fixture = mkdtempSync(join(root, "web-test-")),
  origin = "http://127.0.0.1:5192";
let server;
test("网页页面交互与双端客服联动（DOM环境）", async (t) => {
  let output = "";
  server = spawn(process.execPath, ["server/index.mjs"], {
    cwd: resolve("."),
    env: {
      ...process.env,
      PORT: "5192",
      DATA_DIR: fixture,
      UPLOAD_DIR: join(fixture, "uploads"),
      NODE_ENV: "test",
    },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (x) => (output += x));
  server.stderr.on("data", (x) => (output += x));
  t.after(async () => {
    if (server.exitCode === null) {
      const close = new Promise((r) => server.once("close", r));
      server.kill();
      await close;
    }
    if (dirname(fixture) === root && basename(fixture).startsWith("web-test-"))
      rmSync(fixture, { recursive: true, force: true });
  });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin + "/api/health")).ok) {
        ready = true;
        break;
      }
    } catch {}
    await delay(100);
  }
  assert.ok(ready, output);
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: origin + "/app",
    pretendToBeVisual: true,
  });
  globalThis.window = dom.window;
  globalThis.location = dom.window.location;
  globalThis.addEventListener = dom.window.addEventListener.bind(dom.window);
  globalThis.removeEventListener = dom.window.removeEventListener.bind(
    dom.window,
  );
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.Node = dom.window.Node;
  globalThis.localStorage = dom.window.localStorage;
  globalThis.sessionStorage = dom.window.sessionStorage;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(globalThis, "navigator", {
    value: dom.window.navigator,
    configurable: true,
  });
  HTMLElement.prototype.scrollIntoView = function () {};
  window.scrollTo = () => {};
  const originalFetch = globalThis.fetch;
  let cookie = "";
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input).startsWith("/") ? origin + input : input;
    const headers = new Headers(options.headers);
    if (cookie) headers.set("Cookie", cookie);
    const r = await originalFetch(url, { ...options, headers });
    const nextCookie = r.headers.get("set-cookie");
    if (nextCookie) cookie = nextCookie.split(";")[0];
    return r;
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    dom.window.close();
  });
  // This DOM test checks playback configuration, not media decoding.
  const fixtureAdmin = await originalFetch(origin + "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "FydDemo!2026" }),
  }).then((r) => r.json());
  const fixtureVideo = await originalFetch(origin + "/api/content", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + fixtureAdmin.token,
    },
    body: JSON.stringify({
      type: "video",
      title: "自动播放配置验收",
      video: "/api/brand-video/autoplay-fixture",
      image: "/assets/workshop.jpg",
      visible: true,
    }),
  });
  assert.equal(fixtureVideo.status, 201);
  const React = await import("react");
  const { render, screen, waitFor, cleanup, act } =
    await import("@testing-library/react");
  const { default: userEvent } = await import("@testing-library/user-event");
  const user = userEvent.setup({ document: dom.window.document });
  const outputs = {};
  for (const [name, entry] of [
    ["customer", "apps/web/customer-website.tsx"],
    ["staff", "apps/web/staff-service.tsx"],
    ["portal", "apps/web/customer-portal.tsx"],
  ]) {
    const out = join(fixture, name + ".mjs");
    await build({
      entryPoints: [resolve(entry)],
      outfile: out,
      bundle: true,
      format: "esm",
      platform: "node",
      jsx: "automatic",
      external: ["react", "react-dom", "lucide-react"],
      plugins: [
        {
          name: "ignore-css-for-dom-test",
          setup(b) {
            b.onLoad({ filter: /\.css$/ }, () => ({
              contents: "",
              loader: "js",
            }));
          },
        },
      ],
    });
    outputs[name] = await import(pathToFileURL(out).href);
  }
  const Customer = outputs.customer.default;
  function Client({ initialPath = "/app" } = {}) {
    const [path, setPath] = React.useState(initialPath);
    return React.createElement(Customer, { path, nav: setPath });
  }
  let rendered = render(React.createElement(Client));
  t.after(() => cleanup());
  await t.test("首页是完整网页，四个入口与产品合并，轮播可以切换", async () => {
    await screen.findByRole("heading", { name: "把风景留给生活", exact: true });
    const nav = screen.getByRole("navigation", { name: "网站导航" });
    assert.equal(nav.querySelectorAll("a").length, 4);
    assert.equal(document.querySelector(".phone-shell"), null);
    const video = screen.getByLabelText("工厂展示视频");
    assert.equal(video.tagName, "VIDEO");
    assert.equal(video.autoplay, true);
    assert.equal(video.muted, true);
    assert.equal(video.controls, true);
    assert.equal(video.loop, true);
    assert.equal(video.playsInline, true);

    assert.ok(screen.getByRole("heading", { name: "为生活，选一扇好窗。" }));
    await user.click(screen.getByRole("button", { name: "下一张轮播" }));
    await screen.findByRole("heading", {
      name: "让空间与自然相连",
      exact: true,
    });
  });
  await t.test("溯源样板订单展示完整工序及质检质保", async () => {
    await user.click(screen.getByRole("link", { name: "溯源", exact: true }));
    await user.click(
      await screen.findByRole("button", { name: "体验一份样板订单" }),
    );
    await screen.findByRole("heading", { name: "我的订单", exact: true });
    await user.click(screen.getByRole("button", { name: "查看生产记录" }));
    await screen.findByRole("heading", { name: "订单摘要" });
    assert.equal(
      document.querySelectorAll(".trace-stage-sidebar>button").length,
      8,
    );
    await user.click(
      screen.getByRole("button", { name: "质检与质保", exact: true }),
    );
    await screen.findByRole("heading", { name: "质检与质保", exact: true });
    assert.ok(screen.getByText("质保范围", { exact: true }));
  });
  await t.test("扫码客户资料由后台维护，客户无需登录直接发送消息", async () => {
    await user.click(screen.getByRole("link", { name: "我的", exact: true }));
    const name = await screen.findByLabelText("姓名 / 称呼");
    assert.equal(name.readOnly, true);
    await screen.findByRole("button", { name: "联系客服修改资料" });
    await user.click(screen.getByRole("link", { name: "服务", exact: true }));
    const input = await screen.findByRole("textbox", { name: "聊天消息" });
    await user.type(input, "网页对话验收：请协助检查客厅窗户。");
    await user.click(screen.getByRole("button", { name: "发送", exact: true }));
    await screen.findByText("网页对话验收：请协助检查客厅窗户。");
    assert.equal(document.querySelector("form .repair-form"), null);
  });
  const customerKey = localStorage.getItem("fyd_customer_key");
  cleanup();
  await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "service", password: "FydDemo!2026" }),
  });
  let navigation = "";
  rendered = render(
    React.createElement(outputs.staff.StaffChats, {
      nav: (p) => {
        navigation = p;
      },
    }),
  );
  await t.test("客服页面收到真实客户消息，并回复到客户记录", async () => {
    await screen.findByRole("heading", { name: "客服会话", exact: true });
    await screen.findByText("网页对话验收：请协助检查客厅窗户。", {
      selector: ".message-bubble",
    });
    await user.type(
      screen.getByRole("textbox", { name: "聊天消息" }),
      "您好，已看到您的问题，请补充现场视频。",
    );
    await user.click(screen.getByRole("button", { name: "发送", exact: true }));
    await screen.findByText("您好，已看到您的问题，请补充现场视频。", {
      selector: ".message-bubble",
    });
    const d = await fetch("/api/public/chat", {
      headers: { "X-Customer-Key": customerKey },
    }).then((r) => r.json());
    assert.ok(
      d.messages.find(
        (m) => m.sender === "staff" && m.text.includes("已看到您的问题"),
      ),
    );
  });
  await t.test("客服可从会话登记内部售后", async () => {
    await user.click(
      screen.getByRole("button", { name: "登记售后", exact: true }),
    );
    await user.type(
      screen.getByLabelText("问题摘要"),
      "需要安排售后检查并调试窗扇。",
    );
    await user.type(screen.getByLabelText("负责人"), "验收售后");
    await user.click(
      screen.getByRole("button", { name: "登记并查看售后", exact: true }),
    );
    await waitFor(() => assert.equal(navigation, "/admin/tickets"));
    const tickets = await fetch("/api/tickets").then((r) => r.json());
    assert.ok(
      tickets.find((t) => t.description === "需要安排售后检查并调试窗扇。"),
    );
  });
  cleanup();
  let clientPortalPath = "",
    createdClientId = "";
  await t.test("后台新建客户、填写微信群并查看固定客户码", async () => {
    await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "FydDemo!2026" }),
    });
    render(
      React.createElement(outputs.staff.ClientsPage, {
        user: { role: "admin" },
        nav: () => {},
      }),
    );
    await user.click(
      await screen.findByRole("button", { name: "新建客户", exact: true }),
    );
    await user.type(screen.getByLabelText("客户称呼"), "多订单页面客户");
    await user.type(screen.getByLabelText("联系电话"), "13900000222");
    await user.type(
      screen.getByLabelText("客户微信群名称"),
      "多订单客户专属群",
    );
    await user.click(
      screen.getByRole("button", { name: "保存资料", exact: true }),
    );
    const cell = await screen.findByText("多订单页面客户", { selector: "b" });
    await user.click(cell.closest("tr").querySelectorAll("button")[0]);
    const link = await screen.findByLabelText("客户专属链接");
    clientPortalPath = new URL(link.value).pathname;
    assert.ok(clientPortalPath.startsWith("/app/customer/"));
    assert.ok(screen.getByAltText("客户专属二维码"));
    const roster = await fetch("/api/clients").then((r) => r.json());
    createdClientId = roster.find((c) => c.name === "多订单页面客户").id;
    cleanup();
  });
  await t.test("客户扫码先看多订单列表，可筛选历史再进入单笔工序", async () => {
    for (const [product, status] of [
      ["当前生产订单", "生产中"],
      ["历史交付订单", "已交付"],
    ]) {
      const result = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: createdClientId,
          owner: "多订单页面客户",
          phone: "13900000222",
          product,
          base: "佛山基地",
          status,
        }),
      });
      assert.equal(result.status, 201);
    }
    render(React.createElement(Client, { initialPath: clientPortalPath }));
    await screen.findByRole("heading", { name: "多订单页面客户的专属档案" });
    assert.equal(document.querySelectorAll(".portal-order-card").length, 2);
    assert.ok(screen.getByText("多订单客户专属群"));
    await user.click(screen.getByRole("button", { name: /^历史订单/ }));
    assert.equal(document.querySelectorAll(".portal-order-card").length, 1);
    assert.ok(screen.getByRole("heading", { name: "历史交付订单" }));
    await user.click(
      screen.getByRole("button", { name: "查看生产记录", exact: true }),
    );
    await screen.findByRole("heading", { name: "订单摘要" });
    assert.equal(
      document.querySelectorAll(".trace-stage-sidebar>button").length,
      8,
    );
    await user.click(
      screen.getByRole("button", { name: "返回多订单页面客户的订单列表" }),
    );
    await screen.findByRole("heading", { name: "我的订单", exact: true });
    cleanup();
  });
  await t.test("快速切换客户时，迟到的旧请求不能覆盖当前客户凭证", async () => {
    const before = await fetch("/api/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "慢请求客户", phone: "13700000333" }),
    }).then((r) => r.json());
    const firstQr = await fetch("/api/clients/" + before.id + "/qr").then((r) =>
      r.json(),
    );
    const secondToken = clientPortalPath.split("/").pop();
    const firstToken = new URL(firstQr.url).pathname.split("/").pop();
    const expected = await fetch(
      "/api/public/client/portal/" + secondToken,
    ).then((r) => r.json());
    const forwarded = globalThis.fetch;
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    let waiting = false;
    globalThis.fetch = async (input, options) => {
      const r = await forwarded(input, options);
      if (String(input).endsWith("/public/client/portal/" + firstToken)) {
        waiting = true;
        await gate;
      }
      return r;
    };
    try {
      const view = render(
        React.createElement(outputs.portal.default, {
          portalToken: firstToken,
          nav: () => {},
          renderOrder: () => null,
        }),
      );
      await waitFor(() => assert.ok(waiting));
      view.rerender(
        React.createElement(outputs.portal.default, {
          portalToken: secondToken,
          nav: () => {},
          renderOrder: () => null,
        }),
      );
      await screen.findByRole("heading", { name: "多订单页面客户的专属档案" });
      await act(async () => {
        release();
        await delay(20);
      });
      assert.equal(sessionStorage.getItem("fyd_customer_key"), expected.key);
      assert.equal(localStorage.getItem("fyd_customer_key"), expected.key);
      assert.equal(sessionStorage.getItem("fyd_portal_token"), secondToken);
    } finally {
      release();
      globalThis.fetch = forwarded;
      cleanup();
    }
  });
});
