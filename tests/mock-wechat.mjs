const originalFetch = globalThis.fetch;
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0u0AAAAASUVORK5CYII=",
  "base64",
);
globalThis.fetch = async (url, options) => {
  const parsed = new URL(url);
  if (parsed.hostname !== "api.weixin.qq.com")
    return originalFetch(url, options);
  if (parsed.pathname === "/cgi-bin/token")
    return Response.json({ access_token: "test-only-token", expires_in: 7200 });
  if (parsed.pathname === "/wxa/getwxacodeunlimit") {
    const data = JSON.parse(options.body);
    if (data.page !== "pages/trace/index" || !/^[a-f0-9]{32}$/.test(data.scene))
      return Response.json({ errcode: 400 });
    return new Response(png, { headers: { "Content-Type": "image/png" } });
  }
  throw new Error("测试不允许访问其他微信接口");
};
