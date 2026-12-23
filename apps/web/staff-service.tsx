import ClientDeleteDialog from "./client-delete-dialog";
import AdminPageHeading from "./admin-page-heading";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ClipboardList,
  Headphones,
  Trash2,
  QrCode,
  Download,
  Copy,
  Printer,
  RefreshCw,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  Action,
  ChatWindow,
  ErrorBox,
  formatTime,
  Load,
  Overlay,
  request,
  useResource,
  type Data,
} from "./web-shared";
export function StaffChats({ nav }: any) {
  const {
    data: chats,
    loading,
    error,
    reload,
  } = useResource<Data[]>("/chats", [], 2500);
  const [search, setSearch] = useState(""),
    [selected, setSelected] = useState(
      () => new URLSearchParams(location.search).get("conversation") || "",
    ),
    [filter, setFilter] = useState("全部会话");
  const filtered = chats.filter(
    (v) =>
      (filter !== "未读消息" || v.unread > 0) &&
      (v.client.name + v.client.phone + (v.lastMessage?.text || "")).includes(
        search,
      ),
  );
  useEffect(() => {
    if (!selected && chats.length) setSelected(chats[0].id);
  }, [chats.length, selected]);
  return (
    <>
      <AdminPageHeading
        title="客服会话"
        subtitle="把客户的问题接住，让每一份反馈都有回应。"
      >
        <span className="staff-chat-summary">
          <MessageSquare size={18} />
          {chats.reduce((n, v) => n + v.unread, 0)} 条未读消息
        </span>
      </AdminPageHeading>
      <div className="staff-chat-layout">
        <aside className="conversation-sidebar">
          <div className="conversation-search">
            <Search size={17} />
            <input
              aria-label="搜索客户会话"
              placeholder="搜索客户、电话或消息"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="conversation-filters">
            {["全部会话", "未读消息"].map((t) => (
              <button
                className={filter === t ? "active" : ""}
                key={t}
                onClick={() => setFilter(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <ErrorBox message={error} retry={reload} />
          {loading ? (
            <Load />
          ) : filtered.length ? (
            filtered.map((v) => (
              <button
                className={
                  "conversation-item " + (v.id === selected ? "active" : "")
                }
                key={v.id}
                onClick={() => setSelected(v.id)}
              >
                <span className="conversation-avatar">
                  {v.client.name.slice(0, 1)}
                </span>
                <div>
                  <div>
                    <b>{v.client.name}</b>
                    <time>{formatTime(v.updated)}</time>
                  </div>
                  <p>
                    {v.lastMessage
                      ? v.lastMessage.type === "text"
                        ? v.lastMessage.text
                        : v.lastMessage.type === "image"
                          ? "[图片]"
                          : "[视频]"
                      : "客户已进入，尚未发送消息"}
                  </p>
                </div>
                {v.unread > 0 && (
                  <span className="unread-count">{v.unread}</span>
                )}
              </button>
            ))
          ) : (
            <div className="chat-list-empty">
              <Headphones size={31} strokeWidth={1.3} />
              <h3>暂无客户会话</h3>
              <p>客户在网站的“服务”中发送消息后，会在这里显示。</p>
              <a href="/app/service" target="_blank" rel="noreferrer">
                打开客户端体验
                <ArrowUpRight size={15} />
              </a>
            </div>
          )}
        </aside>
        {selected ? (
          <StaffConversation
            key={selected}
            id={selected}
            nav={nav}
            onRead={reload}
          />
        ) : (
          <div className="staff-chat-placeholder">
            <Headphones size={53} strokeWidth={1} />
            <h2>让服务，从一句对话开始。</h2>
            <p>选择左侧会话，查看客户消息并回复。</p>
          </div>
        )}
      </div>
    </>
  );
}
function StaffConversation({ id, nav, onRead }: any) {
  const { data, loading, error, reload } = useResource<Data | null>(
    "/chats/" + id,
    null,
    2000,
  );
  const [ticket, setTicket] = useState(false);
  useEffect(() => {
    onRead();
  }, [id]);
  if (loading && !data) return <Load />;
  if (error && !data) return <ErrorBox message={error} retry={reload} />;
  if (!data) return null;
  return (
    <>
      <section className="staff-chat-main">
        <header>
          <span className="conversation-avatar">
            {data.client.name.slice(0, 1)}
          </span>
          <div>
            <h2>{data.client.name}</h2>
            <p>{data.client.phone || "客户尚未填写手机号"}</p>
          </div>
          <span className="staff-reception">
            <i />
            人工接待
          </span>
        </header>
        <ErrorBox message={error} />
        <ChatWindow
          messages={data.messages}
          conversationId={id}
          reload={() => {
            reload();
            onRead();
          }}
        />
      </section>
      <aside className="staff-customer-details">
        <h3>客户资料</h3>
        {[
          ["姓名", data.client.name],
          ["手机", data.client.phone || "未填写"],
          ["地址", data.client.address || "未填写"],
        ].map(([k, v]) => (
          <div className="customer-detail-entry" key={k}>
            <span>{k}</span>
            <b>{v}</b>
          </div>
        ))}
        <div className="staff-order-block">
          <h3>
            关联订单 <span>{data.orders.length}</span>
          </h3>
          {data.orders.length ? (
            data.orders.map((o: Data) => (
              <a
                href={"/app/trace/" + o.token}
                target="_blank"
                rel="noreferrer"
                className="staff-order-entry"
                key={o.id}
              >
                <b>{o.product}</b>
                <span>{o.code}</span>
                <small>
                  {o.status}
                  <ArrowUpRight size={14} />
                </small>
              </a>
            ))
          ) : (
            <p className="staff-muted">
              客户尚未关联订单。请引导客户先打开订单专属链接。
            </p>
          )}
        </div>
        <div className="internal-ticket-note">
          <ClipboardList size={23} />
          <h4>需要安排售后？</h4>
          <p>从当前会话登记内部售后，分派人员并留存处理记录。</p>
          <Action
            disabled={!data.orders.length}
            onClick={() => setTicket(true)}
          >
            <Plus size={15} />
            登记售后
          </Action>
          <button onClick={() => nav("/admin/tickets")}>
            查看内部售后记录
            <ArrowRight size={14} />
          </button>
        </div>
      </aside>
      {ticket && (
        <RegisterTicket
          data={data}
          onClose={() => setTicket(false)}
          onSaved={() => {
            setTicket(false);
            nav("/admin/tickets");
          }}
        />
      )}
    </>
  );
}
function RegisterTicket({ data, onClose, onSaved }: any) {
  const [f, setF] = useState({
      orderId: data.orders[0]?.id || "",
      type: "其他问题",
      description: "",
      assignee: "",
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Overlay title="从会话登记售后" onClose={onClose}>
      <form
        className="staff-edit-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await request("/chats/" + data.id + "/ticket", {
              method: "POST",
              body: JSON.stringify(f),
            });
            onSaved();
          } catch (e: any) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <p>这份记录供工作人员内部跟进，客户继续通过聊天沟通。</p>
        <label>
          关联订单
          <select
            value={f.orderId}
            onChange={(e) => setF({ ...f, orderId: e.target.value })}
          >
            {data.orders.map((o: Data) => (
              <option key={o.id} value={o.id}>
                {o.code} · {o.product}
              </option>
            ))}
          </select>
        </label>
        <label>
          问题类型
          <select
            value={f.type}
            onChange={(e) => setF({ ...f, type: e.target.value })}
          >
            {["异响", "漏水", "启闭调试", "配件更换", "其他问题"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          问题摘要
          <textarea
            required
            minLength={5}
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
            rows={4}
            placeholder="根据当前聊天记录填写问题与处理要求"
          />
        </label>
        <label>
          负责人
          <input
            value={f.assignee}
            onChange={(e) => setF({ ...f, assignee: e.target.value })}
            placeholder="填写售后人员姓名"
          />
        </label>
        <ErrorBox message={error} />
        <div className="staff-form-actions">
          <Action variant="light" type="button" onClick={onClose}>
            取消
          </Action>
          <Action disabled={busy}>登记并查看售后</Action>
        </div>
      </form>
    </Overlay>
  );
}
export function ClientsPage({ nav, user }: any) {
  const {
    data: clients,
    loading,
    error,
    reload,
  } = useResource<Data[]>("/clients", []);
  const [query, setQuery] = useState(""),
    [edit, setEdit] = useState<Data | null>(null),
    [qrClient, setQrClient] = useState<Data | null>(null),
    [orderClient, setOrderClient] = useState<Data | null>(null),
    [deleteClient, setDeleteClient] = useState<Data | null>(null);
  const rows = clients.filter((c) =>
    (
      c.name +
      c.phone +
      c.address +
      (c.groupName || "") +
      c.orders.map((o: Data) => o.code).join("")
    ).includes(query),
  );
  return (
    <>
      <AdminPageHeading
        title="客户管理"
        subtitle="一个客户一个固定码，名下订单持续更新；微信群名称仅作业务备注。"
      >
        <span className="staff-chat-summary">
          <Users size={18} />
          {clients.filter((c) => c.managed).length} 位工厂客户
        </span>
        {user?.role === "admin" && (
          <Action onClick={() => setEdit({})}>
            <Plus size={16} />
            新建客户
          </Action>
        )}
      </AdminPageHeading>
      <div className="panel">
        <div className="list-toolbar">
          <div className="search-box">
            <Search size={17} />
            <input
              aria-label="搜索客户"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索姓名、手机、地址或订单"
            />
          </div>
          <span className="list-count">共 {rows.length} 条记录</span>
        </div>
        {loading ? (
          <Load />
        ) : error ? (
          <ErrorBox message={error} retry={reload} />
        ) : rows.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>客户</th>
                  <th>微信群 / 联系方式</th>
                  <th>关联订单</th>
                  <th>加入时间</th>
                  <th className="right">操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <b>{c.name}</b>
                      <span className="table-secondary">
                        {c.code} · {c.managed ? "工厂客户" : "咨询访客"}
                      </span>
                    </td>
                    <td>
                      {c.groupName || "微信群待备注"}
                      <span className="table-secondary">
                        {c.phone || "电话未填写"}
                      </span>
                    </td>
                    <td>
                      {c.orders.length
                        ? c.orders.map((o: Data) => (
                            <span className="client-order-code" key={o.id}>
                              {o.code}
                            </span>
                          ))
                        : "暂未关联"}
                    </td>
                    <td>{new Date(c.created).toLocaleDateString("zh-CN")}</td>
                    <td className="right">
                      <div className="client-row-actions">
                        <button
                          disabled={!c.managed}
                          onClick={() => setQrClient(c)}
                        >
                          <QrCode size={14} />
                          客户码
                        </button>
                        <button
                          disabled={!c.managed}
                          onClick={() => setOrderClient(c)}
                        >
                          <ClipboardList size={14} />
                          订单
                        </button>
                        {user?.role === "admin" && (
                          <button
                            className="client-delete-list-action"
                            aria-label={"删除客户 " + c.name}
                            onClick={() => setDeleteClient(c)}
                          >
                            <Trash2 size={14} />
                            删除
                          </button>
                        )}
                        <button onClick={() => setEdit(c)}>
                          <Pencil size={14} />
                          编辑
                        </button>
                        <button
                          disabled={!c.conversationId}
                          onClick={() =>
                            nav("/admin/chats?conversation=" + c.conversationId)
                          }
                        >
                          <MessageSquare size={14} />
                          会话
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="web-empty">
            <Users size={30} strokeWidth={1.3} />
            <h3>还没有客户资料</h3>
            <p>
              先新建客户档案，再录入名下订单，即可把客户专属码发到对应微信群。
            </p>
          </div>
        )}
      </div>
      {deleteClient && (
        <ClientDeleteDialog
          client={deleteClient}
          onClose={() => setDeleteClient(null)}
          onDeleted={() => {
            setDeleteClient(null);
            reload();
          }}
        />
      )}
      {qrClient && (
        <CustomerQrDialog
          client={qrClient}
          user={user}
          onClose={() => {
            setQrClient(null);
            reload();
          }}
        />
      )}
      {orderClient && (
        <Overlay
          title={orderClient.name + "的订单"}
          onClose={() => setOrderClient(null)}
        >
          <div className="staff-edit-form">
            {orderClient.orders.length ? (
              orderClient.orders.map((o: Data) => (
                <a
                  className="client-owned-order"
                  key={o.id}
                  href={"/app/order/" + o.token}
                  target="_blank"
                  rel="noreferrer"
                >
                  <b>{o.product}</b>
                  <span>
                    {o.code} · {o.status}
                  </span>
                  <ArrowUpRight size={16} />
                </a>
              ))
            ) : (
              <p>暂未录入订单</p>
            )}
            {user?.role === "admin" && (
              <Action
                onClick={() =>
                  nav("/admin/media?customer=" + orderClient.id + "&create=1")
                }
              >
                <Plus size={15} />
                为此客户录入订单
              </Action>
            )}
          </div>
        </Overlay>
      )}
      {edit && (
        <ClientEditor
          client={edit}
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
export function ClientEditor({ client = {}, onClose, onSaved }: any) {
  const [f, setF] = useState({
      name: client.name || "",
      phone: client.phone || "",
      address: client.address || "",
      groupName: client.groupName || "",
      remarks: client.remarks || "",
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Overlay
      title={client.id ? "维护客户资料" : "新建客户档案"}
      onClose={onClose}
    >
      <form
        className="staff-edit-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const saved = await request(
              client.id ? "/clients/" + client.id : "/clients",
              {
                method: client.id ? "PUT" : "POST",
                body: JSON.stringify(f),
              },
            );
            onSaved(saved);
          } catch (e: any) {
            setError(e.message);
          }
          setBusy(false);
        }}
      >
        <label>
          客户称呼
          <input
            required
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </label>
        <label>
          联系电话
          <input
            type="tel"
            value={f.phone}
            onChange={(e) => setF({ ...f, phone: e.target.value })}
            pattern="1[0-9]{10}|"
          />
        </label>
        <label>
          联系地址
          <input
            value={f.address}
            onChange={(e) => setF({ ...f, address: e.target.value })}
          />
        </label>
        <label>
          客户微信群名称
          <input
            value={f.groupName}
            onChange={(e) => setF({ ...f, groupName: e.target.value })}
            placeholder="用于识别客户群，不会读取微信群消息"
            maxLength={120}
          />
        </label>
        <label>
          内部备注
          <textarea
            value={f.remarks}
            onChange={(e) => setF({ ...f, remarks: e.target.value })}
            rows={2}
            maxLength={1000}
          />
        </label>
        <ErrorBox message={error} />
        <div className="staff-form-actions">
          <Action variant="light" type="button" onClick={onClose}>
            取消
          </Action>
          <Action disabled={busy}>保存资料</Action>
        </div>
      </form>
    </Overlay>
  );
}
export function ServiceStats({ exportable = false }: any) {
  const { data, loading } = useResource<Data | null>("/service-stats", null);
  if (loading || !data) return null;
  return (
    <div className="service-stats-strip">
      <div>
        <span>页面访问</span>
        <b>{data.pageViews}</b>
      </div>
      <div>
        <span>客户档案</span>
        <b>{data.customers}</b>
      </div>
      <div>
        <span>客户会话</span>
        <b>{data.conversations}</b>
      </div>
      <div>
        <span>未读消息</span>
        <b>{data.unreadMessages}</b>
      </div>
      {exportable && (
        <a href="/api/export/statistics">
          导出运营数据
          <ArrowUpRight size={15} />
        </a>
      )}
    </div>
  );
}

export function CustomerQrDialog({ client, user, onClose }: any) {
  const { data, loading, error, reload } = useResource<Data | null>(
    "/clients/" + client.id + "/qr",
    null,
  );
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState(""),
    [confirm, setConfirm] = useState(false);
  async function toggle() {
    setBusy(true);
    setProblem("");
    try {
      await request("/clients/" + client.id + "/portal", {
        method: "PUT",
        body: JSON.stringify({ active: !data?.portalActive }),
      });
      reload();
    } catch (e: any) {
      setProblem(e.message);
    }
    setBusy(false);
  }
  async function reset() {
    setBusy(true);
    try {
      await request("/clients/" + client.id + "/portal-reset", {
        method: "POST",
        body: JSON.stringify({ confirm: true }),
      });
      setConfirm(false);
      reload();
    } catch (e: any) {
      setProblem(e.message);
    }
    setBusy(false);
  }
  return (
    <Overlay title={client.name + "的固定客户码"} wide onClose={onClose}>
      {loading ? (
        <Load />
      ) : error ? (
        <ErrorBox message={error} retry={reload} />
      ) : data ? (
        <div className="customer-qr-layout">
          <div className="qr-paper">
            <img src="/assets/logo.jpg" alt="菲亚达门窗" />
            <h3>{data.customerName}</h3>
            <img className="qr-image" src={data.qr} alt="客户专属二维码" />
            <b>{data.code}</b>
            <p>扫码查看名下订单 · 无需登录</p>
          </div>
          <div className="customer-qr-explanation">
            <span
              className={"website-status " + (data.portalActive ? "done" : "")}
            >
              {data.portalActive ? "入口已启用" : "入口已停用"}
            </span>
            <h3>一个客户，一个长期入口。</h3>
            <p>{data.note}</p>
            <p>对应微信群：{data.groupName || "未填写"}</p>
            <div className="customer-qr-actions">
              <Action
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = data.qr;
                  a.download = data.code + "-客户码.png";
                  a.click();
                }}
              >
                <Download size={15} />
                下载客户码
              </Action>
              <Action variant="light" onClick={() => window.print()}>
                <Printer size={15} />
                打印客户码
              </Action>
              <Action
                variant="light"
                onClick={() => window.open(data.url, "_blank")}
              >
                <ArrowUpRight size={15} />
                客户视角
              </Action>
              <Action
                variant="light"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(data.url);
                  } catch {
                    setProblem("复制失败，请手动复制下方链接");
                  }
                }}
              >
                <Copy size={15} />
                复制链接
              </Action>
            </div>
            <input aria-label="客户专属链接" value={data.url} readOnly />
            <p className="note">
              本机地址仅供本机打开，发给客户群前需配置可访问的服务域名。
            </p>
            {user?.role === "admin" && (
              <div className="customer-portal-controls">
                <button disabled={busy} onClick={toggle}>
                  {data.portalActive ? "停用此入口" : "重新启用入口"}
                </button>
                <button disabled={busy} onClick={() => setConfirm(true)}>
                  重置客户码
                </button>
              </div>
            )}
            <ErrorBox message={problem} />
          </div>
        </div>
      ) : null}
      {confirm && (
        <div className="portal-reset-confirm">
          <h3>确认重置客户码？</h3>
          <p>
            旧客户码、旧订单链接及已保存的访问凭证将失效。订单、聊天和生产资料保留，重置后需重新把客户码发到微信群。
          </p>
          <div>
            <Action variant="light" onClick={() => setConfirm(false)}>
              取消
            </Action>
            <Action disabled={busy} onClick={reset}>
              确认重置
            </Action>
          </div>
        </div>
      )}
    </Overlay>
  );
}
