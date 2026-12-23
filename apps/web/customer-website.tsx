import CustomerPortal from "./customer-portal";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  ClipboardList,
  FileCheck2,
  Film,
  Grid2X2,
  Headphones,
  Home,
  Image,
  LockKeyhole,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Play,
  ScanLine,
  ShieldCheck,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import {
  Action,
  ChatWindow,
  customerRequest,
  ensureCustomer,
  ErrorBox,
  FileViewer,
  Load,
  Overlay,
  rememberOrder,
  request,
  useResource,
  type Data,
} from "./web-shared";
import "./website.css";
const navItems = [
  { path: "/app", label: "首页", icon: Home },
  { path: "/app/trace", label: "溯源", icon: ScanLine },
  { path: "/app/service", label: "服务", icon: Headphones },
  { path: "/app/mine", label: "我的", icon: UserRound },
];
export default function CustomerWebsite({ path, nav }: any) {
  const { data, loading, error, reload } = useResource<Data | null>(
    "/public/content",
    null,
  );
  const [item, setItem] = useState<Data | null>(null),
    [policy, setPolicy] = useState("");
  const [unread, setUnread] = useState(0);
  const page =
    path.includes("/trace") ||
    path.includes("/scan") ||
    path.includes("/customer/") ||
    path.includes("/order/") ||
    path.includes("/wecom/")
      ? "trace"
      : path.includes("/service")
        ? "service"
        : path.includes("/mine")
          ? "mine"
          : "home";
  useEffect(() => {
    request("/public/visits", {
      method: "POST",
      body: JSON.stringify({ page }),
    }).catch(() => {});
  }, [page]);
  useEffect(() => {
    let alive = true;
    const update = async () => {
      try {
        const r = await customerRequest("/public/chat/unread");
        if (alive) setUnread(r.count);
      } catch {}
    };
    update();
    const timer = setInterval(update, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [page]);
  const brand = data?.brand || {};
  if (loading) return <Load />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return null;
  return (
    <div className="fyd-website">
      <header className="site-header">
        <a
          href="/app"
          className="site-logo"
          onClick={(e) => {
            e.preventDefault();
            nav("/app");
          }}
        >
          <img src="/assets/logo.jpg" alt="FIADAR 菲亚达门窗" />
        </a>
        <nav aria-label="网站导航">
          {navItems.map((n) => (
            <a
              key={n.path}
              href={n.path}
              className={
                page === (n.path.split("/")[2] || "home") ? "active" : ""
              }
              onClick={(e) => {
                e.preventDefault();
                nav(n.path);
              }}
            >
              <n.icon size={17} />
              {n.label}
              {n.label === "服务" && unread > 0 && (
                <i className="unread-dot">{unread > 99 ? "99+" : unread}</i>
              )}
            </a>
          ))}
        </nav>
        <span className="header-signature">品质有迹 · 服务相伴</span>
      </header>
      <main>
        {page === "home" ? (
          <WebsiteHome
            brand={brand}
            items={data.items}
            nav={nav}
            onItem={setItem}
          />
        ) : page === "trace" ? (
          <WebsiteTrace path={path} nav={nav} />
        ) : page === "service" ? (
          <WebsiteService nav={nav} />
        ) : (
          <WebsiteProfile nav={nav} />
        )}
      </main>
      <footer className="site-footer">
        <div>
          <img src="/assets/logo.jpg" alt="菲亚达门窗" />
          <p>{brand.tagline || "让每一扇窗，都有迹可循。"}</p>
        </div>
        <span>
          FIADAR DOORS AND WINDOWS
          <br />
          <small>品牌展示 · 订单溯源 · 客户服务</small>
        </span>
        <div className="footer-links">
          <button onClick={() => nav("/app/service")}>
            联系品牌客服
            <ArrowUpRight size={15} />
          </button>
          <button onClick={() => setPolicy("privacy")}>隐私协议</button>
          <button onClick={() => setPolicy("terms")}>服务条款</button>
        </div>
      </footer>
      {item && (
        <Overlay title={item.title} wide onClose={() => setItem(null)}>
          <div className="site-item-detail">
            <img src={item.image || "/assets/workshop.jpg"} alt={item.title} />
            <div>
              {item.demo && <span className="sample-label">展示样例</span>}
              <h2>{item.subtitle || item.title}</h2>
              <p>{item.description}</p>
              {item.parameters && (
                <>
                  <h3>产品配置与参数</h3>
                  <p className="pre-wrap">{item.parameters}</p>
                </>
              )}
              <Action
                onClick={() => {
                  setItem(null);
                  nav("/app/service");
                }}
              >
                联系品牌客服
                <ArrowUpRight size={17} />
              </Action>
            </div>
          </div>
        </Overlay>
      )}
      {policy && (
        <Overlay
          title={policy === "privacy" ? "隐私协议" : "服务条款"}
          onClose={() => setPolicy("")}
        >
          <div className="site-policy">{brand[policy]}</div>
        </Overlay>
      )}
    </div>
  );
}
function WebsiteHome({ brand, items, nav, onItem }: any) {
  const banners = items
    .filter((i: Data) => i.type === "banner")
    .sort((a: Data, b: Data) => (a.sort || 0) - (b.sort || 0));
  const [slide, setSlide] = useState(0),
    [video, setVideo] = useState<Data | null>(null),
    [category, setCategory] = useState("全部");
  useEffect(() => {
    if (banners.length < 2) return;
    const timer = setInterval(
      () => setSlide((n) => (n + 1) % banners.length),
      6000,
    );
    return () => clearInterval(timer);
  }, [banners.length]);
  const current = banners[slide % banners.length] || {
    title: "把风景留给生活",
    subtitle: "从一扇好窗，开启理想的家。",
    image: "/assets/living.jpg",
    demo: true,
  };
  const products = items.filter((i: Data) => i.type === "product");
  const cases = items.filter((i: Data) => i.type === "case");
  const categories = [
    "全部",
    ...new Set<string>(cases.map((i: Data) => i.category).filter(Boolean)),
  ];
  const brands = items.filter((i: Data) => i.type === "brand");
  const factories = brands.filter(
    (i: Data) => !["荣誉资质", "品牌标语", "品牌简介"].includes(i.category),
  );
  const honors = brands.filter((i: Data) => i.category === "荣誉资质");
  const slogan = brands.find((i: Data) => i.category === "品牌标语");
  const intro = brands.find((i: Data) => i.category === "品牌简介");
  const showcase = items
    .filter((i: Data) => i.type === "video")
    .reverse()
    .sort((a: Data, b: Data) => (a.sort || 0) - (b.sort || 0))[0];
  return (
    <>
      <section className="site-hero">
        <img key={current.image} src={current.image} alt={current.title} />
        <div className="site-hero-shade" />
        <div className="site-hero-content">
          <h1>{current.title}</h1>
          <p>{current.subtitle}</p>
          <div>
            <Action
              onClick={() =>
                document
                  .getElementById("products")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              探索产品系列
              <ArrowRight size={17} />
            </Action>
            <button
              className="hero-text-action"
              onClick={() => nav("/app/trace")}
            >
              查看我的产品档案
              <ArrowUpRight size={18} />
            </button>
          </div>
        </div>
        <div className="hero-bottom">
          <span>{current.demo ? "场景示意 · 品牌展示" : "菲亚达门窗"}</span>
          <div className="banner-controls">
            <button
              aria-label="上一张轮播"
              disabled={banners.length < 2}
              onClick={() =>
                setSlide((n) => (n - 1 + banners.length) % banners.length)
              }
            >
              <ChevronLeft size={18} />
            </button>
            {banners.map((b: Data, i: number) => (
              <button
                key={b.id}
                aria-label={"第" + (i + 1) + "张轮播"}
                className={
                  "banner-dot " + (slide % banners.length === i ? "active" : "")
                }
                onClick={() => setSlide(i)}
              />
            ))}
            <button
              aria-label="下一张轮播"
              disabled={banners.length < 2}
              onClick={() => setSlide((n) => (n + 1) % banners.length)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>
      <div className="site-trust-strip">
        <span>
          <ShieldCheck size={19} />
          一单一档，专属溯源
        </span>
        <span>
          <Film size={19} />
          看见制造的每一步
        </span>
        <span>
          <Headphones size={19} />
          品牌客服，直接对话
        </span>
        <button onClick={() => nav("/app/trace")}>
          打开我的订单
          <ArrowRight size={16} />
        </button>
      </div>
      <section className="site-section video-story">
        <div className="story-copy">
          <h2>
            好门窗，
            <br />
            经得起近看。
          </h2>
          <p>
            {showcase?.description ||
              "走进车间，从原材到成窗，看见产品背后的制造过程。"}
          </p>
          <button
            className="site-text-action"
            disabled={!showcase?.video}
            onClick={() =>
              setVideo({
                ...showcase,
                url: showcase.video,
                type: "video",
                name: showcase.title,
              })
            }
          >
            <Play size={16} />
            播放工厂展示视频
            <ArrowUpRight size={17} />
          </button>
          {showcase?.demo && <small>用户提供的工厂参考视频</small>}
        </div>
        <div className="showcase-video">
          {showcase?.video ? (
            <video
              key={showcase.video}
              src={showcase.video}
              poster={showcase.image || "/assets/workshop.jpg"}
              aria-label="工厂展示视频"
              autoPlay
              muted
              loop
              playsInline
              controls
              preload="metadata"
            />
          ) : (
            <img
              src={showcase?.image || "/assets/workshop.jpg"}
              alt="工厂与车间展示视频"
            />
          )}
        </div>
      </section>
      <section className="products-section" id="products">
        <div className="site-section-inner">
          <div className="site-section-title">
            <div>
              <h2>为生活，选一扇好窗。</h2>
              <p>不同空间，同样认真。发现适合您家的产品。</p>
            </div>
            <button
              className="site-text-action"
              onClick={() => nav("/app/service")}
            >
              咨询产品配置
              <ArrowUpRight size={18} />
            </button>
          </div>
          <div className="website-products">
            {products.length ? (
              products.map((p: Data) => (
                <button
                  className="website-product"
                  key={p.id}
                  onClick={() => onItem(p)}
                >
                  <div>
                    <img
                      src={p.image || "/assets/interior.jpg"}
                      alt={p.title}
                    />
                    {p.demo && <span>展示样例</span>}
                    <i>
                      <ArrowUpRight size={21} />
                    </i>
                  </div>
                  <div>
                    <h3>{p.title}</h3>
                    <p>{p.subtitle || p.category}</p>
                  </div>
                </button>
              ))
            ) : (
              <div className="web-empty">产品资料正在准备中。</div>
            )}
          </div>
        </div>
      </section>
      <section className="site-section">
        <div className="site-section-title">
          <div>
            <h2>家的更多可能。</h2>
            <p>从空间与光线，发现生活的灵感。</p>
          </div>
          <div className="site-filters">
            {categories.map((c) => (
              <button
                key={c}
                className={category === c ? "active" : ""}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="website-cases">
          {cases
            .filter((i: Data) => category === "全部" || i.category === category)
            .map((i: Data) => (
              <button
                className="website-case"
                key={i.id}
                onClick={() => onItem(i)}
              >
                <img src={i.image || "/assets/living.jpg"} alt={i.title} />
                <div>
                  <span>{i.demo ? "空间示意" : i.category}</span>
                  <h3>{i.title}</h3>
                  <p>
                    {i.subtitle}
                    <ArrowUpRight size={23} />
                  </p>
                </div>
              </button>
            ))}
        </div>
      </section>
      <section className="brand-introduction">
        <div className="site-section-inner">
          <div>
            <h2>{intro?.title || "关于菲亚达"}</h2>
            <h3>{brand.tagline || "让每一扇窗，都有迹可循。"}</h3>
          </div>
          <div>
            <p>{intro?.description || brand.intro}</p>
            <button
              className="site-text-action"
              onClick={() => nav("/app/service")}
            >
              与我们聊聊您的家
              <ArrowUpRight size={18} />
            </button>
          </div>
        </div>
      </section>
      <section className="site-section">
        <div className="site-section-title">
          <div>
            <h2>制造的现场，品质的起点。</h2>
            <p>工厂环境、生产设备与车间细节。</p>
          </div>
          <span className="section-meta">工厂环境</span>
        </div>
        <div className="factory-gallery">
          {(factories.length
            ? factories
            : [
                {
                  id: "fallback",
                  title: "看见制造的每一步",
                  image: "/assets/workshop.jpg",
                  description: "工厂与车间参考画面",
                  demo: true,
                },
              ]
          ).map((f: Data) => (
            <button key={f.id} onClick={() => onItem(f)}>
              <img src={f.image || "/assets/workshop.jpg"} alt={f.title} />
              <div>
                <h3>{f.title}</h3>
                <span>
                  查看详情
                  <ArrowUpRight size={16} />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
      <section className="honors-section">
        <div className="site-section-inner">
          <div className="site-section-title">
            <div>
              <h2>荣誉与资质</h2>
              <p>品牌的每一份积累，都值得认真呈现。</p>
            </div>
            <FileCheck2 size={30} strokeWidth={1.2} />
          </div>
          {honors.length ? (
            <div className="honors-grid">
              {honors.map((i: Data) => (
                <button key={i.id} onClick={() => onItem(i)}>
                  <img src={i.image} alt={i.title} />
                  <h3>{i.title}</h3>
                </button>
              ))}
            </div>
          ) : (
            <div className="honors-empty">
              <FileCheck2 size={34} strokeWidth={1.1} />
              <div>
                <h3>品牌资质资料正在整理</h3>
                <p>正式证书由厂家审核上传后展示。</p>
              </div>
            </div>
          )}
        </div>
      </section>
      <section className="brand-closing">
        <h2>{slogan?.title || brand.tagline}</h2>
        <p>{slogan?.description || "从第一道工序，到家的每一次开合。"}</p>
        <Action onClick={() => nav("/app/service")}>
          联系品牌客服
          <ArrowUpRight size={17} />
        </Action>
      </section>
      {video && <FileViewer file={video} onClose={() => setVideo(null)} />}
    </>
  );
}
function WebsiteTrace({ path, nav }: any) {
  const incoming = path.split("/")[3];
  const portal = path.includes("/customer/")
    ? incoming
    : !incoming
      ? sessionStorage.getItem("fyd_portal_token") ||
        localStorage.getItem("fyd_portal_token") ||
        ""
      : "";
  const legacy = path.includes("/trace/")
    ? incoming
    : !portal && !path.includes("/scan")
      ? localStorage.getItem("fyd_order_token") || ""
      : "";
  return (
    <div className="site-page">
      <div className="site-page-heading">
        <div>
          <h1>您的客户专属档案</h1>
          <p>一个客户，一个固定入口。名下订单与生产记录在这里持续更新。</p>
        </div>
        <span>
          <LockKeyhole size={16} />
          客户专属 · 无需登录
        </span>
      </div>
      {path.includes("/wecom/") && incoming ? (
        <WecomProductTrace key={incoming} state={incoming} nav={nav} />
      ) : path.includes("/order/") && incoming ? (
        <TraceWorkspace
          key={incoming}
          token={incoming}
          nav={nav}
          onChange={() => nav("/app/trace")}
        />
      ) : portal || legacy ? (
        <CustomerPortal
          key={portal || legacy}
          portalToken={portal}
          legacyOrderToken={legacy}
          nav={nav}
          renderOrder={(token: string, onChange: () => void) => (
            <TraceWorkspace
              key={token}
              token={token}
              nav={nav}
              onChange={onChange}
            />
          )}
        />
      ) : (
        <OrderLookup nav={nav} />
      )}
    </div>
  );
}
function WecomProductTrace({ state, nav }: any) {
  const [token, setToken] = useState(""),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    setToken("");
    setError("");
    request("/public/wecom/product/" + encodeURIComponent(state))
      .then((data) => {
        if (alive) setToken(data.token);
      })
      .catch((e: any) => {
        if (alive) setError(e.message || "产品入口暂不可用");
      });
    return () => {
      alive = false;
    };
  }, [state, version]);
  if (error)
    return <ErrorBox message={error} retry={() => setVersion((v) => v + 1)} />;
  if (!token) return <Load />;
  return (
    <TraceWorkspace
      token={token}
      nav={nav}
      onChange={() => nav("/app/trace")}
    />
  );
}
function OrderLookup({ nav }: any) {
  const [value, setValue] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="order-lookup">
      <div className="lookup-picture">
        <img src="/assets/interior.jpg" alt="门窗居家场景" />
        <div>
          <ScanLine size={40} strokeWidth={1.2} />
          <h2>
            一份档案，
            <br />
            记录您家的制造过程。
          </h2>
        </div>
      </div>
      <div className="lookup-form">
        <ScanLine size={29} strokeWidth={1.3} />
        <h2>打开您的产品档案</h2>
        <p>
          扫描厂家提供的客户专属码，可直接进入自己的订单列表。也可以在这里粘贴专属链接。
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const m = value
              .trim()
              .match(/(?:(customer|trace|order)\/)?([a-f0-9]{48})(?:[/?#]|$)/);
            if (!m) {
              setError("请粘贴有效的订单溯源链接或访问凭证");
              return;
            }
            nav(
              "/app/" +
                (m[1] === "customer" ? "customer" : "trace") +
                "/" +
                m[2],
            );
          }}
        >
          <label htmlFor="trace-link">订单专属链接 / 访问凭证</label>
          <textarea
            id="trace-link"
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="粘贴厂家提供的订单链接"
            rows={3}
          />
          <ErrorBox message={error} />
          <Action type="submit">
            打开订单档案
            <ArrowRight size={17} />
          </Action>
        </form>
        <button
          className="site-text-action"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const d = await request("/public/client/demo");
              if (!d.portalToken) throw new Error("当前未开放样板客户");
              nav("/app/customer/" + d.portalToken);
            } catch (e: any) {
              setError(e.message);
            }
            setBusy(false);
          }}
        >
          体验一份样板订单
          <ArrowUpRight size={16} />
        </button>
      </div>
    </div>
  );
}
function TraceWorkspace({ token, nav, onChange }: any) {
  const { data, loading, error, reload } = useResource<Data | null>(
    "/public/trace/" + token,
    null,
  );
  const [active, setActive] = useState(0),
    [file, setFile] = useState<Data | null>(null),
    [tab, setTab] = useState("生产记录");
  useEffect(() => {
    if (data) {
      rememberOrder(token).catch(() => {});
      setActive(
        data.stages.findIndex((s: Data) => s.media.length) > -1
          ? data.stages.findIndex((s: Data) => s.media.length)
          : 0,
      );
    }
  }, [token, !!data]);
  if (loading) return <Load />;
  if (error)
    return (
      <>
        <ErrorBox message={error} retry={reload} />
        <Action variant="light" onClick={onChange}>
          重新选择订单
        </Action>
      </>
    );
  if (!data) return null;
  const o = data.order;
  const stages = data.stages;
  const current = stages[active] || stages[0];
  const done = stages.filter((s: Data) => s.status === "completed").length;
  const firstVideo = current?.media.find((m: Data) =>
    m.mime.startsWith("video"),
  );
  return (
    <>
      <section className="order-overview">
        <div className="order-overview-icon">
          <Package size={31} strokeWidth={1.3} />
        </div>
        <div>
          <span className="order-number">
            {o.code}
            {o.demo && <small>样板订单</small>}
          </span>
          <h2>{o.product}</h2>
          <p>
            {o.owner} · {o.base}
          </p>
        </div>
        <div className="order-overview-status">
          <span
            className={
              "website-status " + (o.status === "已交付" ? "done" : "")
            }
          >
            {o.status}
          </span>
          <button onClick={onChange}>切换订单</button>
        </div>
      </section>
      <div className="order-tabs">
        {["生产记录", "产品配置", "质检与质保"].map((t) => (
          <button
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
            key={t}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "生产记录" ? (
        <div className="trace-workspace">
          <aside className="trace-stage-sidebar">
            <div>
              <h3>生产工序</h3>
              <span>
                {done} / {stages.length} 已完成
              </span>
            </div>
            {stages.map((s: Data, i: number) => (
              <button
                className={active === i ? "active" : ""}
                onClick={() => setActive(i)}
                key={s.id}
              >
                <span className={"stage-step " + s.status}>
                  {s.status === "completed" ? (
                    <CircleCheck size={18} />
                  ) : (
                    String(i + 1).padStart(2, "0")
                  )}
                </span>
                <span>
                  {s.name}
                  <small>
                    {s.status === "completed"
                      ? "已完成"
                      : s.status === "processing"
                        ? "进行中"
                        : "待开始"}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </aside>
          <section className="trace-stage-main">
            <div className="trace-stage-heading">
              <div>
                <h2>{current.name}</h2>
                <p>{current.completedAt || "工序时间待更新"}</p>
              </div>
              <span className="website-status">
                {current.status === "completed"
                  ? "已完成"
                  : current.status === "processing"
                    ? "进行中"
                    : "待开始"}
              </span>
            </div>
            {firstVideo ? (
              <div className="trace-video">
                <video
                  key={firstVideo.id}
                  controls
                  src={firstVideo.url}
                  poster="/assets/workshop.jpg"
                  playsInline
                />
                <p>{firstVideo.name}</p>
              </div>
            ) : current.media.some((m: Data) => m.mime.startsWith("image")) ? (
              <button
                className="trace-primary-image"
                onClick={() =>
                  setFile(
                    current.media.find((m: Data) => m.mime.startsWith("image")),
                  )
                }
              >
                <img
                  src={
                    current.media.find((m: Data) => m.mime.startsWith("image"))
                      .url
                  }
                  alt={current.name + "记录"}
                />
              </button>
            ) : (
              <div className="trace-media-empty">
                <Film size={43} strokeWidth={1.1} />
                <h3>本工序影像待上传</h3>
                <p>工厂更新资料后，您可在此查看。</p>
              </div>
            )}
            <div className="trace-description">
              <h3>工序记录</h3>
              <p>{current.note || "暂无补充说明。"}</p>
            </div>
            {current.media.length > 0 && (
              <div className="trace-attachments">
                {current.media.map((m: Data) => (
                  <button key={m.id} onClick={() => setFile(m)}>
                    {m.mime.startsWith("video") ? (
                      <Film size={18} />
                    ) : (
                      <Image size={18} />
                    )}
                    <span>{m.name}</span>
                    <ArrowUpRight size={15} />
                  </button>
                ))}
              </div>
            )}
          </section>
          <aside className="trace-order-sidebar">
            <h3>订单摘要</h3>
            {[
              ["客户", o.owner],
              ["产品系列", o.product],
              ["生产基地", o.base],
              ["预计交付", o.delivery || "待确认"],
              ["出厂日期", o.shippedAt || "待出厂"],
            ].map(([k, v]) => (
              <div className="summary-entry" key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
            <div className="trace-help">
              <Headphones size={23} />
              <h4>有问题，直接问我们。</h4>
              <p>向品牌客服发送文字、图片或视频。</p>
              <Action onClick={() => nav("/app/service")}>
                联系品牌客服
                <ArrowUpRight size={15} />
              </Action>
            </div>
          </aside>
        </div>
      ) : (
        <div className="order-info-panel">
          {tab === "产品配置" ? (
            <>
              <h2>产品配置</h2>
              <div className="order-info-grid">
                {[
                  ["产品系列", o.product],
                  ["型材", o.profile],
                  ["玻璃", o.glass],
                  ["五金", o.hardware],
                  ["户型", o.layout],
                  ["安装地址", o.address],
                ].map(([k, v]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <p>{v || "待补充"}</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2>质检与质保</h2>
              <div className="order-info-grid">
                {[
                  ["质检记录", o.quality],
                  ["出厂日期", o.shippedAt],
                  ["质保起算日期", o.warrantyStart],
                  ["质保年限", o.warrantyYears + " 年"],
                  ["质保范围", data.brand.warrantyScope],
                ].map(([k, v]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <p>{v || "待厂家确认"}</p>
                  </div>
                ))}
              </div>
              <Action onClick={() => nav("/app/service")}>
                咨询质保与售后
                <ArrowUpRight size={16} />
              </Action>
            </>
          )}
        </div>
      )}
      {o.demo && (
        <p className="site-demo-note">
          当前为样板订单。参考视频用于流程演示，不代表本单实拍。
        </p>
      )}
      {file && <FileViewer file={file} onClose={() => setFile(null)} />}
    </>
  );
}
function WebsiteService({ nav }: any) {
  const { data, loading, error, reload } = useResource<Data | null>(
    "/public/chat",
    null,
    2000,
    true,
  );
  return (
    <div className="site-page service-page">
      <div className="site-page-heading">
        <div>
          <h1>有问题，直接聊。</h1>
          <p>产品咨询、使用问题、售后服务，品牌客服为您接待。</p>
        </div>
        <span>
          <ShieldCheck size={17} />
          菲亚达品牌服务
        </span>
      </div>
      <div className="customer-chat-layout">
        <aside className="customer-service-info">
          <div className="service-emblem">
            <Headphones size={36} strokeWidth={1.3} />
          </div>
          <h2>菲亚达品牌客服</h2>
          <p>
            把问题告诉我们，
            <br />
            我们认真对待每一份反馈。
          </p>
          <div className="service-divider" />
          <h3>您可以发送</h3>
          <ul>
            <li>
              <MessageSquare size={17} />
              文字描述
            </li>
            <li>
              <Image size={17} />
              现场图片
            </li>
            <li>
              <Film size={17} />
              问题视频
            </li>
          </ul>
          <p className="service-reply-hint">
            消息会保存至当前客户会话。客服接待后将在右侧回复。
          </p>
          {data?.orders.length > 0 && (
            <div className="service-order-link">
              <span>已关联订单</span>
              {data?.orders.map((o: Data) => (
                <button key={o.id} onClick={() => nav("/app/order/" + o.token)}>
                  {o.code}
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          )}
        </aside>
        <section className="customer-chat-panel">
          <header>
            <div className="chat-brand-avatar">菲</div>
            <div>
              <h2>菲亚达品牌客服</h2>
              <p>人工接待 · 历史消息持续保存</p>
            </div>
            <span className="connection-status">
              <i />
              会话已连接
            </span>
          </header>
          {loading ? (
            <Load />
          ) : error && !data ? (
            <ErrorBox message={error} retry={reload} />
          ) : (
            <>
              <ErrorBox message={error} retry={reload} />
              <ChatWindow
                messages={data?.messages || []}
                customer
                reload={reload}
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
function WebsiteProfile({ nav }: any) {
  const { data, loading, error, reload } = useResource<Data | null>(
    "/public/client/profile",
    null,
    0,
    true,
  );
  const [form, setForm] = useState<Data>({ name: "", phone: "", address: "" }),
    [saving, setSaving] = useState(false),
    [notice, setNotice] = useState(""),
    [saveError, setSaveError] = useState("");
  useEffect(() => {
    if (data) setForm(data.profile);
  }, [data]);
  if (loading) return <Load />;
  if (error)
    return (
      <div className="site-page">
        <ErrorBox message={error} retry={reload} />
      </div>
    );
  return (
    <div className="site-page profile-page">
      <div className="site-page-heading">
        <div>
          <h1>我的资料</h1>
          <p>客户基本信息由厂家维护，修改资料可直接联系客服。</p>
        </div>
        <span>
          <LockKeyhole size={16} />
          个人资料仅供授权工作人员使用
        </span>
      </div>
      <div className="profile-layout">
        <aside className="profile-aside">
          <div className="profile-avatar">
            <UserRound size={42} strokeWidth={1.1} />
          </div>
          <h2>{data?.profile.name}</h2>
          <p>菲亚达客户</p>
          <div>
            <ShieldCheck size={19} />
            <span>您的专属服务档案</span>
          </div>
        </aside>
        <section className="profile-form-panel">
          <h2>基本信息</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              setNotice("");
              setSaveError("");
              try {
                await customerRequest("/public/client/profile", {
                  method: "PUT",
                  body: JSON.stringify({
                    name: form.name,
                    phone: form.phone,
                    address: form.address,
                  }),
                });
                setNotice("客户资料已保存");
                reload();
              } catch (e: any) {
                setSaveError(e.message);
              } finally {
                setSaving(false);
              }
            }}
          >
            <label>
              姓名 / 称呼
              <input
                readOnly={!!data?.profile.managed}
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                maxLength={40}
              />
            </label>
            <label>
              联系电话
              <input
                readOnly={!!data?.profile.managed}
                type="tel"
                pattern="1[0-9]{10}|"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="方便客服与您联系"
              />
            </label>
            <label className="wide">
              联系地址
              <input
                readOnly={!!data?.profile.managed}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                maxLength={240}
                placeholder="选填"
              />
            </label>
            <div className="profile-form-actions wide">
              <ErrorBox message={saveError} />
              {notice && (
                <span className="save-success">
                  <CircleCheck size={16} />
                  {notice}
                </span>
              )}
              {data?.profile.managed ? (
                <Action type="button" onClick={() => nav("/app/service")}>
                  联系客服修改资料
                </Action>
              ) : (
                <Action disabled={saving}>
                  {saving ? "保存中…" : "保存资料"}
                </Action>
              )}
            </div>
          </form>
        </section>
      </div>
      <section className="profile-orders">
        <div>
          <h2>我的订单</h2>
          <p>名下订单由工厂录入，新增订单会显示在同一个客户入口。</p>
        </div>
        {data?.orders.length ? (
          data.orders.map((o: Data) => (
            <button
              className="profile-order-row"
              onClick={() => nav("/app/order/" + o.token)}
              key={o.id}
            >
              <Package size={25} strokeWidth={1.3} />
              <div>
                <h3>{o.product}</h3>
                <span>
                  {o.code} · {o.base}
                </span>
              </div>
              <span className="website-status">{o.status}</span>
              <ArrowUpRight size={20} />
            </button>
          ))
        ) : (
          <div className="profile-no-orders">
            <ClipboardList size={26} strokeWidth={1.2} />
            <span>暂未关联订单</span>
            <button onClick={() => nav("/app/trace")}>
              打开专属订单
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </section>
      <p className="site-demo-note">
        客户专属码可在不同设备打开同一份档案，无需注册或登录。请妥善保管专属码。
      </p>
    </div>
  );
}
