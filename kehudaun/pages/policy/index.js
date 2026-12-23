const api = require("../../utils/api");
Page({
  data: { text: "", title: "" },
  async onLoad(o) {
    const type = o.type === "privacy" ? "privacy" : "terms";
    const title = type === "privacy" ? "隐私协议" : "服务条款";
    wx.setNavigationBarTitle({ title });
    try {
      const { brand } = await api.request("/public/content");
      this.setData({ text: brand[type], title });
    } catch (e) {
      api.error(e);
    }
  },
});
