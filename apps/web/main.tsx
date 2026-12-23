import CustomerCodePrinter from "./customer-code-printer";
import AdminPageHeading from "./admin-page-heading";
import OrderWorkspace from "./order-workspace";
import CustomerWebsite from "./customer-website";
import {
  StaffChats,
  ClientsPage,
  ServiceStats,
  ClientEditor,
} from "./staff-service";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  ClipboardList,
  Film,
  Images,
  Wrench,
  Users,
  Settings,
  ChartNoAxesCombined,
  ArrowUpRight,
  ArrowRight,
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  LogOut,
  Bell,
  Package,
  ScanLine,
  ShieldCheck,
  Clock3,
  CircleCheck,
  Download,
  X,
  Upload,
  Play,
  Phone,
  House,
  Grid2X2,
  UserRound,
  MessageSquare,
  FileCheck2,
  Eye,
  Pencil,
  Trash2,
  Check,
  LoaderCircle,
  Menu,
  Copy,
  QrCode,
  CalendarDays,
  MapPin,
  Building2,
  ExternalLink,
  LockKeyhole,
  CircleHelp,
  PanelLeftClose,
  ImagePlus,
  Printer,
  RefreshCw,
  AlertCircle,
  Info,
} from "lucide-react";
import "./styles.css";

type Dict = Record<string, any>;
type Order = Dict & {
  id: string;
  code: string;
  token: string;
  owner: string;
  product: string;
  status: string;
  base: string;
  created: string;
};
type Stage = Dict & {
  id: string;
  name: string;
  status: string;
  note: string;
  completedAt: string;
  media: Dict[];
};
type Item = Dict & {
  id: string;
  type: string;
  title: string;
  image: string;
  visible: boolean;
};
let notifyGlobal = (text: string, kind = "success") => {};
async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const r = await fetch("/api" + path, {
    ...options,
    headers:
      options.body instanceof FormData
        ? options.headers
        : { "Content-Type": "application/json", ...options.headers },
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "请求失败，请稍后重试");
  return data;
}
const json = (data: any) => JSON.stringify(data);
const date = (v: string) =>
  v
    ? new Date(v).toLocaleDateString("zh-CN", {
        month: "2-digit",
        day: "2-digit",
      })
    : "—";
const fullDate = (v: string) =>
  v ? new Date(v).toLocaleString("zh-CN", { hour12: false }) : "—";
function useData<T = any>(path: string, initial: T) {
  const [data, setData] = useState<T>(initial),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    api<T>(path)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [path, version]);
  return {
    data,
    setData,
    loading,
    error,
    reload: () => setVersion((v) => v + 1),
  };
}
function Button({
  children,
  onClick,
  variant = "",
  className = "",
  ...props
}: any) {
  return (
    <button
      className={`btn ${variant} ${className}`}
      onClick={onClick}
      {...props}
    >
      {children}
    </button>
  );
}
function IconButton({ icon: Icon, label, ...props }: any) {
  return (
    <button className="icon-btn" aria-label={label} title={label} {...props}>
      <Icon size={18} />
    </button>
  );
}
function Badge({ children }: any) {
  const k = ["已完成", "已交付", "completed", "启用"].includes(children)
    ? "green"
    : ["生产中", "处理中", "processing"].includes(children)
      ? "blue"
      : ["待受理", "待生产", "待交付"].includes(children)
        ? "amber"
        : "gray";
  return (
    <span className={`badge ${k}`}>
      <i />
      {children === "completed"
        ? "已完成"
        : children === "processing"
          ? "进行中"
          : children === "pending"
            ? "待开始"
            : children}
    </span>
  );
}
function Empty({
  title = "暂无记录",
  text = "相关内容将在这里展示",
  action,
}: any) {
  return (
    <div className="empty">
      <Package size={32} strokeWidth={1.3} />
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
function Loading() {
  return (
    <div className="loading">
      <LoaderCircle className="spin" size={22} />
      正在加载
    </div>
  );
}
function Failure({ error, reload }: any) {
  return (
    <div className="failure">
      <AlertCircle size={20} />
      <span>{error}</span>
      <Button variant="ghost" onClick={reload}>
        重新加载
      </Button>
    </div>
  );
}
function Field({ label, children, wide = false, help }: any) {
  return (
    <label className={`field ${wide ? "wide" : ""}`}>
      <span>{label}</span>
      {children}
      {help && <small>{help}</small>}
    </label>
  );
}
function Select({ value, onChange, options, ...props }: any) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...props}>
      {options.map((o: any) => (
        <option
          key={typeof o === "string" ? o : o.value}
          value={typeof o === "string" ? o : o.value}
        >
          {typeof o === "string" ? o : o.label}
        </option>
      ))}
    </select>
  );
}
function Modal({ title, subtitle, children, onClose, wide = false }: any) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const last = document.activeElement as HTMLElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const elements = dialog.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,select,textarea,a,[tabindex="0"]',
        );
        if (!elements?.length) return;
        const first = elements[0],
          last = elements[elements.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handle);
      last?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal ${wide ? "wide-modal" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={dialog}
      >
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <IconButton icon={X} label="关闭" onClick={onClose} />
        </header>
        {children}
      </div>
    </div>
  );
}
async function saveAction(fn: () => Promise<any>, success = "已保存") {
  try {
    await fn();
    notifyGlobal(success);
    return true;
  } catch (e: any) {
    notifyGlobal(e.message, "error");
    return false;
  }
}
function ToastHost() {
  const [toast, setToast] = useState({ text: "", kind: "success" });
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    notifyGlobal = (text, kind = "success") => {
      clearTimeout(t);
      setToast({ text, kind });
      t = setTimeout(() => setToast({ text: "", kind: "success" }), 3800);
    };
    return () => clearTimeout(t);
  }, []);
  return toast.text ? (
    <div className={`toast ${toast.kind}`} role="status">
      {toast.kind === "error" ? (
        <AlertCircle size={18} />
      ) : (
        <CircleCheck size={18} />
      )}{" "}
      {toast.text}
    </div>
  ) : null;
}
function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const f = () => setPath(location.pathname);
    addEventListener("popstate", f);
    return () => removeEventListener("popstate", f);
  }, []);
  function nav(p: string) {
    history.pushState({}, "", p);
    setPath(p.split("?")[0]);
    window.scrollTo(0, 0);
  }
  return (
    <>
      {path.startsWith("/app") ? (
        <CustomerWebsite path={path} nav={nav} />
      ) : (
        <AdminApp path={path} nav={nav} />
      )}
      <ToastHost />
    </>
  );
}

const navItems = [
  { key: "overview", label: "工作台", icon: LayoutDashboard },
  { key: "media", label: "订单与溯源", icon: ClipboardList },
  { key: "content", label: "品牌与内容", icon: Images },
  { key: "chats", label: "客服会话", icon: MessageSquare },
  { key: "tickets", label: "内部售后", icon: Wrench },
  { key: "clients", label: "客户管理", icon: UserRound },
  { key: "analytics", label: "数据统计", icon: ChartNoAxesCombined },
  { key: "users", label: "账号与权限", icon: Users },
  { key: "settings", label: "平台设置", icon: Settings },
];
export function AdminApp({ path, nav }: any) {
  const {
    data: user,
    loading,
    error,
    reload,
  } = useData<Dict | null>("/auth/me", null);
  const [menu, setMenu] = useState(false),
    [help, setHelp] = useState(false);
  const routeKey = path.split("/")[2] || "overview";
  const key = routeKey === "orders" ? "media" : routeKey;
  if (loading) return <Loading />;
  if (error || !user) return <Login onDone={reload} />;
  const allowed = navItems.filter(
    (n) =>
      user.role === "admin" ||
      (user.role === "operator" &&
        ["overview", "media", "analytics"].includes(n.key)) ||
      (user.role === "service" &&
        [
          "overview",
          "media",
          "chats",
          "tickets",
          "clients",
          "analytics",
        ].includes(n.key)),
  );
  const current = allowed.find((n) => n.key === key) || allowed[0];
  return (
    <div className="admin-shell">
      <aside className={`sidebar ${menu ? "open" : ""}`}>
        <a
          className="brand-logo"
          href="/admin/overview"
          onClick={(e) => {
            e.preventDefault();
            nav("/admin/overview");
          }}
        >
          <img src="/assets/logo.jpg" alt="FIADAR 菲亚达门窗" />
          <span>品牌与售后服务平台</span>
        </a>
        <div className="workspace-label">
          工厂管理中心<span>工作空间</span>
        </div>
        <nav>
          {allowed.map((n) => (
            <button
              key={n.key}
              className={n.key === current.key ? "active" : ""}
              onClick={() => {
                nav("/admin/" + n.key);
                setMenu(false);
              }}
            >
              <n.icon size={19} />
              {n.label}
              {n.key === "tickets" && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="customer-link"
            onClick={() => window.open("/app", "_blank")}
          >
            <ScanLine size={18} />
            <span>
              打开客户网站<small>查看客户侧体验</small>
            </span>
            <ArrowUpRight size={17} />
          </button>
          <button className="help-link" onClick={() => setHelp(true)}>
            <CircleHelp size={17} />
            操作指南
            <ArrowUpRight size={15} />
          </button>
          <div className="version">
            <i />
            本地运行中<span>V 0.4.5</span>
          </div>
        </div>
      </aside>
      {menu && <div className="menu-shade" onClick={() => setMenu(false)} />}
      <div className="admin-body">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-btn"
              aria-label="打开导航"
              onClick={() => setMenu(!menu)}
            >
              <Menu size={20} />
            </button>
            <span>工作空间</span>
            <ChevronRight size={14} />
            <strong>{current.label}</strong>
          </div>
          <div id="admin-page-actions" className="admin-page-actions" />
          <div className="topbar-right">
            <span className="local-chip">
              <i />
              本地体验版
            </span>
            <button
              className="notification"
              aria-label="查看待处理工单"
              onClick={() =>
                nav(
                  "/admin/" + (user.role === "operator" ? "media" : "tickets"),
                )
              }
            >
              <Bell size={19} />
              <i />
            </button>
            <div className="user-avatar">{user.name.slice(0, 1)}</div>
            <span className="user-name">
              {user.name}
              <small>
                {user.role === "admin"
                  ? "超级管理员"
                  : user.role === "operator"
                    ? "车间操作员"
                    : "售后专员"}
              </small>
            </span>
            <IconButton
              icon={LogOut}
              label="退出登录"
              onClick={async () => {
                await api("/auth/logout", { method: "POST" });
                reload();
              }}
            />
          </div>
        </header>
        <main className="admin-main">
          {current.key === "overview" ? (
            <Dashboard nav={nav} user={user} />
          ) : current.key === "media" ? (
            <UnifiedOrdersPage user={user} />
          ) : current.key === "chats" ? (
            <StaffChats nav={nav} />
          ) : current.key === "clients" ? (
            <ClientsPage nav={nav} user={user} />
          ) : current.key === "tickets" ? (
            <TicketsPage />
          ) : current.key === "content" ? (
            <ContentPage />
          ) : current.key === "analytics" ? (
            <Analytics />
          ) : current.key === "users" ? (
            <UsersPage />
          ) : (
            <SettingsPage />
          )}
          <footer className="admin-footer">
            <span>菲亚达门窗 · 让品质有迹可循</span>
            <span>订单溯源与品牌售后平台</span>
          </footer>
        </main>
      </div>
      {help && (
        <Modal
          title="平台操作指南"
          subtitle="从建档到售后，连接每一份信任"
          onClose={() => setHelp(false)}
        >
          <div className="guide">
            <ol>
              <li>
                <b>建立订单档案</b>
                <p>
                  在订单与溯源左侧选择客户，新建订单并填写产品、基地和交付信息。
                </p>
              </li>
              <li>
                <b>上传工序记录</b>
                <p>
                  在订单与溯源右侧打开订单，按工序上传实拍视频、图片并更新状态。
                </p>
              </li>
              <li>
                <b>生成专属二维码</b>
                <p>
                  从订单详情下载网页溯源码。正式微信小程序码需要配置企业账号。
                </p>
              </li>
              <li>
                <b>处理售后</b>
                <p>客户提交报修后，在售后工单分派人员、更新进度并填写结果。</p>
              </li>
            </ol>
            <p className="note">
              当前样板订单及场景图片仅用于演示。正式数据可通过后台录入；微信登录、云存储、转码与审核接入说明见项目文档。
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Login({ onDone }: any) {
  const [username, setUsername] = useState("admin"),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  return (
    <div className="login-screen">
      <div className="login-image">
        <img src="/assets/living.jpg" alt="通透的客厅与门窗场景" />
        <div>
          <img src="/assets/logo.jpg" alt="菲亚达" />
          <h1>
            让品质有迹可循。
            <br />
            让服务始终相伴。
          </h1>
          <p>菲亚达门窗 · 品牌与售后服务平台</p>
        </div>
      </div>
      <div className="login-form">
        <div className="login-content">
          <span className="small-brand">FIADAR / 工厂管理中心</span>
          <h2>欢迎回来</h2>
          <p>登录工作空间，连接生产与每一个家。</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setErr("");
              try {
                await api("/auth/login", {
                  method: "POST",
                  body: json({ username, password }),
                });
                onDone();
              } catch (e: any) {
                setErr(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="账号">
              <input
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入管理账号"
              />
            </Field>
            <Field label="密码">
              <input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
              />
            </Field>
            {err && <p className="form-error">{err}</p>}
            <Button type="submit" disabled={busy} className="full">
              {busy ? <LoaderCircle className="spin" size={17} /> : null}
              登录管理平台
              <ArrowRight size={17} />
            </Button>
          </form>
          <div className="demo-login">
            <Info size={16} />
            <div>
              本地演示账号 <b>admin</b>
              <br />
              密码 <code>FydDemo!2026</code>
              <small>仅供本地体验，正式环境需设置独立密码。</small>
            </div>
            <button
              onClick={() => {
                setUsername("admin");
                setPassword("FydDemo!2026");
              }}
            >
              填入
            </button>
          </div>
          <a href="/app" className="text-link">
            进入客户侧体验
            <ArrowUpRight size={16} />
          </a>
        </div>
        <p className="login-footer">FIADAR DOORS AND WINDOWS</p>
      </div>
    </div>
  );
}
function PageTitle({ title, subtitle, children }: any) {
  return (
    <AdminPageHeading title={title} subtitle={subtitle}>
      {children}
    </AdminPageHeading>
  );
}
function WindowDrawing() {
  return (
    <svg viewBox="0 0 310 184" aria-hidden="true">
      <defs>
        <linearGradient id="pane" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#e5eee8" />
          <stop offset="1" stopColor="#a7c3b4" />
        </linearGradient>
      </defs>
      <path d="M56 158 280 137 249 166 32 180Z" fill="#d5ded5" />
      <g stroke="#345c4d" strokeWidth="3" strokeLinejoin="round">
        <path d="M77 26 255 12 255 143 77 161Z" fill="#f2f4ea" />
        <path d="M85 34 245 22 245 134 85 149Z" fill="url(#pane)" />
        <path d="m164 27 0 115M85 91l160-13" />
        <path d="M85 34 141 49 141 148 85 149Z" fill="#edf2e8" />
        <path d="M92 44 131 55 131 136 92 137Z" fill="#b7cdc0" />
        <path d="m146 90 6-1" strokeWidth="4" />
        <path d="M72 27 77 26 77 161 72 157Z" fill="#234a3e" />
      </g>
      <path d="m177 36 50-4-48 38Z" fill="#fff" opacity=".4" />
      <g fill="#a2b69e">
        <path d="M26 166c-3-21 0-51 9-69 7 15 9 44-1 67Z" />
        <path d="M27 166c-15-9-24-26-23-40 14 2 25 17 26 40Z" />
        <path d="M32 166c11-18 17-28 33-33-2 17-13 30-28 34Z" />
      </g>
      <path d="M15 163h33l-4 18H20Z" fill="#b3bfa8" />
    </svg>
  );
}
function Dashboard({ nav, user }: any) {
  const {
    data: d,
    loading,
    error,
    reload,
  } = useData<Dict | null>("/dashboard", null);
  const [newOrder, setNewOrder] = useState(false);
  if (loading) return <Loading />;
  if (error) return <Failure error={error} reload={reload} />;
  if (!d) return null;
  return (
    <>
      <PageTitle title="工作台" subtitle="从生产到交付，每一份信任都有记录。">
        <span className="date-pill">
          <CalendarDays size={16} />
          {new Date().toLocaleDateString("zh-CN", {
            year: "numeric",
            month: "long",
            day: "numeric",
            weekday: "long",
          })}
        </span>
        {user.role === "admin" && (
          <Button onClick={() => setNewOrder(true)}>
            <Plus size={17} />
            新建订单
          </Button>
        )}
      </PageTitle>
      <ServiceStats />
      <section className="welcome-banner">
        <div>
          <div className="greeting">{user.name}，工作顺利。</div>
          <h2>
            每一道工序，
            <br />
            都是对家的认真。
          </h2>
          <p>连接工厂与业主，让品质看得见，让服务有回应。</p>
          <button className="banner-link" onClick={() => nav("/admin/media")}>
            查看订单与溯源
            <ArrowRight size={16} />
          </button>
        </div>
        <div className="banner-art">
          <span className="art-caption">
            FIADAR
            <br />
            CRAFTED FOR YOUR HOME
          </span>
          <WindowDrawing />
          <span className="art-note">一窗一档 · 全程可溯</span>
        </div>
      </section>
      <div className="stats-grid">
        {[
          {
            label: "订单总数",
            v: d.totalOrders,
            icon: ClipboardList,
            note: "已建立的专属产品档案",
            color: "green",
          },
          {
            label: "生产中订单",
            v: d.inProduction,
            icon: Package,
            note: "持续更新工序记录",
            color: "blue",
          },
          {
            label: "溯源访问次数",
            v: d.scans,
            icon: ScanLine,
            note: "客户扫码与档案浏览",
            color: "green",
          },
          {
            label: "待处理售后",
            v: d.pendingTickets,
            icon: Wrench,
            note: "待受理及处理中的工单",
            color: "amber",
          },
        ].map((s) => (
          <div className="stat" key={s.label}>
            <div className="stat-top">
              <span>{s.label}</span>
              <span className={`stat-icon ${s.color}`}>
                <s.icon size={19} />
              </span>
            </div>
            <div className="stat-number">
              {s.v}
              <span>{s.label.includes("次数") ? "次" : "单"}</span>
            </div>
            <p>{s.note}</p>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel recent-orders">
          <PanelHeader
            title="最近订单"
            sub="跟进订单的生产与交付"
            action={
              <button onClick={() => nav("/admin/media")}>
                全部订单
                <ArrowRight size={15} />
              </button>
            }
          />
          <OrderTable
            orders={d.orders}
            compact
            onOpen={() => nav("/admin/media")}
          />
        </section>
        <section className="panel quick-panel">
          <PanelHeader title="快捷操作" sub="让日常工作更高效" />
          <div className="quick-grid">
            {[
              {
                icon: Plus,
                text: "新建订单",
                sub: "建立溯源档案",
                action: () =>
                  user.role === "admin"
                    ? setNewOrder(true)
                    : nav("/admin/media"),
              },
              {
                icon: Upload,
                text: "上传工序",
                sub: "更新生产记录",
                action: () => nav("/admin/media"),
              },
              {
                icon: QrCode,
                text: "生成溯源码",
                sub: "一单一码交付",
                action: () => nav("/admin/media"),
              },
              {
                icon: Wrench,
                text: "处理售后",
                sub: "及时回应客户",
                action: () =>
                  nav(
                    "/admin/" +
                      (user.role === "operator" ? "media" : "tickets"),
                  ),
              },
            ].map((s) => (
              <button key={s.text} onClick={s.action}>
                <s.icon size={21} />
                <b>{s.text}</b>
                <span>{s.sub}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="panel trend-panel">
          <PanelHeader
            title="溯源访问趋势"
            sub="最近 7 天的档案访问记录"
            action={
              <span className="chart-legend">
                <i />
                溯源访问
              </span>
            }
          />
          <TrendChart rows={d.trend} />
        </section>
        <section className="panel tickets-summary">
          <PanelHeader
            title={user.role === "operator" ? "生产基地" : "待处理售后"}
            sub={
              user.role === "operator"
                ? "双基地订单分布"
                : "每一份反馈，都值得认真对待"
            }
            action={
              <button
                onClick={() =>
                  nav(
                    "/admin/" +
                      (user.role === "operator" ? "orders" : "tickets"),
                  )
                }
              >
                查看
                <ArrowRight size={15} />
              </button>
            }
          />
          {user.role === "operator" ? (
            d.bases.map((b: Dict) => (
              <div className="base-row" key={b.base}>
                <Building2 size={21} />
                <span>{b.base}</span>
                <b>{b.count} 单</b>
              </div>
            ))
          ) : d.tickets.length ? (
            d.tickets.map((t: Dict) => (
              <button
                className="ticket-brief"
                key={t.id}
                onClick={() => nav("/admin/tickets")}
              >
                <div className="ticket-icon">
                  <Wrench size={17} />
                </div>
                <div>
                  <b>{t.type}</b>
                  <span>{t.description}</span>
                </div>
                <Badge>{t.status}</Badge>
              </button>
            ))
          ) : (
            <Empty title="目前没有待处理工单" text="客户反馈将在这里展示" />
          )}
          <div className="service-note">
            <ShieldCheck size={18} />
            <span>从交付开始，让安心一直延续。</span>
          </div>
        </section>
      </div>
      {d.demo && (
        <p className="demo-note">
          <Info size={14} />
          当前包含样板订单，数据用于演示平台流程。
        </p>
      )}
      {newOrder && (
        <OrderForm
          onClose={() => setNewOrder(false)}
          onSaved={() => {
            setNewOrder(false);
            reload();
          }}
        />
      )}
    </>
  );
}
function PanelHeader({ title, sub, action }: any) {
  return (
    <div className="panel-header">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </div>
  );
}
function TrendChart({ rows }: any) {
  const max = Math.max(4, ...rows.map((r: Dict) => r.count));
  const points = rows
    .map(
      (r: Dict, i: number) => `${45 + i * 78},${137 - (r.count / max) * 108}`,
    )
    .join(" ");
  const empty = rows.every((r: Dict) => !r.count);
  return (
    <div className="trend-chart">
      <svg
        viewBox="0 0 555 175"
        role="img"
        aria-label={
          empty
            ? "最近七天暂无溯源访问"
            : rows.map((r: Dict) => `${r.label}：${r.count}次`).join("，")
        }
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1="40"
              x2="530"
              y1={137 - i * 27}
              y2={137 - i * 27}
              stroke="#e9eeeb"
              strokeDasharray="4 5"
            />
            <text x="24" y={141 - i * 27} textAnchor="end">
              {Math.round((max * i) / 4)}
            </text>
          </g>
        ))}
        <polyline
          points={points}
          fill="none"
          stroke="#2c725a"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {rows.map((r: Dict, i: number) => (
          <g key={i}>
            <circle
              cx={45 + i * 78}
              cy={137 - (r.count / max) * 108}
              r="3"
              fill="#2c725a"
            />
            <text x={45 + i * 78} y="165" textAnchor="middle">
              {r.label}
            </text>
          </g>
        ))}
      </svg>
      {empty && (
        <span className="chart-empty">暂无访问记录，客户浏览后自动统计</span>
      )}
    </div>
  );
}
function OrderTable({ orders, onOpen, compact = false }: any) {
  return orders.length ? (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>订单 / 客户</th>
            <th>产品系列</th>
            {!compact && <th>生产基地</th>}
            <th>订单状态</th>
            {!compact && <th>预计交付</th>}
            <th className="right">操作</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o: Order) => (
            <tr key={o.id}>
              <td>
                <button className="order-code" onClick={() => onOpen(o)}>
                  {o.code}
                </button>
                <span className="table-secondary">
                  {o.owner}
                  {o.demo && <span className="sample-text">样板</span>}
                </span>
              </td>
              <td>
                <span className="product-cell">{o.product}</span>
                {compact && <span className="table-secondary">{o.base}</span>}
              </td>
              {!compact && <td>{o.base}</td>}
              <td>
                <Badge>{o.status}</Badge>
              </td>
              {!compact && <td>{o.delivery || "待确认"}</td>}
              <td className="right">
                <button className="table-link" onClick={() => onOpen(o)}>
                  查看
                  <ChevronRight size={14} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty title="还没有订单" text="建立第一份订单档案，开始生产溯源。" />
  );
}
function UnifiedOrdersPage({ user }: any) {
  const query = new URLSearchParams(location.search);
  const [create, setCreate] = useState(
    user.role === "admin" && query.get("create") === "1",
  );
  const [createCustomer, setCreateCustomer] = useState(
    query.get("customer") || "",
  );
  const [selected, setSelected] = useState(""),
    [batch, setBatch] = useState(false),
    [archiving, setArchiving] = useState<Dict | null>(null),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  const refresh = () => setRevision((v) => v + 1);
  return (
    <>
      <OrderWorkspace
        user={user}
        revision={revision}
        onCreate={(customerId) => {
          setCreateCustomer(customerId);
          setCreate(true);
        }}
        onOpen={(o) => setSelected(o.id)}
        onPrint={() => setBatch(true)}
        onArchive={(o) => setArchiving(o)}
      />
      {create && (
        <OrderForm
          initialClientId={createCustomer}
          onClose={() => setCreate(false)}
          onSaved={() => {
            setCreate(false);
            refresh();
          }}
        />
      )}
      {selected && (
        <OrderDetail
          key={selected}
          id={selected}
          user={user}
          onClose={() => {
            setSelected("");
            refresh();
          }}
        />
      )}
      {batch && <CustomerCodePrinter onClose={() => setBatch(false)} />}
      {archiving && (
        <Modal
          title="归档这笔订单？"
          subtitle={archiving.code + " · " + archiving.product}
          onClose={() => {
            if (!busy) setArchiving(null);
          }}
        >
          <div className="form-body">
            <p>
              归档后可以通过“已归档”状态和建单时间筛选查询。客户固定码及订单的生产资料继续保留。
            </p>
          </div>
          <div className="modal-actions">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setArchiving(null)}
            >
              取消
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const ok = await saveAction(
                  () =>
                    api("/orders/" + archiving.id, {
                      method: "PUT",
                      body: json({ ...archiving, status: "已归档" }),
                    }),
                  "订单已归档",
                );
                setBusy(false);
                if (ok) {
                  setArchiving(null);
                  refresh();
                }
              }}
            >
              {busy ? "正在归档…" : "确认归档"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
const emptyOrder = {
  clientId: "",
  owner: "",
  phone: "",
  address: "",
  layout: "",
  product: "",
  profile: "",
  glass: "",
  hardware: "",
  base: "佛山基地",
  status: "待生产",
  delivery: "",
  shippedAt: "",
  warrantyStart: "",
  warrantyYears: 10,
  quality: "",
};
function OrderForm({ order, initialClientId = "", onClose, onSaved }: any) {
  const [form, setForm] = useState<Dict>(
      order
        ? { ...emptyOrder, ...order }
        : { ...emptyOrder, clientId: initialClientId },
    ),
    [busy, setBusy] = useState(false),
    [newClient, setNewClient] = useState(false);
  const { data: allClients, reload: reloadClients } = useData<Dict[]>(
    "/clients",
    [],
  );
  const clients = allClients.filter((c) => c.managed);
  const chooseClient = (id: string) => {
    const c = clients.find((c) => c.id === id);
    setForm((f) => ({
      ...f,
      clientId: id,
      ...(c ? { owner: c.name, phone: c.phone, address: c.address } : {}),
    }));
  };
  useEffect(() => {
    if (!order && form.clientId && !form.owner) {
      const c = clients.find((c) => c.id === form.clientId);
      if (c)
        setForm((f) => ({
          ...f,
          owner: c.name,
          phone: c.phone,
          address: c.address,
        }));
    }
  }, [allClients]);
  const field = (
    key: string,
    label: string,
    type = "text",
    required = false,
  ) => (
    <Field key={key} label={label}>
      <input
        type={type}
        required={required}
        value={form[key] ?? ""}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </Field>
  );
  return (
    <Modal
      title={order ? "编辑订单档案" : "新建订单档案"}
      subtitle="先选择客户，再录入生产订单。同一客户的订单共用固定二维码。"
      onClose={onClose}
      wide
    >
      {newClient && (
        <ClientEditor
          onClose={() => setNewClient(false)}
          onSaved={(c: Dict) => {
            setNewClient(false);
            reloadClients();
            if (c?.id)
              setForm((f) => ({
                ...f,
                clientId: c.id,
                owner: c.name,
                phone: c.phone,
                address: c.address,
              }));
          }}
        />
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await saveAction(
            () =>
              api(order ? "/orders/" + order.id : "/orders", {
                method: order ? "PUT" : "POST",
                body: json(form),
              }),
            "订单档案已保存",
          );
          setBusy(false);
          if (ok) onSaved();
        }}
      >
        <div className="form-body">
          <h3>客户与订单</h3>
          <div className="form-grid">
            <Field
              label="所属客户"
              wide
              help="订单必须归属客户；微信群信息在客户档案中维护。"
            >
              <div className="order-customer-selector">
                <select
                  aria-label="所属客户"
                  required
                  value={form.clientId}
                  onChange={(e) => chooseClient(e.target.value)}
                >
                  <option value="">请选择客户档案</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.groupName || c.phone || c.code}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setNewClient(true)}
                >
                  <Plus size={15} />
                  新建客户
                </Button>
              </div>
            </Field>
            {field("owner", "客户称呼", "text", true)}
            {field("phone", "联系手机", "tel", true)}
            {field("address", "安装地址")}
            {field("layout", "户型")}
            <Field label="生产基地">
              <Select
                value={form.base}
                onChange={(v: string) => setForm({ ...form, base: v })}
                options={["佛山基地", "湖北基地"]}
              />
            </Field>
            <Field label="订单状态">
              <Select
                value={form.status}
                onChange={(v: string) => setForm({ ...form, status: v })}
                options={["待生产", "生产中", "待交付", "已交付", "已归档"]}
              />
            </Field>
          </div>
          <h3>产品配置</h3>
          <div className="form-grid">
            {field("product", "产品系列", "text", true)}
            {field("profile", "型材配置")}
            {field("glass", "玻璃配置")}
            {field("hardware", "五金配置")}
          </div>
          <h3>交付与质保</h3>
          <div className="form-grid">
            {field("delivery", "预计交付", "date")}
            {field("shippedAt", "出厂日期", "date")}
            {field("warrantyStart", "质保起算日期", "date")}
            {field("warrantyYears", "质保年限", "number")}
            <Field label="质检记录" wide>
              <textarea
                rows={3}
                value={form.quality}
                onChange={(e) => setForm({ ...form, quality: e.target.value })}
              />
            </Field>
          </div>
        </div>
        <div className="modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <LoaderCircle className="spin" size={16} />}保存档案
          </Button>
        </div>
      </form>
    </Modal>
  );
}
function OrderDetail({ id, user, onClose }: any) {
  const { data, loading, error, reload } = useData<Dict | null>(
    "/orders/" + id,
    null,
  );
  const [tab, setTab] = useState("工序记录"),
    [edit, setEdit] = useState(false);
  if (loading)
    return (
      <Modal title="订单档案" onClose={onClose}>
        <Loading />
      </Modal>
    );
  if (error)
    return (
      <Modal title="订单档案" onClose={onClose}>
        <Failure error={error} reload={reload} />
      </Modal>
    );
  if (!data) return null;
  const o = data.order;
  return (
    <>
      <Modal
        title={o.code}
        subtitle={`${o.owner} · ${o.product} · ${o.base}`}
        onClose={onClose}
        wide
      >
        <div className="detail-top">
          <Badge>{o.status}</Badge>
          {o.demo && <span className="muted">样板订单</span>}
          <div className="spacer" />
          {user.role === "admin" && (
            <Button variant="secondary" onClick={() => setEdit(true)}>
              <Pencil size={15} />
              编辑档案
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => window.open("/app/trace/" + o.token, "_blank")}
          >
            <ExternalLink size={15} />
            客户视角
          </Button>
        </div>
        <div className="tabs">
          {[
            "工序记录",
            "订单配置",
            ...(user.role !== "service" ? ["专属二维码"] : []),
          ].map((t) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="detail-body">
          {tab === "工序记录" ? (
            <StageList
              stages={data.stages}
              editable={user.role !== "service"}
              reload={reload}
            />
          ) : tab === "订单配置" ? (
            <>
              <div className="detail-grid">
                {[
                  ["客户称呼", o.owner],
                  ["联系手机", o.phone],
                  ["安装地址", o.address],
                  ["户型", o.layout],
                  ["产品系列", o.product],
                  ["型材配置", o.profile],
                  ["玻璃配置", o.glass],
                  ["五金配置", o.hardware],
                  ["出厂日期", o.shippedAt],
                  ["质保起算", o.warrantyStart],
                  ["质保年限", o.warrantyYears + " 年"],
                  ["质检记录", o.quality],
                ].map(([k, v]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <b>{v || "待补充"}</b>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <QrPanel id={id} canManage={user.role === "admin"} />
          )}
        </div>
      </Modal>
      {edit && (
        <OrderForm
          order={o}
          onClose={() => setEdit(false)}
          onSaved={() => {
            setEdit(false);
            reload();
          }}
        />
      )}
    </>
  );
}
function StageList({ stages, editable, reload }: any) {
  const [editing, setEditing] = useState<Stage | null>(null),
    [busy, setBusy] = useState(""),
    [play, setPlay] = useState<Dict | null>(null),
    [removing, setRemoving] = useState<Dict | null>(null);
  async function upload(stage: Stage, file: File) {
    setBusy(stage.id);
    const body = new FormData();
    body.append("file", file);
    if (
      await saveAction(
        () => api("/stages/" + stage.id + "/media", { method: "POST", body }),
        "工序资料已上传",
      )
    )
      reload();
    setBusy("");
  }
  return (
    <>
      <div className="stage-list">
        {stages.map((s: Stage, i: number) => (
          <div className={`stage-item ${s.status}`} key={s.id}>
            <div className="stage-track">
              <span>
                {s.status === "completed" ? <Check size={15} /> : i + 1}
              </span>
              <i />
            </div>
            <div className="stage-content">
              <div className="stage-title">
                <h3>{s.name}</h3>
                <Badge>{s.status}</Badge>
                <span className="stage-date">
                  {s.completedAt || "时间待更新"}
                </span>
                {editable && (
                  <button className="table-link" onClick={() => setEditing(s)}>
                    编辑
                  </button>
                )}
              </div>
              {s.note && <p>{s.note}</p>}
              <div className="stage-media">
                {s.media.map((m: Dict) => (
                  <div className="media-file" key={m.id}>
                    <button onClick={() => setPlay(m)}>
                      {m.mime.startsWith("video") ? (
                        <Play size={18} />
                      ) : (
                        <Images size={18} />
                      )}
                      <span>
                        {m.name}
                        <small>{(m.size / 1024 / 1024).toFixed(1)} MB</small>
                      </span>
                    </button>
                    {editable && (
                      <IconButton
                        icon={Trash2}
                        label="删除资料"
                        onClick={() => setRemoving(m)}
                      />
                    )}
                  </div>
                ))}
                {editable && (
                  <label
                    className={`upload-inline ${busy === s.id ? "disabled" : ""}`}
                  >
                    <Upload size={15} />
                    {busy === s.id ? "上传中…" : "上传视频 / 图片"}
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,image/jpeg,image/png,image/webp"
                      disabled={!!busy}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) upload(s, f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
                {!s.media.length && !editable && (
                  <span className="muted small">工序影像待上传</span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      {editing && (
        <StageEditor
          stage={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {play && <MediaModal item={play} onClose={() => setPlay(null)} />}
      {removing && (
        <Modal
          title="删除这份工序资料？"
          subtitle="删除后该资料将从客户溯源档案中移除。"
          onClose={() => setRemoving(null)}
        >
          <div className="form-body">
            <p>{removing.name}</p>
          </div>
          <div className="modal-actions">
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              保留
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (
                  await saveAction(
                    () => api("/media/" + removing.id, { method: "DELETE" }),
                    "资料已删除",
                  )
                ) {
                  setRemoving(null);
                  reload();
                }
              }}
            >
              确认删除
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
function StageEditor({ stage, onClose, onSaved }: any) {
  const [f, setF] = useState({ ...stage }),
    [busy, setBusy] = useState(false);
  return (
    <Modal title={"更新工序 · " + stage.name} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          if (
            await saveAction(() =>
              api("/stages/" + stage.id, { method: "PUT", body: json(f) }),
            )
          )
            onSaved();
          setBusy(false);
        }}
      >
        <div className="form-body form-grid">
          <Field label="工序状态">
            <Select
              value={f.status}
              onChange={(v: string) => setF({ ...f, status: v })}
              options={[
                { value: "pending", label: "待开始" },
                { value: "processing", label: "进行中" },
                { value: "completed", label: "已完成" },
              ]}
            />
          </Field>
          <Field label="完成日期">
            <input
              type="date"
              value={f.completedAt}
              onChange={(e) => setF({ ...f, completedAt: e.target.value })}
            />
          </Field>
          <Field label="工序说明" wide>
            <textarea
              rows={4}
              value={f.note}
              onChange={(e) => setF({ ...f, note: e.target.value })}
            />
          </Field>
        </div>
        <div className="modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            取消
          </Button>
          <Button disabled={busy}>保存工序</Button>
        </div>
      </form>
    </Modal>
  );
}
function MediaModal({ item, onClose }: any) {
  return (
    <Modal title={item.name || item.title || "查看资料"} onClose={onClose} wide>
      <div className="media-view">
        {item.mime?.startsWith("video") ? (
          <video src={item.url} controls autoPlay playsInline />
        ) : (
          <img src={item.url || item.image} alt={item.name || item.title} />
        )}
      </div>
    </Modal>
  );
}
function QrPanel({ id, canManage }: any) {
  const { data, loading, error, reload } = useData<Dict | null>(
    "/orders/" + id + "/qr",
    null,
  );
  const [wecom, setWecom] = useState<Dict | null>(null),
    [wecomBusy, setWecomBusy] = useState(false),
    [wecomError, setWecomError] = useState("");
  async function generateWecom() {
    setWecomBusy(true);
    setWecomError("");
    try {
      setWecom(await api("/orders/" + id + "/wecom-qr", { method: "POST" }));
    } catch (e: any) {
      setWecomError(e.message || "企业微信产品码生成失败");
    } finally {
      setWecomBusy(false);
    }
  }
  if (loading) return <Loading />;
  if (error) return <Failure error={error} reload={reload} />;
  if (!data) return null;
  return (
    <div className="qr-panel">
      <div className="qr-paper">
        <img src="/assets/logo.jpg" alt="菲亚达门窗" />
        <h3>{data.customerName}的客户档案入口</h3>
        <img className="qr-image" src={data.qr} alt="客户专属二维码" />
        <b>{data.code}</b>
        <p>客户旧入口 · 查看该客户名下订单</p>
      </div>
      <div className="qr-actions">
        <Button
          onClick={() => {
            const a = document.createElement("a");
            a.href = data.qr;
            a.download = data.code + "-客户码.png";
            a.click();
          }}
        >
          <Download size={16} />
          下载客户码
        </Button>
        <Button
          variant="secondary"
          onClick={() => window.open(data.url, "_blank")}
        >
          <Eye size={16} />
          预览客户订单
        </Button>
      </div>
      <div className="qr-paper" style={{ marginTop: 24 }}>
        <img src="/assets/logo.jpg" alt="菲亚达门窗" />
        <h3>产品专属企业微信入口</h3>
        {wecom ? (
          <>
            <img className="qr-image" src={wecom.qr} alt="产品企业微信联系二维码" />
            <b>{wecom.orderCode}</b>
            <p>扫码添加菲亚达企业微信，欢迎信息将带您查看本产品生产记录。</p>
            <Button onClick={() => {
              const a = document.createElement("a");
              a.href = wecom.qr;
              a.download = wecom.orderCode + "-企业微信产品码.png";
              a.click();
            }}><Download size={16} />下载企业微信产品码</Button>
          </>
        ) : (
          <p>为当前订单生成独立联系码。客户添加企业微信后，会收到本订单的小程序溯源入口。</p>
        )}
        {canManage && <div className="qr-actions">
          <Button variant="secondary" disabled={wecomBusy} onClick={generateWecom}>
            {wecomBusy ? "正在连接企业微信…" : wecom ? "重新显示产品码" : "生成企业微信产品码"}
          </Button>
          {wecom && <Button variant="danger" disabled={wecomBusy} onClick={async () => {
            if (!window.confirm("停用后当前企业微信产品码和已发出的小程序入口都会失效，确定继续吗？")) return;
            try {
              await api("/orders/" + id + "/wecom-qr", { method: "DELETE" });
              setWecom(null);
              setWecomError("");
            } catch (e: any) {
              setWecomError(e.message || "停用失败");
            }
          }}>停用产品码</Button>}
        </div>}
        {wecomError && <div role="alert" className="error-box">{wecomError}</div>}
      </div>
    </div>
  );
}
function TicketsPage() {
  const {
    data: rows,
    loading,
    error,
    reload,
  } = useData<Dict[]>("/tickets", []);
  const [status, setStatus] = useState("全部工单"),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState<Dict | null>(null);
  const visible = rows.filter(
    (t) =>
      (status === "全部工单" || t.status === status) &&
      (t.type + t.description + t.order?.code + t.contact).includes(search),
  );
  return (
    <>
      <PageTitle
        title="内部售后"
        subtitle="由客服根据会话登记，分派人员、记录处理结果并归档。"
      >
        <span className="subtle-label">
          <ShieldCheck size={18} />
          {rows.filter((t) => t.status === "已完成").length} 份工单已完成
        </span>
      </PageTitle>
      <div className="panel">
        <div className="list-toolbar">
          <div className="segmented">
            {["全部工单", "待受理", "处理中", "已完成"].map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={status === s ? "active" : ""}
              >
                {s}
                <span>
                  {s === "全部工单"
                    ? rows.length
                    : rows.filter((t) => t.status === s).length}
                </span>
              </button>
            ))}
          </div>
          <div className="search-box">
            <Search size={17} />
            <input
              aria-label="搜索售后工单"
              placeholder="搜索客户、订单或问题"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        {loading ? (
          <Loading />
        ) : error ? (
          <Failure error={error} reload={reload} />
        ) : visible.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>问题 / 工单</th>
                  <th>关联客户与订单</th>
                  <th>提交时间</th>
                  <th>负责人</th>
                  <th>状态</th>
                  <th className="right">操作</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <b>{t.type}</b>
                      <span className="table-secondary truncate">
                        {t.description}
                      </span>
                    </td>
                    <td>
                      {t.contact}
                      <span className="table-secondary">{t.order?.code}</span>
                    </td>
                    <td>{date(t.created)}</td>
                    <td>{t.assignee || "待分派"}</td>
                    <td>
                      <Badge>{t.status}</Badge>
                    </td>
                    <td className="right">
                      <button
                        className="table-link"
                        onClick={() => setSelected(t)}
                      >
                        处理
                        <ChevronRight size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="暂无此类工单" text="客户提交的售后申请将在这里显示。" />
        )}
      </div>
      {selected && (
        <TicketEditor
          ticket={selected}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            reload();
          }}
        />
      )}
    </>
  );
}
function TicketEditor({ ticket: t, onClose, onSaved }: any) {
  const [f, setF] = useState({
      status: t.status,
      assignee: t.assignee || "",
      result: t.result || "",
      note: "",
    }),
    [busy, setBusy] = useState(false),
    [view, setView] = useState<Dict | null>(null);
  return (
    <>
      <Modal
        title={"售后处理 · " + t.type}
        subtitle={t.order?.code || t.id}
        onClose={onClose}
        wide
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            if (
              await saveAction(
                () => api("/tickets/" + t.id, { method: "PUT", body: json(f) }),
                "工单进度已更新",
              )
            )
              onSaved();
            setBusy(false);
          }}
        >
          <div className="form-body">
            <div className="ticket-description">
              <div>
                <b>{t.contact}</b>
                <span>{t.phone}</span>
                <Badge>{t.status}</Badge>
              </div>
              <p>{t.description}</p>
              {t.conversationId && (
                <a
                  className="text-link"
                  href={"/admin/chats?conversation=" + t.conversationId}
                >
                  查看原始客服会话
                  <ArrowUpRight size={15} />
                </a>
              )}
              <small>{fullDate(t.created)}</small>
            </div>
            {t.files?.length > 0 && (
              <div className="attachments">
                {t.files.map((file: Dict) => (
                  <button
                    type="button"
                    className="btn secondary"
                    key={file.id}
                    onClick={() => setView(file)}
                  >
                    {file.mime.startsWith("video") ? (
                      <Play size={16} />
                    ) : (
                      <Images size={16} />
                    )}
                    查看附件
                  </button>
                ))}
              </div>
            )}
            <div className="form-grid">
              <Field label="处理状态">
                <Select
                  value={f.status}
                  onChange={(v: string) => setF({ ...f, status: v })}
                  options={["待受理", "处理中", "已完成"]}
                />
              </Field>
              <Field label="负责人">
                <input
                  value={f.assignee}
                  onChange={(e) => setF({ ...f, assignee: e.target.value })}
                  placeholder="填写负责售后人员"
                />
              </Field>
              <Field label="进度说明" wide>
                <textarea
                  value={f.note}
                  onChange={(e) => setF({ ...f, note: e.target.value })}
                  rows={2}
                  placeholder="填写客户可查看的处理进展"
                />
              </Field>
              <Field label="处理结果（完结时必填）" wide>
                <textarea
                  required={f.status === "已完成"}
                  value={f.result}
                  onChange={(e) => setF({ ...f, result: e.target.value })}
                  rows={3}
                />
              </Field>
            </div>
            <h3>处理记录</h3>
            <History rows={t.history} />
          </div>
          <div className="modal-actions">
            <Button variant="secondary" type="button" onClick={onClose}>
              取消
            </Button>
            <Button disabled={busy}>更新工单</Button>
          </div>
        </form>
      </Modal>
      {view && <MediaModal item={view} onClose={() => setView(null)} />}
    </>
  );
}
function History({ rows }: any) {
  return (
    <div className="history">
      {rows.map((h: Dict, i: number) => (
        <div key={i}>
          <i />
          <section>
            <b>{h.status}</b>
            <time>{fullDate(h.at)}</time>
            <p>{h.note}</p>
          </section>
        </div>
      ))}
    </div>
  );
}
function ContentPage() {
  const {
    data: items,
    loading,
    error,
    reload,
  } = useData<Item[]>("/content", []);
  const [tab, setTab] = useState("case"),
    [edit, setEdit] = useState<Dict | null>(null),
    [remove, setRemove] = useState<Dict | null>(null);
  const types = [
    { id: "case", label: "实景案例" },
    { id: "product", label: "产品体系" },
    { id: "brand", label: "品牌与资质" },
    { id: "banner", label: "首页 Banner" },
    { id: "video", label: "展示视频" },
  ];
  const visible = items.filter((i) => i.type === tab);
  return (
    <>
      <PageTitle
        title="品牌与内容"
        subtitle="用真实的产品、案例与制造细节，讲好品牌故事。"
      >
        <label className="btn secondary">
          <Upload size={16} />
          批量上传图片
          <input
            hidden
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 20) {
                notifyGlobal("每批最多上传20张图片", "error");
                return;
              }
              if (!files.length) return;
              let count = 0;
              try {
                for (const file of files) {
                  const body = new FormData();
                  body.append("file", file);
                  const asset = await api("/content-assets", {
                    method: "POST",
                    body,
                  });
                  await api("/content", {
                    method: "POST",
                    body: json({
                      type: tab,
                      title: file.name.replace(/\.[^.]+$/, ""),
                      image: asset.url,
                      category: "待分类",
                      description: "",
                      visible: false,
                    }),
                  });
                  count++;
                }
                notifyGlobal(count + "份图片草稿已创建，请编辑后上架");
              } catch (error: any) {
                notifyGlobal(
                  "已创建" + count + "份草稿；" + error.message,
                  "error",
                );
              }
              reload();
              e.target.value = "";
            }}
          />
        </label>
        <Button onClick={() => setEdit({ type: tab })}>
          <Plus size={17} />
          新增内容
        </Button>
      </PageTitle>
      <div className="content-tabs">
        {types.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? "active" : ""}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            <span>{items.filter((i) => i.type === t.id).length}</span>
          </button>
        ))}
      </div>
      {loading ? (
        <Loading />
      ) : error ? (
        <Failure error={error} reload={reload} />
      ) : visible.length ? (
        <div className="content-grid">
          {visible.map((i) => (
            <article className="content-card" key={i.id}>
              <div className="content-cover">
                <img src={i.image || "/assets/workshop.jpg"} alt={i.title} />
                <span
                  className={`content-visibility ${i.visible ? "" : "hidden"}`}
                >
                  {i.visible ? "已上架" : "已下架"}
                </span>
                {i.demo && <span className="image-sample">展示样例</span>}
              </div>
              <div className="content-card-body">
                <span className="category-label">{i.category || "未分类"}</span>
                <h2>{i.title}</h2>
                <p>{i.description}</p>
                <div className="content-card-actions">
                  <button onClick={() => setEdit(i)}>
                    <Pencil size={15} />
                    编辑
                  </button>
                  <button
                    onClick={async () => {
                      if (
                        await saveAction(
                          () =>
                            api("/content/" + i.id, {
                              method: "PUT",
                              body: json({ ...i, visible: !i.visible }),
                            }),
                          i.visible ? "内容已下架" : "内容已上架",
                        )
                      )
                        reload();
                    }}
                  >
                    <Eye size={15} />
                    {i.visible ? "下架" : "上架"}
                  </button>
                  <IconButton
                    icon={Trash2}
                    label="删除内容"
                    onClick={() => setRemove(i)}
                  />
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel">
          <Empty
            title="添加品牌内容"
            text="图文素材保存并上架后，将同步展示在客户侧。"
            action={
              <Button onClick={() => setEdit({ type: tab })}>
                <Plus size={16} />
                新增内容
              </Button>
            }
          />
        </div>
      )}
      {edit && (
        <ContentEditor
          item={edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            reload();
          }}
        />
      )}
      {remove && (
        <Modal
          title="确认删除内容？"
          subtitle={remove.title}
          onClose={() => setRemove(null)}
        >
          <div className="modal-actions">
            <Button variant="secondary" onClick={() => setRemove(null)}>
              取消
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (
                  await saveAction(
                    () => api("/content/" + remove.id, { method: "DELETE" }),
                    "内容已删除",
                  )
                ) {
                  setRemove(null);
                  reload();
                }
              }}
            >
              确认删除
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
function ContentEditor({ item, onClose, onSaved }: any) {
  const [f, setF] = useState<Dict>({
      title: "",
      subtitle: "",
      category: "",
      image: "",
      description: "",
      parameters: "",
      video: "",
      sort: 0,
      visible: true,
      ...item,
    }),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false);
  return (
    <Modal
      title={item.id ? "编辑品牌内容" : "新增品牌内容"}
      subtitle="上架后的内容将同步出现在客户网站。"
      onClose={onClose}
      wide
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          if (
            await saveAction(
              () =>
                api("/content" + (item.id ? "/" + item.id : ""), {
                  method: item.id ? "PUT" : "POST",
                  body: json(f),
                }),
              "品牌内容已保存",
            )
          )
            onSaved();
          setBusy(false);
        }}
      >
        <div className="form-body form-grid">
          <Field label="内容类型">
            <Select
              value={f.type}
              onChange={(v: string) => setF({ ...f, type: v })}
              options={[
                { value: "case", label: "案例" },
                { value: "product", label: "产品" },
                { value: "brand", label: "品牌与资质" },
                { value: "banner", label: "首页 Banner" },
                { value: "video", label: "展示视频" },
              ]}
            />
          </Field>
          <Field label="分类">
            <input
              value={f.category}
              onChange={(e) => setF({ ...f, category: e.target.value })}
              placeholder="如封阳台、别墅、荣誉资质"
            />
          </Field>
          <Field label="标题">
            <input
              required
              value={f.title}
              onChange={(e) => setF({ ...f, title: e.target.value })}
            />
          </Field>
          <Field label="副标题">
            <input
              value={f.subtitle}
              onChange={(e) => setF({ ...f, subtitle: e.target.value })}
            />
          </Field>
          <Field label="封面图片" wide>
            <div className="image-input">
              <input
                value={f.image}
                onChange={(e) => setF({ ...f, image: e.target.value })}
                placeholder="填写图片 HTTPS 地址或上传本地图片"
              />
              <label className="btn secondary">
                {uploading ? "上传中" : "上传图片"}
                <input
                  hidden
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setUploading(true);
                    const body = new FormData();
                    body.append("file", file);
                    try {
                      const r = await api("/content-assets", {
                        method: "POST",
                        body,
                      });
                      setF({ ...f, image: r.url });
                      notifyGlobal("图片已上传");
                    } catch (e: any) {
                      notifyGlobal(e.message, "error");
                    }
                    setUploading(false);
                  }}
                />
              </label>
            </div>
          </Field>
          <Field label="展示顺序（数字越小越靠前）">
            <input
              type="number"
              min={0}
              max={9999}
              value={f.sort || 0}
              onChange={(e) => setF({ ...f, sort: Number(e.target.value) })}
            />
          </Field>
          {f.type === "brand" && (
            <Field label="品牌展示位置">
              <select
                value={f.category || "工厂环境"}
                onChange={(e) => setF({ ...f, category: e.target.value })}
              >
                {["品牌简介", "工厂环境", "荣誉资质", "品牌标语"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
          )}
          {f.type === "video" && (
            <Field label="展示视频" wide>
              <div className="image-input">
                <input
                  value={f.video || ""}
                  onChange={(e) => setF({ ...f, video: e.target.value })}
                  placeholder="上传视频或填写HTTPS视频地址"
                />
                <label className="btn secondary">
                  {uploading ? "上传转码中…" : "上传视频"}
                  <input
                    hidden
                    type="file"
                    accept="video/mp4,video/quicktime"
                    disabled={uploading}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      const body = new FormData();
                      body.append("file", file);
                      try {
                        const r = await api("/brand-video", {
                          method: "POST",
                          body,
                        });
                        setF((v) => ({ ...v, video: r.url }));
                        notifyGlobal("展示视频上传完成");
                      } catch (e: any) {
                        notifyGlobal(e.message, "error");
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                </label>
              </div>
            </Field>
          )}
          <Field label="内容介绍" wide>
            <textarea
              required
              rows={5}
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
          {f.type === "product" && (
            <Field label="产品参数" wide>
              <textarea
                rows={4}
                value={f.parameters}
                onChange={(e) => setF({ ...f, parameters: e.target.value })}
              />
            </Field>
          )}
          <label className="check-field wide">
            <input
              type="checkbox"
              checked={f.visible}
              onChange={(e) => setF({ ...f, visible: e.target.checked })}
            />
            保存后上架
          </label>
          {f.demo && (
            <p className="note wide">
              此记录为展示样例。发布真实内容时请确认图片与描述一致，并取消样例标记。
              <button
                type="button"
                className="text-link"
                onClick={() => setF({ ...f, demo: false })}
              >
                取消样例标记
              </button>
            </p>
          )}
        </div>
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button disabled={busy || uploading}>保存内容</Button>
        </div>
      </form>
    </Modal>
  );
}
function Analytics() {
  const {
    data: d,
    loading,
    error,
    reload,
  } = useData<Dict | null>("/dashboard", null);
  if (loading) return <Loading />;
  if (error) return <Failure error={error} reload={reload} />;
  if (!d) return null;
  return (
    <>
      <PageTitle
        title="数据统计"
        subtitle="了解订单、溯源访问与售后服务的运行情况。"
      >
        <Button variant="secondary" onClick={reload}>
          <RefreshCw size={16} />
          刷新数据
        </Button>
      </PageTitle>
      <ServiceStats exportable />
      <div className="stats-grid">
        {[
          ["累计订单", d.totalOrders, "单"],
          ["生产中", d.inProduction, "单"],
          ["溯源访问", d.scans, "次"],
          ["待处理售后", d.pendingTickets, "单"],
        ].map(([label, n, unit]) => (
          <div className="stat" key={label}>
            <p>{label}</p>
            <div className="stat-number">
              {n}
              <span>{unit}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="analytics-grid">
        <section className="panel">
          <PanelHeader
            title="最近 7 天访问"
            sub="按实际档案访问请求统计，同一客户重复访问会累计。"
          />
          <TrendChart rows={d.trend} />
        </section>
        <section className="panel">
          <PanelHeader title="生产基地分布" sub="当前所有订单的基地归属" />
          {d.bases.map((b: Dict) => (
            <div className="base-stat" key={b.base}>
              <div>
                <Building2 size={18} />
                <span>{b.base}</span>
                <b>{b.count} 单</b>
              </div>
              <progress max={Math.max(1, d.totalOrders)} value={b.count} />
            </div>
          ))}
        </section>
        <section className="panel">
          <PanelHeader title="订单交付概况" />
          <div className="delivery-stats">
            <div>
              <Package size={22} />
              <b>{d.inProduction}</b>
              <span>生产中</span>
            </div>
            <div>
              <CircleCheck size={22} />
              <b>{d.delivered}</b>
              <span>已交付</span>
            </div>
            <div>
              <ClipboardList size={22} />
              <b>{d.totalOrders}</b>
              <span>累计建档</span>
            </div>
          </div>
        </section>
        <section className="panel">
          <PanelHeader title="统计口径" />
          <div className="stat-notes">
            <p>订单量：后台已建立的所有订单档案。</p>
            <p>溯源访问：客户打开有效的专属档案页面的次数。</p>
            <p>待处理售后：状态为“待受理”或“处理中”的工单。</p>
            {d.demo && (
              <p className="note">当前数据包含样板订单及本地测试访问。</p>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
function UsersPage() {
  const { data: users, loading, error, reload } = useData<Dict[]>("/users", []);
  const [edit, setEdit] = useState<Dict | null>(null);
  const roles: Dict = {
    admin: "超级管理员",
    operator: "车间操作员",
    service: "售后专员",
  };
  return (
    <>
      <PageTitle
        title="账号与权限"
        subtitle="让每个岗位，在自己的权限范围内高效协作。"
      >
        <Button onClick={() => setEdit({})}>
          <Plus size={16} />
          添加账号
        </Button>
      </PageTitle>
      <div className="permission-strip">
        <LockKeyhole size={21} />
        <p>
          <b>角色权限由服务端校验</b>
          <span>管理员管理全平台；车间人员维护工序；售后人员处理报修。</span>
        </p>
      </div>
      <div className="panel">
        {loading ? (
          <Loading />
        ) : error ? (
          <Failure error={error} reload={reload} />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>姓名</th>
                  <th>登录账号</th>
                  <th>角色</th>
                  <th>状态</th>
                  <th className="right">操作</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <b>{u.name}</b>
                    </td>
                    <td>{u.username}</td>
                    <td>{roles[u.role]}</td>
                    <td>
                      <Badge>{u.active ? "启用" : "停用"}</Badge>
                    </td>
                    <td className="right">
                      <button className="table-link" onClick={() => setEdit(u)}>
                        管理
                        <Pencil size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="permission-details">
        <h3>各角色可操作范围</h3>
        <div>
          <b>超级管理员</b>
          <p>订单建档与编辑、生产资料、品牌内容、工单、账号和平台设置。</p>
        </div>
        <div>
          <b>车间操作员</b>
          <p>查看订单、上传与维护工序资料、下载订单码、查看统计。</p>
        </div>
        <div>
          <b>售后专员</b>
          <p>查看订单与质保、接收报修、分派负责人、更新及完结工单。</p>
        </div>
      </div>
      {edit && (
        <UserEditor
          user={edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            reload();
          }}
        />
      )}
    </>
  );
}
function UserEditor({ user, onClose, onSaved }: any) {
  const [f, setF] = useState<Dict>({
      username: "",
      name: "",
      role: "operator",
      active: true,
      password: "",
      ...user,
    }),
    [busy, setBusy] = useState(false);
  return (
    <Modal title={user.id ? "管理账号" : "添加工作账号"} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const body: Dict = { ...f, active: !!f.active };
          if (!body.password) delete body.password;
          if (
            await saveAction(
              () =>
                api("/users" + (user.id ? "/" + user.id : ""), {
                  method: user.id ? "PUT" : "POST",
                  body: json(body),
                }),
              "账号已保存",
            )
          )
            onSaved();
          setBusy(false);
        }}
      >
        <div className="form-body form-grid">
          <Field label="登录账号">
            <input
              required
              disabled={!!user.id}
              value={f.username}
              onChange={(e) => setF({ ...f, username: e.target.value })}
              pattern="[a-zA-Z0-9_-]{3,30}"
            />
          </Field>
          <Field label="姓名">
            <input
              required
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
          </Field>
          <Field label="角色">
            <Select
              value={f.role}
              onChange={(v: string) => setF({ ...f, role: v })}
              options={[
                { value: "admin", label: "超级管理员" },
                { value: "operator", label: "车间操作员" },
                { value: "service", label: "售后专员" },
              ]}
            />
          </Field>
          <Field label={user.id ? "重置密码（留空不变）" : "密码（至少10位）"}>
            <input
              type="password"
              autoComplete="new-password"
              required={!user.id}
              minLength={10}
              value={f.password}
              onChange={(e) => setF({ ...f, password: e.target.value })}
            />
          </Field>
          {user.id && (
            <label className="check-field">
              <input
                type="checkbox"
                checked={!!f.active}
                onChange={(e) => setF({ ...f, active: e.target.checked })}
              />
              启用此账号
            </label>
          )}
        </div>
        <div className="modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            取消
          </Button>
          <Button disabled={busy}>保存账号</Button>
        </div>
      </form>
    </Modal>
  );
}
function SettingsPage() {
  const { data, loading, error, reload } = useData<Dict | null>(
    "/settings",
    null,
  );
  const [f, setF] = useState<Dict | null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data) setF(data);
  }, [data]);
  if (loading) return <Loading />;
  if (error) return <Failure error={error} reload={reload} />;
  if (!f) return null;
  return (
    <>
      <PageTitle
        title="平台设置"
        subtitle="维护品牌信息、服务联系方式与客户须知。"
      />
      <form
        className="panel settings-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await saveAction(
            () => api("/settings", { method: "PUT", body: json(f) }),
            "平台信息已更新",
          );
          setBusy(false);
        }}
      >
        <section>
          <h2>品牌信息</h2>
          <p>以下内容会同步展示到客户侧。</p>
          <div className="form-grid">
            {[
              ["name", "品牌名称"],
              ["tagline", "品牌标语"],
              ["phone", "厂家电话"],
              ["wechat", "厂家微信号"],
              ["address", "工厂地址"],
            ].map(([k, l]) => (
              <Field label={l} key={k}>
                <input
                  required={k === "name"}
                  value={f[k]}
                  onChange={(e) => setF({ ...f, [k]: e.target.value })}
                  placeholder={
                    k === "phone" || k === "wechat" ? "待厂家提供" : ""
                  }
                />
              </Field>
            ))}
            <Field label="品牌介绍" wide>
              <textarea
                rows={4}
                value={f.intro}
                onChange={(e) => setF({ ...f, intro: e.target.value })}
              />
            </Field>
          </div>
        </section>
        <section>
          <h2>质保与客户须知</h2>
          <p>请使用企业确认的正式条款；默认文本仅作为本地样板。</p>
          <div className="form-grid">
            {[
              ["warrantyScope", "质保范围"],
              ["privacy", "隐私协议"],
              ["terms", "服务条款"],
            ].map(([k, l]) => (
              <Field key={k} label={l} wide>
                <textarea
                  rows={4}
                  value={f[k]}
                  onChange={(e) => setF({ ...f, [k]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        </section>
        <div className="settings-actions">
          <Button disabled={busy}>
            {busy ? (
              <LoaderCircle className="spin" size={17} />
            ) : (
              <Check size={17} />
            )}
            保存平台设置
          </Button>
        </div>
      </form>
      <section className="connection-note">
        <ShieldCheck size={21} />
        <div>
          <h3>正式上线配置</h3>
          <p>
            企业
            AppID、密钥和线上域名通过服务端环境变量配置。当前使用本地媒体存储，云存储接入与部署说明见项目文档。
          </p>
        </div>
      </section>
    </>
  );
}
const rootElement = document.getElementById("root");
if (rootElement) createRoot(rootElement).render(<App />);
