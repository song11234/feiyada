const api = require("../../utils/api");
Page({
  data: { rows: [], token: "" },
  onLoad(o) {
    this.setData({ token: o.token || api.orderToken() });
    this.load();
  },
  async load() {
    try {
      const rows = await api.request(
        "/public/trace/" + this.data.token + "/tickets",
      );
      this.setData({ rows, error: "" });
    } catch (e) {
      this.setData({ error: e.message });
    }
  },
  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },
});
