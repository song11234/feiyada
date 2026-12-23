import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync, copyFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes, scryptSync } from "node:crypto";
export const dataDir = resolve(process.env.DATA_DIR || "storage/data");
export const uploadDir = resolve(process.env.UPLOAD_DIR || "storage/uploads");
mkdirSync(dataDir, { recursive: true });
mkdirSync(uploadDir, { recursive: true });
export const db = new DatabaseSync(resolve(dataDir, "platform.sqlite"));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,token TEXT UNIQUE NOT NULL,code TEXT UNIQUE NOT NULL,data TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS stages(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id),position INTEGER NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id),stage_id TEXT NOT NULL REFERENCES stages(id),path TEXT NOT NULL,name TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tickets(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id),data TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ticket_files(id TEXT PRIMARY KEY,ticket_id TEXT NOT NULL REFERENCES tickets(id),path TEXT NOT NULL,name TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,path TEXT NOT NULL,mime TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS content(id TEXT PRIMARY KEY,type TEXT NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,order_id TEXT,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT,action TEXT NOT NULL,target TEXT,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS customer_orders(user_id TEXT NOT NULL REFERENCES users(id),order_id TEXT NOT NULL REFERENCES orders(id),PRIMARY KEY(user_id,order_id));
`);
export const uid = (prefix = "") => prefix + randomBytes(10).toString("hex");
export const now = () => new Date().toISOString();
export const stageNames = [
  "下料",
  "加工",
  "组角",
  "注胶",
  "玻璃合片",
  "打胶",
  "质检",
  "打包",
];
export function createOrder(data) {
  const id = uid("ord_"),
    token = randomBytes(24).toString("hex");
  const code =
    data.code ||
    `FYD${new Date().toISOString().slice(0, 10).replaceAll("-", "")}${randomBytes(3).toString("hex").toUpperCase()}`;
  db.prepare(
    "INSERT INTO orders(id,token,code,data,created) VALUES(?,?,?,?,?)",
  ).run(id, token, code, JSON.stringify(data), now());
  for (let i = 0; i < stageNames.length; i++)
    db.prepare("INSERT INTO stages VALUES(?,?,?,?)").run(
      uid("stg_"),
      id,
      i,
      JSON.stringify({
        name: stageNames[i],
        status: "pending",
        note: "",
        completedAt: "",
      }),
    );
  return id;
}
export function addUser({ username, name, role, password }) {
  const salt = randomBytes(16).toString("hex"),
    hash = scryptSync(password, salt, 64).toString("hex"),
    id = uid("usr_");
  db.prepare(
    "INSERT INTO users(id,username,name,role,salt,hash) VALUES(?,?,?,?,?,?)",
  ).run(id, username, name, role, salt, hash);
  return id;
}
const seeded = db
  .prepare("SELECT id FROM settings WHERE id='initialized'")
  .get();
if (!seeded) {
  db.exec("BEGIN");
  if (process.env.NODE_ENV === "production" && !process.env.ADMIN_PASSWORD)
    throw new Error("Production requires ADMIN_PASSWORD before initialization");
  addUser({
    username: "admin",
    name: "工厂管理员",
    role: "admin",
    password: process.env.ADMIN_PASSWORD || "FydDemo!2026",
  });
  if (process.env.NODE_ENV !== "production") {
    addUser({
      username: "workshop",
      name: "车间操作员",
      role: "operator",
      password: "FydDemo!2026",
    });
    addUser({
      username: "service",
      name: "售后专员",
      role: "service",
      password: "FydDemo!2026",
    });
  }
  db.prepare("INSERT INTO settings VALUES(?,?)").run(
    "brand",
    JSON.stringify({
      name: "菲亚达门窗",
      tagline: "让每一扇窗，都有迹可循。",
      intro:
        "从车间到家，把门窗制造的每一道用心呈现在您眼前。生产记录、产品档案与品牌服务，在这里相连。",
      phone: "",
      wechat: "",
      address: "",
      warrantyScope: "质保范围请以购销合同及厂家确认条款为准。",
      privacy:
        "我们仅为订单溯源、质保查询与售后处理收集必要信息。您提交的联系方式与报修资料仅供授权工作人员处理。品牌浏览无需提供个人信息。",
      terms:
        "本平台提供品牌展示、订单溯源与售后申请。具体产品配置、交付时间和质保责任以实际合同为准。",
    }),
  );
  if (process.env.NODE_ENV !== "production") {
    const templates = [
      {
        code: "FYD20261128001",
        owner: "张先生",
        phone: "13800138000",
        address: "广东省佛山市 · 样板地址",
        layout: "三室两厅",
        product: "云境 108 系列系统窗",
        profile: "108mm 隔热断桥铝型材（示例）",
        glass: "双层中空钢化玻璃（示例）",
        hardware: "系统配套五金（示例）",
        base: "佛山基地",
        status: "生产中",
        delivery: "2026-12-10",
        shippedAt: "",
        warrantyStart: "",
        warrantyYears: 10,
        quality: "气密、水密与外观检查记录待上传",
        demo: true,
      },
      {
        code: "FYD20261126002",
        owner: "李女士",
        phone: "13900139000",
        address: "湖北省武汉市 · 样板地址",
        layout: "四室两厅",
        product: "观澜 120 系列推拉门",
        profile: "120mm 铝合金型材（示例）",
        glass: "中空钢化玻璃（示例）",
        hardware: "静音滑轮系统（示例）",
        base: "湖北基地",
        status: "待交付",
        delivery: "2026-12-05",
        shippedAt: "2026-11-29",
        warrantyStart: "",
        warrantyYears: 10,
        quality: "样板质检记录：外观及启闭检查完成",
        demo: true,
      },
      {
        code: "FYD20261118003",
        owner: "王先生",
        phone: "13700137000",
        address: "广东省广州市 · 样板地址",
        layout: "别墅",
        product: "云境 108 系列系统窗",
        profile: "108mm 隔热断桥铝型材（示例）",
        glass: "双层中空钢化玻璃（示例）",
        hardware: "系统配套五金（示例）",
        base: "佛山基地",
        status: "已交付",
        delivery: "2026-11-25",
        shippedAt: "2026-11-22",
        warrantyStart: "2026-11-25",
        warrantyYears: 10,
        quality: "样板质检记录：外观及启闭检查完成",
        demo: true,
      },
    ];
    for (let n = 0; n < templates.length; n++) {
      const id = createOrder(templates[n]);
      const stages = db
        .prepare("SELECT * FROM stages WHERE order_id=? ORDER BY position")
        .all(id);
      for (let i = 0; i < stages.length; i++) {
        const s = stages[i],
          d = JSON.parse(s.data),
          done = n > 0 || i < 4;
        db.prepare("UPDATE stages SET data=? WHERE id=?").run(
          JSON.stringify({
            ...d,
            status: done ? "completed" : i === 4 ? "processing" : "pending",
            completedAt: done ? "2026-11-29" : "",
            note: done ? "样板工序记录；待正式上传本订单实拍资料。" : "",
          }),
          s.id,
        );
      }
      if (n === 0 && existsSync(resolve(dataDir, "workshop-source.mp4"))) {
        const mediaPath = resolve(uploadDir, "reference-workshop.mp4");
        if (!existsSync(mediaPath))
          copyFileSync(resolve(dataDir, "workshop-source.mp4"), mediaPath);
        db.prepare("INSERT INTO media VALUES(?,?,?,?,?,?,?,?)").run(
          uid("med_"),
          id,
          stages[3].id,
          mediaPath,
          "用户提供的车间参考视频（非本单实拍）",
          "video/mp4",
          11743759,
          now(),
        );
      }
      if (n === 2) {
        db.prepare("INSERT INTO tickets VALUES(?,?,?,?)").run(
          uid("tkt_"),
          id,
          JSON.stringify({
            type: "启闭调试",
            description: "样板工单：客厅窗扇启闭略紧，希望预约检查。",
            contact: "王先生",
            phone: "13700137000",
            status: "处理中",
            assignee: "售后专员",
            result: "",
            history: [
              { status: "待受理", note: "客户提交报修", at: now() },
              { status: "处理中", note: "已安排售后人员联系预约", at: now() },
            ],
          }),
          now(),
        );
      }
    }
    const items = [
      [
        "prd_cloud",
        "product",
        {
          title: "云境 108 系列",
          subtitle: "把风景留给生活",
          category: "系统窗",
          image: "/assets/living.jpg",
          description: "简洁的线条，安静的日常。适用于客厅、卧室与阳台空间。",
          parameters:
            "以下为展示样例，具体参数以订单配置为准。\n型材：108mm 隔热断桥铝\n玻璃：中空钢化玻璃\n开启方式：内开内倒",
          visible: true,
          demo: true,
        },
      ],
      [
        "prd_view",
        "product",
        {
          title: "观澜 120 系列",
          subtitle: "让空间，自由延展",
          category: "推拉门",
          image: "/assets/interior.jpg",
          description: "连接室内外空间，呈现通透、舒展的居住视野。",
          parameters:
            "以下为展示样例，具体参数以订单配置为准。\n型材：120mm 铝合金\n玻璃：中空钢化玻璃\n开启方式：推拉",
          visible: true,
          demo: true,
        },
      ],
      [
        "case_living",
        "case",
        {
          title: "一窗之间，看见生活",
          subtitle: "客厅 · 封阳台",
          category: "封阳台",
          image: "/assets/living.jpg",
          description:
            "自然光穿过窗面，在日常空间里留下安静的层次。场景图片仅用于界面展示，并非实际交付案例。",
          visible: true,
          demo: true,
        },
      ],
      [
        "case_villa",
        "case",
        {
          title: "与自然，多一点相处",
          subtitle: "别墅 · 全景视野",
          category: "别墅",
          image: "/assets/house.jpg",
          description:
            "用通透的窗景，连接建筑与自然。场景图片仅用于界面展示，并非实际交付案例。",
          visible: true,
          demo: true,
        },
      ],
      [
        "brand_factory",
        "brand",
        {
          title: "看见制造的每一步",
          category: "工厂环境",
          image: "/assets/workshop.jpg",
          description:
            "用户提供的工厂与车间参考素材；实际品牌资质与基地资料可在后台补充。",
          visible: true,
          demo: true,
        },
      ],
    ];
    for (const [id, type, data] of items)
      db.prepare("INSERT INTO content VALUES(?,?,?)").run(
        id,
        type,
        JSON.stringify(data),
      );
  }
  db.prepare("INSERT INTO settings VALUES(?,?)").run("initialized", "{}");
  db.exec("COMMIT");
}

// Add website demo content once while preserving every existing order and edit.
if (
  process.env.NODE_ENV !== "production" &&
  !db.prepare("SELECT id FROM settings WHERE id='web_demo_v2'").get()
) {
  const insert = db.prepare("INSERT OR IGNORE INTO content VALUES(?,?,?)");
  for (const [id, type, d] of [
    [
      "demo_banner_home",
      "banner",
      {
        title: "把风景留给生活",
        subtitle: "从一扇好窗，开启理想的家。",
        image: "/assets/living.jpg",
        description: "首页场景示意",
        sort: 1,
        visible: true,
        demo: true,
      },
    ],
    [
      "demo_banner_space",
      "banner",
      {
        title: "让空间与自然相连",
        subtitle: "通透视野，安静日常。",
        image: "/assets/house.jpg",
        description: "首页场景示意",
        sort: 2,
        visible: true,
        demo: true,
      },
    ],
    [
      "demo_brand_craft",
      "brand",
      {
        title: "让每一扇窗，都有迹可循。",
        category: "品牌标语",
        description: "从制造到交付，让品质看得见，让服务始终相伴。",
        image: "/assets/workshop.jpg",
        visible: true,
        demo: true,
      },
    ],
  ])
    insert.run(id, type, JSON.stringify(d));
  const source = resolve(dataDir, "workshop-source.mp4");
  if (existsSync(source)) {
    const asset = "demo_workshop_public";
    db.prepare("INSERT OR IGNORE INTO assets VALUES(?,?,?)").run(
      asset,
      source,
      "video/mp4",
    );
    insert.run(
      "demo_brand_video",
      "video",
      JSON.stringify({
        title: "走进车间，看见制造",
        subtitle: "从原材到成窗，记录制造的每一步。",
        image: "/assets/workshop.jpg",
        video: "/api/brand-video/" + asset,
        description: "用户提供的工厂参考视频，供Demo展示。",
        visible: true,
        demo: true,
      }),
    );
  }
  db.prepare("INSERT INTO settings VALUES(?,?)").run("web_demo_v2", "{}");
}
