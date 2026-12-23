import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, Printer, Search, Users } from "lucide-react";
import {
  Action,
  ErrorBox,
  Load,
  Overlay,
  request,
  useResource,
  type Data,
} from "./web-shared";
import "./customer-code-printer.css";

export default function CustomerCodePrinter({
  onClose,
}: {
  onClose: () => void;
}) {
  const {
    data: clients,
    loading,
    error,
    reload,
  } = useResource<Data[]>("/order-workspace/clients", []);
  const [query, setQuery] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [rows, setRows] = useState<Data[]>([]),
    [step, setStep] = useState<"select" | "preview">("select"),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState("");
  const generation = useRef(0);
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [step]);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  const needle = query.trim().toLowerCase();
  const people = clients.filter((c) =>
    [c.name, c.phone, c.phoneTail, c.groupName, c.code]
      .join(" ")
      .toLowerCase()
      .includes(needle),
  );
  const toggle = (id: string) => {
    setSelected((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    );
    setRows([]);
    setProblem("");
  };
  const chooseVisible = () => {
    setSelected((ids) =>
      Array.from(new Set([...ids, ...people.map((c) => c.id)])),
    );
    setRows([]);
    setProblem("");
  };
  async function generate() {
    if (!selected.length || busy) return;
    const requestId = ++generation.current;
    setBusy(true);
    setProblem("");
    try {
      const result: Data[] = [];
      for (let i = 0; i < selected.length; i += 100) {
        const batch = await request("/client-qr-batch", {
          method: "POST",
          body: JSON.stringify({ ids: selected.slice(i, i + 100) }),
        });
        if (requestId !== generation.current) return;
        result.push(...batch);
      }
      setRows(result);
      setStep("preview");
    } catch (e: any) {
      if (requestId === generation.current) setProblem(e.message);
    } finally {
      if (requestId === generation.current) setBusy(false);
    }
  }
  const close = () => {
    generation.current++;
    onClose();
  };
  return (
    <Overlay
      title="打印客户码"
      wide
      onClose={close}
      closeLabel="关闭打印窗口"
      dialogClassName="customer-code-printer-dialog"
      headerActions={
        <div className="code-printer-top-actions">
          {step === "preview" && (
            <Action
              variant="light"
              onClick={() => {
                setStep("select");
                setProblem("");
              }}
            >
              <ArrowLeft size={15} />
              返回选择客户
            </Action>
          )}
          <Action variant="light" onClick={close}>
            关闭
          </Action>
          {step === "select" ? (
            <Action
              disabled={busy || loading || !!error || !selected.length}
              onClick={generate}
            >
              {busy ? "生成中…" : "预览 " + selected.length + " 份客户码"}
            </Action>
          ) : (
            <Action disabled={!rows.length} onClick={() => window.print()}>
              <Printer size={16} />
              打印 {rows.length} 份客户码
            </Action>
          )}
        </div>
      }
    >
      <div
        className="customer-code-printer"
        ref={contentRef}
        role="region"
        aria-label={step === "select" ? "客户选择内容" : "客户码预览内容"}
      >
        {step === "select" ? (
          <>
            <div className="code-printer-intro">
              <Users size={20} />
              <div>
                <h3>选择需要打印的客户</h3>
                <p>
                  按客户生成固定码，与订单筛选无关；暂未录入订单的客户也可选择。
                </p>
              </div>
            </div>
            <div className="code-printer-search">
              <Search size={17} />
              <input
                aria-label="搜索待打印客户"
                placeholder="搜索姓名、手机或微信群"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                disabled={busy}
              />
            </div>
            <div className="code-printer-selection-tools">
              <span>
                已选 <b>{selected.length}</b> 位客户
              </span>
              <button disabled={busy || !people.length} onClick={chooseVisible}>
                选择当前搜索结果
              </button>
              <button
                disabled={busy || !selected.length}
                onClick={() => {
                  setSelected([]);
                  setRows([]);
                }}
              >
                清空选择
              </button>
            </div>
            <ErrorBox message={error} retry={reload} />
            {loading ? (
              <Load />
            ) : (
              <div className="code-printer-client-list">
                {people.length ? (
                  people.map((c) => (
                    <label
                      className={
                        "code-printer-client " +
                        (selected.includes(c.id) ? "selected" : "")
                      }
                      key={c.id}
                    >
                      <input
                        type="checkbox"
                        aria-label={"打印 " + c.name}
                        checked={selected.includes(c.id)}
                        onChange={() => toggle(c.id)}
                        disabled={busy}
                      />
                      <span>
                        <b>{c.name}</b>
                        <small>
                          {c.groupName ||
                            (c.phoneTail ? "手机尾号 " + c.phoneTail : c.code)}
                        </small>
                      </span>
                      <span>{c.orderCount} 笔订单</span>
                    </label>
                  ))
                ) : (
                  <div className="web-empty">
                    {query ? "没有匹配的客户" : "请先在客户名单中新增客户"}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="code-printer-preview-heading">
              <span>共 {rows.length} 份客户码 · 每位客户一份</span>
            </div>
            <div className="customer-code-print-grid">
              {rows.map((r) => (
                <article className="customer-code-label" key={r.customerId}>
                  <img
                    className="code-label-brand"
                    src="/assets/logo.jpg"
                    alt="菲亚达门窗"
                  />
                  <h3>{r.customerName}</h3>
                  <img
                    className="customer-code-image"
                    src={r.qr}
                    alt={r.customerName + "的客户码"}
                  />
                  <b>{r.code}</b>
                  <p>扫码查看名下订单 · 无需登录</p>
                  <button
                    className="code-label-download"
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = r.qr;
                      a.download = r.code + "-客户码.png";
                      a.click();
                    }}
                  >
                    <Download size={13} />
                    下载图片
                  </button>
                </article>
              ))}
            </div>
            <p className="code-printer-note">
              {rows[0]?.url?.match(/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/)
                ? "当前为本机地址，实际发给客户前需配置可访问的服务域名。"
                : "二维码对应客户长期入口，订单和资料更新无需换码。"}
            </p>
          </>
        )}
        <ErrorBox message={problem} />
      </div>
    </Overlay>
  );
}
