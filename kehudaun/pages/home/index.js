const api = require("../../utils/api");
Page({
  data: { brand: {}, products: [], cases: [], banner: null, hero: "" },
  onLoad() {
    this.load();
  },
  async load() {
    try {
      const d = await api.request("/public/content");
      this.setData({
        brand: d.brand,
        products: d.items.filter((i) => i.type === "product").slice(0, 2),
        cases: d.items.filter((i) => i.type === "case").slice(0, 1),
        banner: d.items.find((i) => i.type === "banner") || null,
        hero: api.apiOrigin + "/assets/living.jpg",
        logo: api.apiOrigin + "/assets/logo.jpg",
        error: "",
      });
    } catch (e) {
      this.setData({ error: e.message });
    }
  },
  openProducts() {
    wx.switchTab({ url: "/pages/products/index" });
  },
  openCases() {
    wx.navigateTo({ url: "/pages/cases/index" });
  },
  openScan() {
    wx.switchTab({ url: "/pages/scan/index" });
  },
  openService() {
    wx.switchTab({ url: "/pages/service/index" });
  },
  detail(e) {
    wx.navigateTo({
      url: "/pages/detail/index?id=" + e.currentTarget.dataset.id,
    });
  },
  openBrand() {
    wx.navigateTo({ url: "/pages/brand/index" });
  },
  contact: api.contact,
  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },
});
