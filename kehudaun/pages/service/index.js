const api = require("../../utils/api");
Page({
  data: { brand: {} },
  async onLoad() {
    try {
      const d = await api.request("/public/content");
      this.setData({ brand: d.brand });
    } catch (e) {
      api.error(e);
    }
  },
  trace: api.openTrace,
  repair() {
    if (!api.orderToken()) {
      wx.switchTab({ url: "/pages/scan/index" });
      return;
    }
    wx.navigateTo({ url: "/pages/repair/index?token=" + api.orderToken() });
  },
  tickets() {
    if (!api.orderToken()) {
      wx.switchTab({ url: "/pages/scan/index" });
      return;
    }
    wx.navigateTo({ url: "/pages/tickets/index?token=" + api.orderToken() });
  },
  contact: api.contact,
  policy() {
    wx.navigateTo({ url: "/pages/policy/index?type=terms" });
  },
});
