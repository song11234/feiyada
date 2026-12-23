const api = require("../../utils/api");
Page({
  data: { order: {}, stages: [], tab: "生产记录", token: "", done: 0 },
  async onLoad(o) {
    try {
      let token = o.token;
      if (o.ticket) {
        const d = await api.request("/public/wecom/product/" + encodeURIComponent(o.ticket));
        token = d.token;
      }
      if (o.scene) {
        const d = await api.request(
          "/public/scene/" + decodeURIComponent(o.scene),
        );
        token = d.token;
      }
      if (!token) throw new Error("请先扫描有效的订单二维码");
      this.setData({ token });
      await this.load();
      wx.setStorageSync("fyd_order_token", token);
      if (wx.getStorageSync("fyd_session"))
        api.request("/customer/orders/" + token, "POST", {}).catch(() => {});
    } catch (e) {
      this.setData({ error: e.message });
    }
  },
  async load() {
    const d = await api.request("/public/trace/" + this.data.token);
    this.setData({
      ...d,
      done: d.stages.filter((s) => s.status === "completed").length,
      error: "",
    });
  },
  tab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
  },
  repair() {
    wx.navigateTo({ url: "/pages/repair/index?token=" + this.data.token });
  },
  contact: api.contact,
  preview(e) {
    wx.previewImage({ urls: [e.currentTarget.dataset.url] });
  },
  onPullDownRefresh() {
    this.load()
      .catch(api.error)
      .finally(() => wx.stopPullDownRefresh());
  },
});
