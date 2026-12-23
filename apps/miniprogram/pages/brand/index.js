const api = require("../../utils/api");
Page({
  data: { brand: {}, items: [] },
  async onLoad() {
    try {
      const d = await api.request("/public/content");
      this.setData({
        brand: d.brand,
        items: d.items.filter((i) => i.type === "brand"),
        logo: api.apiOrigin + "/assets/logo.jpg",
      });
    } catch (e) {
      this.setData({ error: e.message });
    }
  },
  detail(e) {
    wx.navigateTo({
      url: "/pages/detail/index?id=" + e.currentTarget.dataset.id,
    });
  },
});
