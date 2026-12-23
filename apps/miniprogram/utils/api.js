const { apiOrigin } = require("../config");
function absolute(v) {
  if (
    typeof v === "string" &&
    (v.startsWith("/assets/") || v.startsWith("/api/"))
  )
    return apiOrigin + v;
  if (Array.isArray(v)) return v.map(absolute);
  if (v && typeof v === "object") {
    const o = {};
    Object.keys(v).forEach((k) => (o[k] = absolute(v[k])));
    if (o.mime) o.isVideo = o.mime.startsWith("video");
    return o;
  }
  return v;
}
function request(path, method = "GET", data) {
  return new Promise((resolve, reject) =>
    wx.request({
      url: apiOrigin + "/api" + path,
      method,
      data,
      header: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + (wx.getStorageSync("fyd_session") || ""),
      },
      success(r) {
        if (r.statusCode >= 200 && r.statusCode < 300)
          resolve(absolute(r.data));
        else reject(new Error(r.data.error || "请求失败，请重试"));
      },
      fail() {
        reject(new Error("无法连接平台，请检查网络及服务域名配置"));
      },
    }),
  );
}
function upload(path, file) {
  return new Promise((resolve, reject) =>
    wx.uploadFile({
      url: apiOrigin + "/api" + path,
      filePath: file.tempFilePath,
      name: "file",
      header: {
        Authorization: "Bearer " + (wx.getStorageSync("fyd_session") || ""),
      },
      success(r) {
        let data;
        try {
          data = JSON.parse(r.data);
        } catch {
          reject(new Error("附件上传失败"));
          return;
        }
        if (r.statusCode >= 200 && r.statusCode < 300) resolve(data);
        else reject(new Error(data.error || "附件上传失败"));
      },
      fail() {
        reject(new Error("附件上传失败，请检查网络"));
      },
    }),
  );
}
function error(e) {
  wx.showToast({
    title: e.message || "操作失败",
    icon: "none",
    duration: 3000,
  });
}
function orderToken() {
  return wx.getStorageSync("fyd_order_token") || "";
}
function openTrace() {
  const token = orderToken();
  if (token) wx.navigateTo({ url: "/pages/trace/index?token=" + token });
  else wx.switchTab({ url: "/pages/scan/index" });
}
async function contact() {
  try {
    const { brand } = await request("/public/content");
    const actions = [];
    if (brand.phone) actions.push("拨打厂家电话");
    if (brand.wechat) actions.push("复制厂家微信号");
    actions.push("在线客服");
    wx.showActionSheet({
      itemList: actions,
      success(r) {
        if (actions[r.tapIndex] === "拨打厂家电话")
          wx.makePhoneCall({ phoneNumber: brand.phone });
        else if (actions[r.tapIndex] === "复制厂家微信号")
          wx.setClipboardData({ data: brand.wechat });
        else
          wx.showModal({
            title: "在线客服",
            content: "请通过服务页的微信客服按钮联系品牌。",
            showCancel: false,
          });
      },
    });
  } catch (e) {
    error(e);
  }
}
module.exports = {
  request,
  upload,
  error,
  absolute,
  orderToken,
  openTrace,
  contact,
  apiOrigin,
};
