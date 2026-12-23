import ClientDeleteDialog from "./client-delete-dialog";
import AdminPageHeading from "./admin-page-heading";
import { ClientEditor } from "./staff-service";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  ClipboardList,
  Download,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Info,
  X,
} from "lucide-react";
import { Action, ErrorBox, Load, request, type Data } from "./web-shared";
import {
  createdDay,
  filterOrders,
  orderFilterQuery,
  orderStatuses,
  productionBases,
} from "../../shared/order-filters.mjs";
import "./order-workspace.css";
type Props = {
  user: Data;
  revision?: number;
  onCreate: (customerId: string) => void;
  onOpen: (order: Data) => void;
  onPrint: () => void;
  onArchive: (order: Data) => void;
};
export default function OrderWorkspace({
  user,
  revision = 0,
  onCreate,
  onOpen,
  onPrint,
  onArchive,
}: Props) {
  const [orders, setOrders] = useState<Data[]>([]),
    [clients, setClients] = useState<Data[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [reloadIndex, setReloadIndex] = useState(0);
  const queryCustomer = new URLSearchParams(location.search).get("customer");
  const storeKey = "fyd_order_workspace_customer_" + (user.id || user.role);
  const [selected, setSelected] = useState<string | null>(
    queryCustomer || sessionStorage.getItem(storeKey),
  );
  const [customerQuery, setCustomerQuery] = useState(""),
    [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [base, setBase] = useState(""),
    [dateFrom, setDateFrom] = useState(""),
    [dateTo, setDateTo] = useState("");
  const [newClient, setNewClient] = useState(false);
  const [deleteClient, setDeleteClient] = useState<Data | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const customerListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    customerListRef.current
      ?.querySelector<HTMLElement>(
        '.order-customer-option[aria-pressed="true"]',
      )
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [selected, clients]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    Promise.all([request("/orders"), request("/order-workspace/clients")])
      .then(([items, people]) => {
        if (!alive) return;
        setOrders(items);
        setClients(people);
        setSelected((previous) =>
          people.some((c: Data) => c.id === previous)
            ? previous
            : people.find((c: Data) =>
                items.some((o: Data) => o.clientId === c.id),
              )?.id ||
              people[0]?.id ||
              null,
        );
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
  }, [revision, reloadIndex, user.id, user.role]);
  useEffect(() => {
    if (selected) sessionStorage.setItem(storeKey, selected);
  }, [selected, storeKey]);
  const current = clients.find((c) => c.id === selected);
  const customerId = current?.id || "";
  const filters = { customer: customerId, q, status, base, dateFrom, dateTo };
  const invalidRange = !!(dateFrom && dateTo && dateFrom > dateTo);
  const visible =
    invalidRange || !customerId ? [] : filterOrders(orders, filters);
  const customerOrders = orders.filter(
    (o) => !!customerId && o.clientId === customerId,
  );
  const normalized = customerQuery.trim().toLowerCase();
  const people = clients.filter((c) =>
    [c.name, c.phone, c.phoneTail, c.groupName, c.code]
      .join(" ")
      .toLowerCase()
      .includes(normalized),
  );
  const activeFilters = !!(q || status || base || dateFrom || dateTo);
  const setCustomer = (id: string) => {
    setSelected(id);
    setFilterOpen(false);
    if (listRef.current) listRef.current.scrollTop = 0;
  };
  const resetFilters = () => {
    setQ("");
    setStatus("");
    setBase("");
    setDateFrom("");
    setDateTo("");
  };
  return (
    <>
      <AdminPageHeading
        title="订单与溯源"
        subtitle="先选客户，再选订单。建档、生产记录与交付资料，在这里统一管理。"
      >
        {user.role === "admin" && (
          <Action variant="light" onClick={onPrint}>
            <Printer size={16} />
            打印客户码
          </Action>
        )}
      </AdminPageHeading>
      <div className="order-workspace">
        <aside className="order-customer-sidebar" aria-label="客户选择">
          <header>
            <h2>客户名单</h2>
            <div className="workspace-customer-tools">
              <span>{clients.length} 位</span>
              {user.role === "admin" && (
                <button
                  className="workspace-add-client"
                  onClick={() => setNewClient(true)}
                >
                  <Plus size={14} />
                  新增客户
                </button>
              )}
            </div>
          </header>
          <div className="order-client-search">
            <Search size={16} />
            <input
              aria-label="搜索客户名单"
              placeholder="姓名、手机或微信群"
              value={customerQuery}
              onChange={(e) => setCustomerQuery(e.target.value)}
            />
            {customerQuery && (
              <button
                aria-label="清空客户搜索"
                onClick={() => setCustomerQuery("")}
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div
            ref={customerListRef}
            className="order-customer-scroll"
            aria-label="可滚动客户名单"
          >
            {loading && !clients.length ? (
              <Load />
            ) : people.length ? (
              people.map((c) => {
                const count = orders.filter((o) => o.clientId === c.id).length;
                return (
                  <div
                    className={
                      "order-customer-entry " +
                      (selected === c.id ? "active" : "")
                    }
                    key={c.id}
                  >
                    <button
                      aria-label={"选择客户 " + c.name}
                      aria-pressed={selected === c.id}
                      className={
                        "order-customer-option " +
                        (selected === c.id ? "active" : "")
                      }
                      onClick={() => setCustomer(c.id)}
                    >
                      <span className="customer-initial">
                        {c.name.slice(0, 1)}
                      </span>
                      <div>
                        <div>
                          <b>{c.name}</b>
                          <span>{count} 笔</span>
                        </div>
                        <small title={c.groupName || c.phoneTail || c.code}>
                          {c.groupName ||
                            (c.phoneTail ? "手机尾号 " + c.phoneTail : c.code)}
                        </small>
                      </div>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="workspace-small-empty">
                {customerQuery ? "没有找到匹配的客户" : "暂无可查看的客户"}
              </div>
            )}
          </div>
          <footer>名单可独立滚动，点击客户查看名下订单。</footer>
        </aside>
        <section className="order-workspace-main" aria-label="所选客户订单">
          <header className="workspace-customer-heading">
            <div>
              <div className="workspace-customer-name">
                <h2>
                  {current?.name || (loading ? "正在加载客户…" : "暂无客户")}
                </h2>
                {!loading && current && (
                  <span>
                    {activeFilters
                      ? "匹配 " +
                        visible.length +
                        " / 共 " +
                        customerOrders.length +
                        " 笔"
                      : customerOrders.length + " 笔订单"}
                  </span>
                )}
                {current && (
                  <span
                    className="workspace-customer-info"
                    title={
                      current.groupName
                        ? "微信群：" + current.groupName
                        : "客户编号：" + current.code
                    }
                    aria-label={
                      current.groupName
                        ? "微信群：" + current.groupName
                        : "客户编号：" + current.code
                    }
                  >
                    <Info size={15} />
                  </span>
                )}
              </div>
            </div>
            {user.role === "admin" && (
              <div className="workspace-current-customer-actions">
                {current && (
                  <Action
                    className="workspace-delete-current"
                    variant="light"
                    disabled={loading || !!error}
                    aria-label={"删除客户 " + current.name}
                    onClick={() =>
                      setDeleteClient({
                        ...current,
                        orderCount: customerOrders.length,
                      })
                    }
                  >
                    <Trash2 size={15} />
                    删除客户
                  </Action>
                )}
                <Action
                  disabled={loading || !!error || !customerId}
                  onClick={() => onCreate(customerId)}
                >
                  <Plus size={16} />
                  {customerId ? "为该客户新建订单" : "新建订单"}
                </Action>
              </div>
            )}
          </header>
          <div className="workspace-filter-area">
            <div className="workspace-search-toolbar">
              <div className="workspace-order-search">
                <Search size={17} />
                <input
                  aria-label="搜索当前订单"
                  placeholder="搜索订单号、产品或订单联系人"
                  value={q}
                  maxLength={200}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <select
                className="workspace-status-select"
                aria-label="订单状态"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">全部状态</option>
                {orderStatuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <button
                className={
                  "workspace-filter-toggle " + (filterOpen ? "active" : "")
                }
                aria-expanded={filterOpen}
                aria-controls="order-advanced-filters"
                onClick={() => setFilterOpen((v) => !v)}
              >
                <SlidersHorizontal size={16} />
                筛选
                {(base || dateFrom || dateTo) && (
                  <span>{Number(!!base) + Number(!!(dateFrom || dateTo))}</span>
                )}
              </button>
              <button
                className="workspace-icon-action"
                aria-label="刷新订单"
                title="刷新"
                disabled={loading}
                onClick={() => setReloadIndex((v) => v + 1)}
              >
                <RefreshCw size={17} />
              </button>
              {user.role === "admin" && (
                <a
                  className={
                    "workspace-icon-action " +
                    (loading || error || invalidRange || !visible.length
                      ? "disabled"
                      : "")
                  }
                  aria-label="导出当前结果"
                  title="导出当前客户的筛选结果"
                  aria-disabled={
                    loading || !!error || invalidRange || !visible.length
                  }
                  href={"/api/export/orders?" + orderFilterQuery(filters)}
                  onClick={(e) => {
                    if (loading || error || invalidRange || !visible.length)
                      e.preventDefault();
                  }}
                >
                  <Download size={17} />
                </a>
              )}
              {activeFilters && (
                <button
                  className="workspace-compact-reset"
                  onClick={resetFilters}
                >
                  重置筛选
                </button>
              )}
            </div>
            {filterOpen && (
              <div
                id="order-advanced-filters"
                className="workspace-filter-fields"
              >
                <label>
                  生产基地
                  <select
                    value={base}
                    onChange={(e) => setBase(e.target.value)}
                  >
                    <option value="">全部基地</option>
                    {productionBases.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  建单开始日期
                  <input
                    aria-label="建单开始日期"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                  />
                </label>
                <label>
                  建单结束日期
                  <input
                    aria-label="建单结束日期"
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                  />
                </label>
              </div>
            )}
            {(base || dateFrom || dateTo) && (
              <div className="workspace-active-chips">
                {base && (
                  <button
                    onClick={() => setBase("")}
                    aria-label={"移除基地筛选 " + base}
                  >
                    {base}
                    <X size={12} />
                  </button>
                )}
                {(dateFrom || dateTo) && (
                  <button
                    aria-label="移除日期筛选"
                    onClick={() => {
                      setDateFrom("");
                      setDateTo("");
                    }}
                  >
                    建单：{dateFrom || "不限"} — {dateTo || "不限"}
                    <X size={12} />
                  </button>
                )}
              </div>
            )}
            {invalidRange && (
              <ErrorBox message="开始日期不能晚于结束日期，请调整筛选范围。" />
            )}
          </div>
          <div className="workspace-order-list" ref={listRef}>
            {loading ? (
              <Load />
            ) : error ? (
              <ErrorBox
                message={error}
                retry={() => setReloadIndex((v) => v + 1)}
              />
            ) : visible.length ? (
              <table className="workspace-orders-table">
                <thead>
                  <tr>
                    <th>订单 / 产品</th>

                    <th>生产基地</th>
                    <th>订单状态</th>
                    <th>建单 / 预计交付</th>
                    <th className="right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <button
                          className="workspace-order-code"
                          onClick={() => onOpen(o)}
                        >
                          {o.code}
                          {o.demo && <small>样板</small>}
                        </button>
                        <span className="workspace-product-name">
                          {o.product}
                        </span>
                      </td>
                      <td>{o.base}</td>
                      <td>
                        <span
                          className={
                            "workspace-status " +
                            (["已交付", "已归档"].includes(o.status)
                              ? "complete"
                              : o.status === "生产中"
                                ? "production"
                                : "pending")
                          }
                        >
                          {o.status}
                        </span>
                      </td>
                      <td>
                        <span>{createdDay(o.created)}</span>
                        <small className="workspace-delivery">
                          交付：{o.delivery || "待确认"}
                        </small>
                      </td>
                      <td className="right">
                        <div className="workspace-row-actions">
                          <button onClick={() => onOpen(o)}>
                            {user.role === "service"
                              ? "查看订单"
                              : "查看与管理"}
                            <ArrowRight size={14} />
                          </button>
                          {user.role === "admin" && o.status !== "已归档" && (
                            <button
                              className="workspace-archive"
                              onClick={() => onArchive(o)}
                            >
                              归档
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="workspace-empty">
                <ClipboardList size={34} strokeWidth={1.2} />
                <h3>
                  {customerOrders.length
                    ? "没有符合条件的订单"
                    : customerId
                      ? "该客户暂未录入订单"
                      : "暂无订单档案"}
                </h3>
                <p>
                  {customerOrders.length
                    ? "可调整或重置右侧筛选条件。"
                    : current
                      ? "录入生产订单后，可继续维护工序、质检和交付资料。"
                      : "先在左侧新增客户，再为客户录入订单。"}
                </p>
                {customerOrders.length ? (
                  <Action variant="light" onClick={resetFilters}>
                    清除订单筛选
                  </Action>
                ) : (
                  user.role === "admin" &&
                  !!customerId && (
                    <Action onClick={() => onCreate(customerId)}>
                      <Plus size={16} />
                      新建订单
                    </Action>
                  )
                )}
              </div>
            )}
          </div>
          <footer className="workspace-list-footer">
            <span>同一客户多笔订单共用固定客户码，资料更新无需换码。</span>
            <span>{loading ? "—" : visible.length} 条记录</span>
          </footer>
        </section>
      </div>
      {newClient && (
        <ClientEditor
          onClose={() => setNewClient(false)}
          onSaved={(client: Data) => {
            setNewClient(false);
            setCustomerQuery("");
            resetFilters();
            setClients((previous) => [
              {
                id: client.id,
                name: client.name,
                code: client.code,
                groupName: client.groupName,
                phone: client.phone,
                phoneTail: client.phone?.slice(-4) || "",
                orderCount: 0,
              },
              ...previous.filter((c) => c.id !== client.id),
            ]);
            setCustomer(client.id);
            setReloadIndex((v) => v + 1);
          }}
        />
      )}
      {deleteClient && (
        <ClientDeleteDialog
          client={deleteClient}
          onClose={() => setDeleteClient(null)}
          onDeleted={() => {
            const id = deleteClient.id;
            setDeleteClient(null);
            setClients((previous) => previous.filter((c) => c.id !== id));
            setOrders((previous) => previous.filter((o) => o.clientId !== id));
            setSelected((previous) => (previous === id ? null : previous));
            setCustomerQuery("");
            resetFilters();
            setReloadIndex((v) => v + 1);
          }}
        />
      )}
    </>
  );
}
