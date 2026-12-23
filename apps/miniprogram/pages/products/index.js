const api = require("../../utils/api");
Page({
  data: { items: [], filtered: [], categories: ["全部"], category: "全部" },
  onLoad() {
    this.load();
  },
  async load() {
    try {
      const d = await api.request("/public/content");
      const items = d.items.filter((i) => i.type === "product");
      this.setData({
        items,
        filtered: items,
        categories: [
          "全部",
          ...new Set(items.map((i) => i.category).filter(Boolean)),
        ],
      });
    } catch (e) {
      api.error(e);
    }
  },
  filter(e) {
    const category = e.currentTarget.dataset.category;
    this.setData({
      category,
      filtered: this.data.items.filter(
        (i) => category === "全部" || i.category === category,
      ),
    });
  },
  detail(e) {
    wx.navigateTo({
      url: "/pages/detail/index?id=" + e.currentTarget.dataset.id,
    });
  },
});
