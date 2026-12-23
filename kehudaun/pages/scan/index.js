const api = require("../../utils/api");
Page({
  data: { value: "", hasOrder: false },
  onShow() {
    this.setData({ hasOrder: !!api.orderToken() });
  },
  input(e) {
    this.setData({ value: e.detail.value });
  },
  scan() {
    wx.scanCode({
      onlyFromCamera: false,
      success: (r) => {
        if (r.path && r.path.startsWith("pages/trace/index")) {
          wx.navigateTo({ url: "/" + r.path });
          return;
        }
        this.openValue(r.result || "");
      },
      fail: (e) => {
        if (!e.errMsg.includes("cancel"))
          api.error(new Error("无法识别二维码，请扫描厂家提供的专属码"));
      },
    });
  },
  openValue(value) {
    const match = value.match(/(?:token=|trace\/)([a-f0-9]{48})/);
    const token = match ? match[1] : value.trim();
    if (!/^[a-f0-9]{48}$/.test(token)) {
      api.error(new Error("请使用有效订单溯源链接或访问凭证"));
      return;
    }
    wx.navigateTo({ url: "/pages/trace/index?token=" + token });
  },
  query() {
    this.openValue(this.data.value);
  },
  openTrace: api.openTrace,
  async demo() {
    try {
      const d = await api.request("/public/demo");
      if (!d.token) throw new Error("暂无样板订单");
      wx.navigateTo({ url: "/pages/trace/index?token=" + d.token });
    } catch (e) {
      api.error(e);
    }
  },
});
