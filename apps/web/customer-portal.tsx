import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  LockKeyhole,
  Package,
  RefreshCw,
  ScanLine,
  Users,
} from "lucide-react";
import {
  Action,
  ensureCustomer,
  ErrorBox,
  Load,
  request,
  type Data,
} from "./web-shared";
export async function activatePortal(
  portalToken?: string,
  orderToken?: string,
  isCurrent: () => boolean = () => true,
) {
  await ensureCustomer();
  const d = await request(
    portalToken
      ? "/public/client/portal/" + portalToken
      : "/public/client/resolve-order/" + orderToken,
  );
  if (!isCurrent()) return null;
  localStorage.setItem("fyd_customer_key", d.key);
  sessionStorage.setItem("fyd_customer_key", d.key);
  localStorage.setItem("fyd_portal_token", d.portalToken);
  sessionStorage.setItem("fyd_portal_token", d.portalToken);
  window.dispatchEvent(new window.Event("fyd-customer-changed"));
  return d;
}
export default function CustomerPortal({
  portalToken,
  legacyOrderToken,
  nav,
  renderOrder,
}: any) {
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0),
    [filter, setFilter] = useState("全部订单"),
    [selected, setSelected] = useState("");
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setData(null);
    setError("");
    setSelected("");
    activatePortal(portalToken, legacyOrderToken, () => alive)
      .then((d) => {
        if (alive && d) setData(d);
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
  }, [portalToken, legacyOrderToken, version]);
  useEffect(() => {
    if (!data) return;
    let alive = true;
    const timer = setInterval(
      () =>
        request("/public/client/portal/" + data.portalToken)
          .then((d) => {
            if (alive) {
              setData(d);
              setError("");
            }
          })
          .catch((e) => {
            if (alive) {
              setError(e.message);
              setData(null);
            }
          }),
      10000,
    );
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [data?.portalToken]);
  if (loading) return <Load />;
  if (error || !data)
    return (
      <>
        <ErrorBox
          message={error || "客户档案暂不可用"}
          retry={() => setVersion((v) => v + 1)}
        />
        <Action
          variant="light"
          onClick={() => {
            localStorage.removeItem("fyd_portal_token");
            sessionStorage.removeItem("fyd_portal_token");
            localStorage.removeItem("fyd_order_token");
            sessionStorage.removeItem("fyd_order_token");
            nav("/app/scan");
          }}
        >
          重新打开客户入口
        </Action>
      </>
    );
  if (selected)
    return (
      <>
        <button className="portal-back" onClick={() => setSelected("")}>
          <ArrowLeft size={17} />
          返回{data.profile.name}的订单列表
        </button>
        {renderOrder(selected, () => setSelected(""))}
      </>
    );
  const historical = (o: Data) => ["已交付", "已归档"].includes(o.status);
  const orders = [...data.orders].sort(
    (a, b) =>
      Number(historical(a)) - Number(historical(b)) ||
      b.created.localeCompare(a.created),
  );
  const visible = orders.filter(
    (o) =>
      filter === "全部订单" ||
      (filter === "进行中" ? !historical(o) : historical(o)),
  );
  return (
    <>
      <section className="portal-customer-card">
        <span className="portal-client-icon">
          <Users size={30} strokeWidth={1.3} />
        </span>
        <div>
          <span className="portal-client-code">{data.profile.code}</span>
          <h2>{data.profile.name}的专属档案</h2>
          <p>{data.profile.groupName || "菲亚达门窗客户专属入口"}</p>
        </div>
        <div className="portal-customer-count">
          <b>{orders.length}</b>
          <span>份订单</span>
        </div>
      </section>
      <div className="portal-order-heading">
        <div>
          <h2>我的订单</h2>
          <p>新增订单与生产资料会更新到同一入口，无需更换二维码。</p>
        </div>
        <button onClick={() => setVersion((v) => v + 1)}>
          <RefreshCw size={15} />
          刷新订单
        </button>
      </div>
      <div className="portal-order-filters">
        {["全部订单", "进行中", "历史订单"].map((t) => (
          <button
            key={t}
            className={filter === t ? "active" : ""}
            onClick={() => setFilter(t)}
          >
            {t}
            <span>
              {t === "全部订单"
                ? orders.length
                : orders.filter((o) =>
                    t === "进行中" ? !historical(o) : historical(o),
                  ).length}
            </span>
          </button>
        ))}
      </div>
      <div className="portal-orders">
        {visible.length ? (
          visible.map((o) => (
            <article key={o.id} className="portal-order-card">
              <div className="portal-order-title">
                <Package size={25} strokeWidth={1.3} />
                <div>
                  <span>
                    {o.code}
                    {o.demo && <small>样板</small>}
                  </span>
                  <h3>{o.product}</h3>
                </div>
                <span className="website-status">{o.status}</span>
              </div>
              <div className="portal-order-meta">
                <span>
                  生产基地<b>{o.base}</b>
                </span>
                <span>
                  建档时间
                  <b>{new Date(o.created).toLocaleDateString("zh-CN")}</b>
                </span>
                <span>
                  预计交付<b>{o.delivery || "待确认"}</b>
                </span>
              </div>
              <Action
                onClick={() => {
                  localStorage.setItem("fyd_order_token", o.token);
                  setSelected(o.token);
                }}
              >
                查看生产记录
                <ArrowRight size={16} />
              </Action>
            </article>
          ))
        ) : (
          <div className="web-empty">
            <ClipboardList size={31} strokeWidth={1.2} />
            <h3>{filter === "历史订单" ? "暂无历史订单" : "暂无此类订单"}</h3>
            <p>工厂录入订单后会在这里展示。</p>
          </div>
        )}
      </div>
      <p className="site-demo-note">
        <LockKeyhole size={13} />{" "}
        客户专属码无需登录即可访问，请仅在对应客户群中分享。
      </p>
    </>
  );
}
