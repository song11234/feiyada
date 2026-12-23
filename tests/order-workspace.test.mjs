process.env.DEBUG_PRINT_LIMIT = "2500";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve, join, dirname, basename } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
const root = resolve("storage/data"),
  fixture = mkdtempSync(join(root, "workspace-test-")),
  origin = "http://127.0.0.1:5194";
test("合并工作区：客户选择、订单筛选与管理操作", async (t) => {
  let log = "";
  const server = spawn(process.execPath, ["server/index.mjs"], {
    cwd: resolve("."),
    env: {
      ...process.env,
      PORT: "5194",
      DATA_DIR: fixture,
      UPLOAD_DIR: join(fixture, "uploads"),
      NODE_ENV: "test",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  t.after(async () => {
    if (server.exitCode === null) {
      const done = new Promise((r) => server.once("close", r));
      server.kill();
      await done;
    }
    if (
      dirname(fixture) === root &&
      basename(fixture).startsWith("workspace-test-")
    )
      rmSync(fixture, { recursive: true, force: true });
  });
  let ready = false;
  for (let i = 0; i < 400; i++) {
    try {
      if ((await fetch(origin + "/api/health")).ok) {
        ready = true;
        break;
      }
    } catch {}
    if (server.exitCode !== null) throw new Error(log);
    await delay(100);
  }
  assert.ok(ready, log || "服务未能在40秒内启动");
  const originalFetch = globalThis.fetch;
  let cookie = "";
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input).startsWith("/") ? origin + input : input;
    const headers = new Headers(options.headers);
    if (cookie && !headers.has("Authorization")) headers.set("Cookie", cookie);
    const r = await originalFetch(url, { ...options, headers });
    const c = r.headers.get("set-cookie");
    if (c) cookie = c.split(";")[0];
    return r;
  };
  async function api(path, body, method = body ? "POST" : "GET") {
    const r = await fetch("/api" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = r.headers.get("content-type")?.includes("json")
      ? await r.json()
      : await r.text();
    assert.ok(r.ok, JSON.stringify(data));
    return data;
  }
  const login = await api("/auth/login", {
    username: "admin",
    password: "FydDemo!2026",
  });
  const a = await api("/clients", {
      name: "陈先生",
      phone: "13800000111",
      groupName: "陈先生门窗服务群",
    }),
    b = await api("/clients", {
      name: "赵女士",
      phone: "13900000222",
      groupName: "赵女士交付群",
    }),
    empty = await api("/clients", {
      name: "空单客户",
      phone: "13700000333",
      groupName: "待录单群",
    });
  const order = (c, code, status, base) => ({
    clientId: c.id,
    code,
    owner: c.name,
    phone: c.phone,
    address: "测试安装地址",
    product: "验收" + code,
    base,
    status,
  });
  const a1 = await api("/orders", order(a, "MERGE-A1", "生产中", "佛山基地")),
    a2 = await api("/orders", order(a, "MERGE-A2", "已交付", "湖北基地")),
    b1 = await api("/orders", order(b, "MERGE-B1", "生产中", "佛山基地"));
  const fixtureDb = new DatabaseSync(join(fixture, "platform.sqlite"));
  fixtureDb
    .prepare("UPDATE orders SET created=? WHERE id=?")
    .run("2026-12-01T04:00:00Z", a1.id);
  fixtureDb
    .prepare("UPDATE orders SET created=? WHERE id=?")
    .run("2026-12-03T04:00:00Z", a2.id);
  fixtureDb.close();
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: origin + "/admin/media?customer=" + a.id,
    pretendToBeVisual: true,
  });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.Node = dom.window.Node;
  globalThis.location = dom.window.location;
  globalThis.history = dom.window.history;
  globalThis.localStorage = dom.window.localStorage;
  globalThis.sessionStorage = dom.window.sessionStorage;
  globalThis.addEventListener = window.addEventListener.bind(window);
  globalThis.removeEventListener = window.removeEventListener.bind(window);
  Object.defineProperty(globalThis, "navigator", {
    value: dom.window.navigator,
    configurable: true,
  });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.scrollTo = () => {};
  HTMLElement.prototype.scrollIntoView = function () {};
  const out = join(fixture, "admin.mjs");
  await build({
    entryPoints: [resolve("houtaiduan/src/main.tsx")],
    outfile: out,
    bundle: true,
    format: "esm",
    platform: "node",
    jsx: "automatic",
    external: ["react", "react-dom", "lucide-react"],
    plugins: [
      {
        name: "ignore-css",
        setup(b) {
          b.onLoad({ filter: /\.css$/ }, () => ({
            contents: "",
            loader: "js",
          }));
        },
      },
    ],
  });
  const React = await import("react");
  const { render, screen, waitFor, within, cleanup } =
    await import("@testing-library/react");
  const { default: userEvent } = await import("@testing-library/user-event");
  const user = userEvent.setup({ document: dom.window.document });
  const { AdminApp } = await import(pathToFileURL(out).href);
  t.after(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    dom.window.close();
  });
  let path = "/admin/media";
  function Harness() {
    const [p, setP] = React.useState(path);
    return React.createElement(AdminApp, {
      path: p,
      nav: (next) => {
        history.pushState({}, "", next);
        setP(next.split("?")[0]);
      },
    });
  }
  render(React.createElement(Harness));
  const right = () =>
    within(screen.getByRole("region", { name: "所选客户订单" }));
  await t.test(
    "侧栏只保留一个入口，选客户只显示名下订单，名单支持查群",
    async () => {
      await screen.findByRole("heading", { name: "订单与溯源", exact: true });
      await right().findByRole("button", { name: /MERGE-A1/ });
      assert.equal(
        screen.queryByRole("button", { name: "订单管理", exact: true }),
        null,
      );
      assert.equal(
        screen.queryByRole("button", { name: "生产溯源", exact: true }),
        null,
      );
      assert.ok(right().getByRole("button", { name: /MERGE-A2/ }));
      assert.equal(right().queryByText("MERGE-B1"), null);
      await user.type(screen.getByLabelText("搜索客户名单"), "赵女士交付群");
      assert.ok(screen.getByRole("button", { name: "选择客户 赵女士" }));
      assert.equal(
        screen.queryByRole("button", { name: "选择客户 陈先生" }),
        null,
      );
      await user.click(screen.getByRole("button", { name: "选择客户 赵女士" }));
      await right().findByRole("button", { name: /MERGE-B1/ });
      assert.equal(right().queryByText("MERGE-A1"), null);
      await user.click(screen.getByRole("button", { name: "清空客户搜索" }));
      await user.click(screen.getByRole("button", { name: "选择客户 陈先生" }));
      await right().findByRole("button", { name: /MERGE-A1/ });
    },
  );
  await t.test(
    "状态、基地、日期及关键词筛选和CSV导出使用同一范围",
    async () => {
      await user.selectOptions(screen.getByLabelText("订单状态"), "已交付");
      assert.ok(right().getByRole("button", { name: /MERGE-A2/ }));
      assert.equal(right().queryByText("MERGE-A1"), null);
      await user.click(screen.getByRole("button", { name: "重置筛选" }));
      await user.click(screen.getByRole("button", { name: /^筛选/ }));
      await user.selectOptions(screen.getByLabelText("生产基地"), "佛山基地");
      await user.type(screen.getByLabelText("建单开始日期"), "2026-12-01");
      await user.type(screen.getByLabelText("建单结束日期"), "2026-12-01");
      await user.click(screen.getByRole("button", { name: /^筛选/ }));
      assert.equal(screen.queryByLabelText("生产基地"), null);
      assert.ok(screen.getByRole("button", { name: "移除基地筛选 佛山基地" }));
      assert.ok(screen.getByRole("button", { name: "移除日期筛选" }));
      const exportLink = screen.getByRole("link", { name: "导出当前结果" });
      assert.equal(exportLink.getAttribute("aria-disabled"), "false");
      const csv = await api(
        exportLink.getAttribute("href").replace("/api", ""),
      );
      assert.ok(csv.includes("MERGE-A1"));
      assert.ok(!csv.includes("MERGE-A2"));
      assert.ok(!csv.includes("MERGE-B1"));
      await user.clear(screen.getByLabelText("搜索当前订单"));
      await user.type(screen.getByLabelText("搜索当前订单"), "不存在的产品");
      await right().findByRole("heading", { name: "没有符合条件的订单" });
      assert.equal(
        screen
          .getByRole("link", { name: "导出当前结果" })
          .getAttribute("aria-disabled"),
        "true",
      );
      await user.click(screen.getAllByRole("button", { name: "重置筛选" })[0]);
      await user.click(screen.getByRole("button", { name: /^筛选/ }));
      await user.type(screen.getByLabelText("建单开始日期"), "2026-12-03");
      await user.type(screen.getByLabelText("建单结束日期"), "2026-12-01");
      assert.ok(screen.getByRole("alert"));
      assert.equal(
        screen
          .getByRole("link", { name: "导出当前结果" })
          .getAttribute("aria-disabled"),
        "true",
      );
      await user.click(screen.getByRole("button", { name: "重置筛选" }));
    },
  );
  await t.test(
    "客户列表上下文保留，订单详情工序、编辑与归档仍可用",
    async () => {
      await user.click(right().getByRole("button", { name: /MERGE-A1/ }));
      await screen.findByRole("dialog", { name: "MERGE-A1" });
      assert.ok(screen.getByRole("heading", { name: "下料", exact: true }));
      await user.click(
        screen.getByRole("button", { name: "编辑档案", exact: true }),
      );
      const product = screen.getByLabelText("产品系列");
      await user.clear(product);
      await user.type(product, "更新后的产品配置");
      await user.click(
        screen.getByRole("button", { name: "保存档案", exact: true }),
      );
      await waitFor(() =>
        assert.equal(screen.getAllByRole("dialog").length, 1),
      );
      await user.click(
        screen.getAllByRole("button", { name: "关闭", exact: true })[0],
      );
      await right().findByText("更新后的产品配置");
      assert.equal(
        screen
          .getByRole("button", { name: "选择客户 陈先生" })
          .getAttribute("aria-pressed"),
        "true",
      );
      const row = right()
        .getByRole("button", { name: /MERGE-A1/ })
        .closest("tr");
      await user.click(
        within(row).getByRole("button", { name: "归档", exact: true }),
      );
      await user.click(
        screen.getByRole("button", { name: "确认归档", exact: true }),
      );
      await waitFor(() => assert.ok(!screen.queryByRole("dialog")));
      await user.selectOptions(screen.getByLabelText("订单状态"), "已归档");
      await right().findByText("已归档", { selector: ".workspace-status" });
      assert.ok(right().getByRole("button", { name: /MERGE-A1/ }));
      await user.click(screen.getByRole("button", { name: "重置筛选" }));
    },
  );
  await t.test(
    "页面顶栏打印先选客户，独立于订单筛选并支持无订单客户",
    async () => {
      await user.type(screen.getByLabelText("搜索当前订单"), "不会匹配的订单");
      const print = screen.getByRole("button", {
        name: "打印客户码",
        exact: true,
      });
      assert.ok(document.getElementById("admin-page-actions").contains(print));
      await user.click(print);
      const printDialog = await screen.findByRole("dialog", {
        name: "打印客户码",
      });
      const printHeader = printDialog.querySelector(":scope > header");
      assert.ok(
        printHeader.contains(
          screen.getByRole("button", { name: "关闭", exact: true }),
        ),
      );
      assert.ok(
        printHeader.contains(
          screen.getByRole("button", { name: "预览 0 份客户码" }),
        ),
      );
      assert.equal(printDialog.querySelector(".code-printer-footer"), null);
      assert.ok(screen.getByRole("region", { name: "客户选择内容" }));
      await screen.findByRole("checkbox", { name: "打印 陈先生" });
      assert.equal(
        screen.getByRole("button", { name: "预览 0 份客户码" }).disabled,
        true,
      );
      await user.click(screen.getByRole("checkbox", { name: "打印 陈先生" }));
      await user.type(screen.getByLabelText("搜索待打印客户"), "待录单群");
      await screen.findByRole("checkbox", { name: "打印 空单客户" });
      await user.click(screen.getByRole("checkbox", { name: "打印 空单客户" }));
      assert.ok(screen.getByRole("button", { name: "预览 2 份客户码" }));
      await user.clear(screen.getByLabelText("搜索待打印客户"));
      assert.equal(
        screen.getByRole("checkbox", { name: "打印 陈先生" }).checked,
        true,
      );
      await user.click(screen.getByRole("button", { name: "预览 2 份客户码" }));
      await screen.findByRole("button", { name: "打印 2 份客户码" });
      assert.ok(
        printHeader.contains(
          screen.getByRole("button", { name: "打印 2 份客户码" }),
        ),
      );
      assert.ok(
        printHeader.contains(
          screen.getByRole("button", { name: "返回选择客户" }),
        ),
      );
      assert.ok(
        printHeader.contains(
          screen.getByRole("button", { name: "关闭", exact: true }),
        ),
      );
      const scrollContent = screen.getByRole("region", {
        name: "客户码预览内容",
      });
      scrollContent.scrollTop = 500;
      let printCalls = 0;
      const previousPrint = window.print;
      window.print = () => {
        printCalls++;
      };
      try {
        await user.click(
          screen.getByRole("button", { name: "打印 2 份客户码" }),
        );
        assert.equal(printCalls, 1);
      } finally {
        window.print = previousPrint;
      }

      assert.equal(document.querySelectorAll(".customer-code-label").length, 2);
      assert.ok(screen.getByAltText("空单客户的客户码"));
      assert.equal(screen.queryByAltText("赵女士的客户码"), null);
      await user.click(screen.getByRole("button", { name: "返回选择客户" }));
      assert.equal(
        screen.getByRole("region", { name: "客户选择内容" }).scrollTop,
        0,
      );
      assert.ok(
        printHeader.contains(
          screen.getByRole("button", { name: "预览 2 份客户码" }),
        ),
      );

      assert.equal(
        screen.getByRole("checkbox", { name: "打印 陈先生" }).checked,
        true,
      );
      await user.click(screen.getByRole("button", { name: "清空选择" }));
      assert.equal(
        screen.getByRole("button", { name: "预览 0 份客户码" }).disabled,
        true,
      );
      await user.click(
        screen.getAllByRole("button", { name: "关闭", exact: true })[0],
      );
      assert.equal(
        screen.getByLabelText("搜索当前订单").value,
        "不会匹配的订单",
      );
      await user.click(screen.getByRole("button", { name: "重置筛选" }));
    },
  );
  await t.test("没有订单的客户可以直接建单，客户自动带入", async () => {
    await user.click(screen.getByRole("button", { name: "选择客户 空单客户" }));
    await right().findByRole("heading", { name: "该客户暂未录入订单" });
    await user.click(screen.getByRole("button", { name: "为该客户新建订单" }));
    await screen.findByRole("dialog", { name: "新建订单档案" });
    await waitFor(() =>
      assert.equal(screen.getByLabelText("所属客户").value, empty.id),
    );
    await waitFor(() =>
      assert.equal(screen.getByLabelText("客户称呼").value, "空单客户"),
    );
    await user.type(screen.getByLabelText("产品系列"), "空单客户首笔订单");
    await user.click(screen.getByRole("button", { name: "保存档案" }));
    await waitFor(() => assert.ok(!screen.queryByRole("dialog")));
    await right().findByText("空单客户首笔订单");
    assert.equal(
      screen
        .getByRole("button", { name: "选择客户 空单客户" })
        .getAttribute("aria-pressed"),
      "true",
    );
  });
  await t.test(
    "移除全部客户，旧会话选择与老订单管理路由回退到具体客户",
    async () => {
      assert.equal(screen.queryByRole("button", { name: /^全部客户/ }), null);
      assert.equal(document.querySelectorAll(".all-customers").length, 0);
      cleanup();
      sessionStorage.setItem(
        "fyd_order_workspace_customer_" + login.user.id,
        "__all__",
      );
      history.replaceState({}, "", "/admin/orders");
      render(
        React.createElement(AdminApp, { path: "/admin/orders", nav: () => {} }),
      );
      await screen.findByRole("heading", { name: "订单与溯源", exact: true });
      await waitFor(() =>
        assert.ok(
          document.querySelector('.order-customer-option[aria-pressed="true"]'),
        ),
      );
      assert.notEqual(
        document.querySelector(".workspace-customer-name h2").textContent,
        "全部客户",
      );
      const id = sessionStorage.getItem(
        "fyd_order_workspace_customer_" + login.user.id,
      );
      const csv = await api("/export/orders?customer=" + id);
      const expected = await api("/orders");
      for (const o of expected.filter((o) => o.clientId !== id))
        assert.ok(!csv.includes(o.code));
      await user.click(screen.getByRole("button", { name: "选择客户 陈先生" }));
      await right().findByRole("button", { name: /MERGE-A1/ });
    },
  );
  await t.test(
    "客户名单可直接新增，保存后清空筛选并自动选中继续建单",
    async () => {
      cleanup();
      history.replaceState({}, "", "/admin/media");
      render(React.createElement(Harness));
      await screen.findByRole("button", { name: "新增客户", exact: true });
      await user.type(screen.getByLabelText("搜索客户名单"), "陈先生");
      await user.selectOptions(screen.getByLabelText("订单状态"), "已归档");
      await user.click(
        screen.getByRole("button", { name: "新增客户", exact: true }),
      );
      await screen.findByRole("dialog", { name: "新建客户档案" });
      await user.type(screen.getByLabelText("客户称呼"), "现场新增客户");
      await user.type(screen.getByLabelText("联系电话"), "13600000444");
      await user.type(
        screen.getByLabelText("客户微信群名称"),
        "现场新增门窗服务群",
      );
      await user.click(
        screen.getByRole("button", { name: "保存资料", exact: true }),
      );
      await waitFor(() => assert.ok(!screen.queryByRole("dialog")));
      await screen.findByRole("button", { name: "选择客户 现场新增客户" });
      await waitFor(() =>
        assert.equal(
          screen
            .getByRole("button", { name: "选择客户 现场新增客户" })
            .getAttribute("aria-pressed"),
          "true",
        ),
      );
      await right().findByRole("heading", { name: "该客户暂未录入订单" });
      assert.equal(screen.getByLabelText("搜索客户名单").value, "");
      assert.equal(screen.getByLabelText("订单状态").value, "");
      assert.ok(right().getByLabelText("微信群：现场新增门窗服务群"));
      await user.click(
        screen.getByRole("button", { name: "为该客户新建订单" }),
      );
      await screen.findByRole("dialog", { name: "新建订单档案" });
      await waitFor(() =>
        assert.equal(screen.getByLabelText("客户称呼").value, "现场新增客户"),
      );
      assert.equal(screen.getByLabelText("联系手机").value, "13600000444");
      await user.type(screen.getByLabelText("产品系列"), "现场录入首笔订单");
      await user.click(screen.getByRole("button", { name: "保存档案" }));
      await waitFor(() => assert.ok(!screen.queryByRole("dialog")));
      await right().findByText("现场录入首笔订单");
      assert.equal(
        screen
          .getByRole("button", { name: "选择客户 现场新增客户" })
          .getAttribute("aria-pressed"),
        "true",
      );
    },
  );
  await t.test(
    "所有后台板块移除重复标题区，操作迁到顶栏且切换时不残留",
    async () => {
      for (const title of [
        "工作台",
        "品牌与内容",
        "客服会话",
        "内部售后",
        "客户管理",
        "数据统计",
        "账号与权限",
        "平台设置",
      ]) {
        await user.click(
          screen.getByRole("button", { name: title, exact: true }),
        );
        const heading = await screen.findByRole("heading", {
          name: title,
          exact: true,
        });
        assert.ok(heading.closest(".admin-page-heading-copy"));
        assert.equal(
          document.querySelectorAll(".admin-main .page-heading").length,
          0,
        );
        assert.equal(
          document.querySelector(".breadcrumb strong").textContent,
          title,
        );
        if (title === "平台设置")
          await waitFor(() =>
            assert.equal(
              document.getElementById("admin-page-actions").children.length,
              0,
            ),
          );
        else
          await waitFor(() =>
            assert.ok(
              document.querySelector(
                "#admin-page-actions .compact-admin-actions",
              ),
            ),
          );
        if (title === "品牌与内容")
          assert.ok(
            within(document.getElementById("admin-page-actions")).getByRole(
              "button",
              { name: "新增内容", exact: true },
            ),
          );
        if (title === "客户管理")
          assert.ok(
            within(document.getElementById("admin-page-actions")).getByRole(
              "button",
              { name: "新建客户", exact: true },
            ),
          );
        if (title === "账号与权限")
          assert.ok(
            within(document.getElementById("admin-page-actions")).getByRole(
              "button",
              { name: "添加账号", exact: true },
            ),
          );
      }
      await user.click(
        screen.getByRole("button", { name: "订单与溯源", exact: true }),
      );
      await screen.findByRole("button", { name: "新增客户", exact: true });
      assert.ok(
        document
          .getElementById("admin-page-actions")
          .contains(
            screen.getByRole("button", { name: "打印客户码", exact: true }),
          ),
      );
    },
  );
  await t.test(
    "删除集中于当前客户标题栏，随选择切换，取消不修改且确认后切换客户",
    async () => {
      await user.click(
        screen.getByRole("button", { name: "选择客户 现场新增客户" }),
      );
      await right().findByText("现场录入首笔订单");
      assert.equal(
        document.querySelectorAll(
          ".order-customer-sidebar .client-delete-trigger",
        ).length,
        0,
      );
      assert.equal(
        within(
          screen.getByRole("complementary", { name: "客户选择" }),
        ).queryAllByRole("button", { name: /^删除客户 / }).length,
        0,
      );
      const heading = right()
        .getByRole("button", { name: "删除客户 现场新增客户" })
        .closest(".workspace-customer-heading");
      assert.ok(
        heading.contains(
          screen.getByRole("button", { name: "为该客户新建订单" }),
        ),
      );
      await user.click(screen.getByRole("button", { name: "选择客户 陈先生" }));
      assert.equal(
        screen.queryByRole("button", { name: "删除客户 现场新增客户" }),
        null,
      );
      assert.ok(right().getByRole("button", { name: "删除客户 陈先生" }));
      await user.click(
        screen.getByRole("button", { name: "选择客户 现场新增客户" }),
      );
      await user.click(
        screen.getByRole("button", { name: "删除客户 现场新增客户" }),
      );
      const dialog = await screen.findByRole("dialog", { name: "删除客户" });
      assert.ok(
        within(dialog).getByRole("heading", {
          name: "确认删除「现场新增客户」？",
        }),
      );

      assert.ok(
        within(dialog).getByText(/历史订单、工序视频图片、聊天及售后记录保留/),
      );
      await user.click(
        within(dialog).getByRole("button", { name: "取消", exact: true }),
      );
      assert.ok(screen.getByRole("button", { name: "选择客户 现场新增客户" }));
      await user.click(
        screen.getByRole("button", { name: "删除客户 现场新增客户" }),
      );
      await user.click(
        screen.getByRole("button", { name: "确认删除客户", exact: true }),
      );
      await waitFor(() =>
        assert.ok(
          !screen.queryByRole("button", { name: "选择客户 现场新增客户" }),
        ),
      );
      await waitFor(() => assert.ok(!screen.queryByRole("dialog")));
      await waitFor(() =>
        assert.ok(
          document.querySelector('.order-customer-option[aria-pressed="true"]'),
        ),
      );
      assert.notEqual(
        document.querySelector(".workspace-customer-name h2").textContent,
        "现场新增客户",
      );
      assert.ok(
        !document
          .querySelector(".workspace-order-list")
          .textContent.includes("现场录入首笔订单"),
      );
    },
  );
  await t.test(
    "客户管理也提供删除入口，删除后不会出现在打印候选中",
    async () => {
      const candidate = await api("/clients", {
        name: "客户管理删除样例",
        phone: "13500000777",
      });
      await user.click(
        screen.getByRole("button", { name: "客户管理", exact: true }),
      );
      await user.click(
        await screen.findByRole("button", {
          name: "删除客户 客户管理删除样例",
        }),
      );
      await user.click(
        screen.getByRole("button", { name: "确认删除客户", exact: true }),
      );
      await waitFor(() =>
        assert.ok(
          !screen.queryByRole("button", { name: "删除客户 客户管理删除样例" }),
        ),
      );
      await user.click(
        screen.getByRole("button", { name: "订单与溯源", exact: true }),
      );
      await user.click(
        await screen.findByRole("button", { name: "打印客户码", exact: true }),
      );
      await screen.findByRole("checkbox", { name: "打印 陈先生" });
      assert.ok(
        !screen.queryByRole("checkbox", { name: "打印 客户管理删除样例" }),
      );
      assert.ok(!screen.queryByRole("checkbox", { name: "打印 现场新增客户" }));
      await user.click(
        screen.getAllByRole("button", { name: "关闭", exact: true })[0],
      );
    },
  );
  await t.test("车间账号可查订单与工序，不显示新建导出归档控件", async () => {
    cleanup();
    await api("/auth/logout", {});
    await api("/auth/login", {
      username: "workshop",
      password: "FydDemo!2026",
    });
    history.replaceState({}, "", "/admin/media");
    render(
      React.createElement(AdminApp, { path: "/admin/media", nav: () => {} }),
    );
    await screen.findByRole("heading", { name: "订单与溯源", exact: true });
    await screen.findByRole("button", { name: "选择客户 陈先生" });
    assert.ok(screen.getByRole("button", { name: "选择客户 空单客户" }));
    assert.equal(screen.queryByRole("link", { name: "导出当前结果" }), null);
    assert.equal(screen.queryByRole("button", { name: "打印客户码" }), null);
    assert.ok(!screen.queryByRole("button", { name: "新增客户", exact: true }));
    assert.equal(
      screen.queryAllByRole("button", { name: /^删除客户 / }).length,
      0,
    );
    assert.equal(
      screen.queryByRole("button", { name: /为该客户新建订单|^新建订单$/ }),
      null,
    );
    assert.equal(
      screen.queryByRole("button", { name: "归档", exact: true }),
      null,
    );
    await user.click(screen.getByRole("button", { name: "选择客户 陈先生" }));
    await user.click(right().getByRole("button", { name: /MERGE-A1/ }));
    await screen.findByRole("dialog", { name: "MERGE-A1" });
    assert.equal(screen.queryByRole("button", { name: "编辑档案" }), null);
    assert.ok(screen.getAllByText("上传视频 / 图片").length > 0);
    const forbidden = await fetch("/api/export/orders");
    assert.equal(forbidden.status, 403);
  });
  await t.test(
    "售后账号可查看合并工作区，不提供生产修改和管理操作",
    async () => {
      cleanup();
      await api("/auth/logout", {});
      await api("/auth/login", {
        username: "service",
        password: "FydDemo!2026",
      });
      history.replaceState({}, "", "/admin/media");
      render(
        React.createElement(AdminApp, { path: "/admin/media", nav: () => {} }),
      );
      await screen.findByRole("heading", { name: "订单与溯源", exact: true });
      await screen.findByRole("button", { name: "选择客户 陈先生" });
      assert.equal(screen.queryByRole("link", { name: "导出当前结果" }), null);
      assert.equal(screen.queryByRole("button", { name: "打印客户码" }), null);
      await user.click(screen.getByRole("button", { name: "选择客户 陈先生" }));
      await user.click(right().getByRole("button", { name: /MERGE-A1/ }));
      await screen.findByRole("dialog", { name: "MERGE-A1" });
      assert.equal(screen.queryByRole("button", { name: "编辑档案" }), null);
      assert.equal(screen.queryByText("上传视频 / 图片"), null);
      assert.equal((await fetch("/api/export/orders")).status, 403);
    },
  );
  await t.test("导出接口拒绝无效日期与倒置区间，空结果只导出表头", async () => {
    const fresh = await originalFetch(origin + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "FydDemo!2026" }),
    }).then((r) => r.json());
    const headers = { Authorization: "Bearer " + fresh.token };
    for (const query of [
      "dateFrom=2026-99-99",
      "dateFrom=2026-12-03&dateTo=2026-12-01",
      "dateFrom=not-a-date",
    ])
      assert.equal(
        (
          await originalFetch(origin + "/api/export/orders?" + query, {
            headers,
          })
        ).status,
        400,
      );
    const csv = await originalFetch(
      origin + "/api/export/orders?q=no-such-order",
      { headers },
    ).then((r) => r.text());
    assert.equal(csv.trim().split("\r\n").length, 1);
  });
  await t.test(
    "客户码生成接口按客户ID去重，支持无订单客户并拒绝越权及无效客户",
    async () => {
      const auth = await originalFetch(origin + "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "admin", password: "FydDemo!2026" }),
      }).then((r) => r.json());
      const headers = {
        "Content-Type": "application/json",
        Authorization: "Bearer " + auth.token,
      };
      const response = await originalFetch(origin + "/api/client-qr-batch", {
        method: "POST",
        headers,
        body: JSON.stringify({ ids: [a.id, a.id, b.id] }),
      });
      assert.equal(response.status, 200);
      const rows = await response.json();
      assert.equal(rows.length, 2);
      assert.ok(rows.find((r) => r.customerName === "陈先生"));
      assert.ok(rows.find((r) => r.customerName === "赵女士"));
      for (const ids of [[], ["missing-customer"], Array(101).fill(a.id)]) {
        const r = await originalFetch(origin + "/api/client-qr-batch", {
          method: "POST",
          headers,
          body: JSON.stringify({ ids }),
        });
        assert.ok([400, 404].includes(r.status));
      }
      const serviceAuth = await originalFetch(origin + "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "service", password: "FydDemo!2026" }),
      }).then((r) => r.json());
      assert.equal(
        (
          await originalFetch(origin + "/api/client-qr-batch", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + serviceAuth.token,
            },
            body: JSON.stringify({ ids: [a.id] }),
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await originalFetch(origin + "/api/client-qr-batch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: [a.id] }),
          })
        ).status,
        401,
      );
    },
  );
  await t.test(
    "删除最后一位客户后显示空名单，新增入口保留，打印为空",
    async () => {
      cleanup();
      await api("/auth/logout", {});
      await api("/auth/login", { username: "admin", password: "FydDemo!2026" });
      for (const c of await api("/clients"))
        await api("/clients/" + c.id, { confirm: true }, "DELETE");
      history.replaceState({}, "", "/admin/media");
      render(
        React.createElement(AdminApp, { path: "/admin/media", nav: () => {} }),
      );
      await screen.findByText("暂无可查看的客户");
      assert.ok(screen.getByRole("button", { name: "新增客户", exact: true }));
      assert.equal(
        document.querySelectorAll(".order-customer-option").length,
        0,
      );
      await right().findByRole("heading", { name: "暂无订单档案" });
      await user.click(
        screen.getByRole("button", { name: "打印客户码", exact: true }),
      );
      await screen.findByText("请先在客户名单中新增客户");
      assert.equal(
        screen.getByRole("button", { name: "预览 0 份客户码" }).disabled,
        true,
      );
    },
  );
});
