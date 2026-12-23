App({
  globalData: {},
  onLaunch() {
    this.globalData.orderToken = wx.getStorageSync("fyd_order_token") || "";
    this.globalData.session = wx.getStorageSync("fyd_session") || "";
  },
});
