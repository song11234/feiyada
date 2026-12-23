const api = require("../../utils/api");
Page({
  data: { loggedIn: false, orders: [] },
  onShow() {
    this.setData({ loggedIn: !!wx.getStorageSync("fyd_session") });
    this.load();
  },
  async load() {
    if (!wx.getStorageSync("fyd_session")) return;
    try {
      this.setData({ orders: await api.request("/customer/orders") });
    } catch (e) {
      if (e.message.includes("登录")) {
        wx.removeStorageSync("fyd_session");
        this.setData({ loggedIn: false });
      }
    }
  },
  login() {
    wx.login({
      success: async (r) => {
        try {
          const d = await api.request("/auth/wechat", "POST", { code: r.code });
          wx.setStorageSync("fyd_session", d.token);
          if (api.orderToken())
            await api.request(
              "/customer/orders/" + api.orderToken(),
              "POST",
              {},
            );
          this.setData({ loggedIn: true });
          this.load();
          wx.showToast({ title: "登录成功", icon: "success" });
        } catch (e) {
          api.error(e);
        }
      },
    });
  },
  logout() {
    wx.removeStorageSync("fyd_session");
    this.setData({ loggedIn: false, orders: [] });
  },
  trace: api.openTrace,
  open(e) {
    wx.navigateTo({
      url: "/pages/trace/index?token=" + e.currentTarget.dataset.token,
    });
  },
  service() {
    wx.switchTab({ url: "/pages/service/index" });
  },
  contact: api.contact,
  policy(e) {
    wx.navigateTo({
      url: "/pages/policy/index?type=" + e.currentTarget.dataset.type,
    });
  },
});
