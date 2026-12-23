const api = require("../../utils/api");
Page({
  data: { item: {} },
  async onLoad(o) {
    try {
      const d = await api.request("/public/content");
      const item = d.items.find((i) => i.id === o.id);
      if (!item) throw new Error("该内容暂未上架");
      this.setData({ item });
      wx.setNavigationBarTitle({ title: item.title });
    } catch (e) {
      this.setData({ error: e.message });
    }
  },
  contact: api.contact,
});
