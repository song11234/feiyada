const api = require("../../utils/api");
Page({
  data: {
    token: "",
    types: ["异响", "漏水", "启闭调试", "配件更换", "其他问题"],
    typeIndex: 0,
    description: "",
    contact: "",
    phone: "",
    consent: false,
    files: [],
    busy: false,
    success: false,
  },
  onLoad(o) {
    this.setData({ token: o.token || api.orderToken() });
  },
  type(e) {
    this.setData({ typeIndex: Number(e.detail.value) });
  },
  input(e) {
    this.setData({ [e.currentTarget.dataset.field]: e.detail.value });
  },
  consent(e) {
    this.setData({ consent: e.detail.value.length > 0 });
  },
  choose() {
    const run = () =>
      wx.chooseMedia({
        count: 4 - this.data.files.length,
        mediaType: ["image", "video"],
        maxDuration: 30,
        success: (r) => {
          if (r.tempFiles.some((f) => f.size > 30 * 1024 * 1024)) {
            api.error(new Error("单个附件不超过30MB"));
            return;
          }
          this.setData({ files: [...this.data.files, ...r.tempFiles] });
        },
      });
    if (this.data.files.length >= 4) return;
    if (wx.requirePrivacyAuthorize)
      wx.requirePrivacyAuthorize({
        success: run,
        fail: () => api.error(new Error("请先同意隐私授权后上传附件")),
      });
    else run();
  },
  remove(e) {
    this.setData({
      files: this.data.files.filter(
        (_, i) => i !== e.currentTarget.dataset.index,
      ),
    });
  },
  policy() {
    wx.navigateTo({ url: "/pages/policy/index?type=privacy" });
  },
  async submit() {
    const d = this.data;
    if (d.busy) return;
    if (
      !d.consent ||
      d.description.trim().length < 5 ||
      !d.contact.trim() ||
      !/^1\d{10}$/.test(d.phone)
    ) {
      api.error(new Error("请完整填写问题、联系人、11位手机号并同意隐私协议"));
      return;
    }
    this.setData({ busy: true });
    let ticketId = "";
    try {
      const r = await api.request(
        "/public/trace/" + d.token + "/tickets",
        "POST",
        {
          type: d.types[d.typeIndex],
          description: d.description,
          contact: d.contact,
          phone: d.phone,
          consent: true,
        },
      );
      ticketId = r.id;
      for (const file of d.files)
        await api.upload(
          "/public/trace/" + d.token + "/tickets/" + ticketId + "/files",
          file,
        );
      this.setData({ success: true });
    } catch (e) {
      if (ticketId) {
        this.setData({ success: true });
        wx.showModal({
          title: "申请已提交，部分附件未上传",
          content: e.message + "。请联系厂家补充资料。",
          showCancel: false,
        });
      } else api.error(e);
    } finally {
      this.setData({ busy: false });
    }
  },
  progress() {
    wx.redirectTo({ url: "/pages/tickets/index?token=" + this.data.token });
  },
});
