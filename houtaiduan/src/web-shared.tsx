import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Film,
  ImagePlus,
  LoaderCircle,
  Send,
  Upload,
  X,
} from "lucide-react";
export type Data = Record<string, any>;
export async function request<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const r = await fetch("/api" + path, { ...options, headers });
  const content = r.headers.get("Content-Type") || "";
  const data = content.includes("json") ? await r.json() : {};
  if (!r.ok) throw new Error(data.error || "请求失败，请稍后再试");
  return data;
}
export function useResource<T = any>(
  path: string,
  initial: T,
  interval = 0,
  client = false,
) {
  const [data, setData] = useState<T>(initial),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    let pending = false;
    const load = async () => {
      if (pending) return;
      pending = true;
      try {
        const r = await (client ? customerRequest : request)(path);
        if (active) {
          setData(r);
          setError("");
        }
      } catch (e: any) {
        if (active) setError(e.message);
      } finally {
        pending = false;
        if (active) setLoading(false);
      }
    };
    setLoading(true);
    load();
    const timer = interval ? setInterval(load, interval) : null;
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [path, version, interval, client]);
  return {
    data,
    loading,
    error,
    reload: () => setVersion((v) => v + 1),
    setData,
  };
}
let sessionPromise: Promise<Data> | null = null;
export function ensureCustomer(): Promise<Data> {
  if (!sessionPromise) {
    sessionPromise = request("/public/client/session", {
      method: "POST",
      headers: {
        "X-Customer-Key":
          sessionStorage.getItem("fyd_customer_key") ||
          localStorage.getItem("fyd_customer_key") ||
          "",
      },
      body: "{}",
    })
      .then((d) => {
        localStorage.setItem("fyd_customer_key", d.key);
        sessionStorage.setItem("fyd_customer_key", d.key);
        return d;
      })
      .catch((e) => {
        sessionPromise = null;
        throw e;
      });
  }
  return sessionPromise;
}
export async function customerRequest<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  await ensureCustomer();
  const headers = new Headers(options.headers);
  headers.set(
    "X-Customer-Key",
    sessionStorage.getItem("fyd_customer_key") ||
      localStorage.getItem("fyd_customer_key") ||
      "",
  );
  return request<T>(path, { ...options, headers });
}
export function rememberOrder(token: string) {
  localStorage.setItem("fyd_order_token", token);
  return customerRequest("/public/client/orders/" + token, {
    method: "POST",
    body: "{}",
  });
}
export function Action({
  children,
  variant = "",
  className = "",
  ...props
}: any) {
  return (
    <button className={"web-button " + variant + " " + className} {...props}>
      {children}
    </button>
  );
}
export function Load() {
  return (
    <div className="web-loading">
      <LoaderCircle size={23} className="spin" />
      正在加载…
    </div>
  );
}
export function ErrorBox({ message, retry }: any) {
  return message ? (
    <div className="web-error" role="alert">
      <AlertCircle size={18} />
      <span>{message}</span>
      {retry && <button onClick={retry}>重试</button>}
    </div>
  ) : null;
}
export function Overlay({
  title,
  children,
  onClose,
  wide = false,
  headerActions,
  dialogClassName = "",
  closeLabel = "关闭",
}: any) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const nodes = ref.current?.querySelectorAll<HTMLElement>(
          'button,input,textarea,select,a[href],[tabindex="0"]',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          last.focus();
          e.preventDefault();
        } else if (!e.shiftKey && document.activeElement === last) {
          first.focus();
          e.preventDefault();
        }
      }
    };
    addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      removeEventListener("keydown", key);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="web-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={"web-dialog " + (wide ? "wide " : "") + dialogClassName}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <header>
          <h2>{title}</h2>
          <div className="web-dialog-header-actions">
            {headerActions}
            <button
              className="web-icon-button"
              aria-label={closeLabel}
              onClick={onClose}
            >
              <X size={22} />
            </button>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
export function FileViewer({ file, onClose }: any) {
  return (
    <Overlay
      title={file.name || file.title || "查看资料"}
      wide
      onClose={onClose}
    >
      <div className="web-file-viewer">
        {file.type === "video" || file.mime?.startsWith("video") ? (
          <video src={file.url || file.video} controls autoPlay playsInline />
        ) : (
          <img src={file.url || file.image} alt={file.name || file.title} />
        )}
      </div>
    </Overlay>
  );
}
export const formatTime = (v: string) =>
  new Date(v).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
export function ChatWindow({
  messages = [],
  customer = false,
  conversationId,
  reload,
}: any) {
  const [text, setText] = useState(""),
    [sending, setSending] = useState(false),
    [uploading, setUploading] = useState(false),
    [error, setError] = useState(""),
    [preview, setPreview] = useState<Data | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const count = messages.length;
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [count, conversationId]);
  const base = customer ? "/public/chat" : "/chats/" + conversationId;
  const call = customer ? customerRequest : request;
  async function send() {
    if (!text.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      await call(base + "/messages", {
        method: "POST",
        body: JSON.stringify({ text: text.trim() }),
      });
      setText("");
      reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  }
  async function fileSend(file: File) {
    if (file.size > 50 * 1024 * 1024) {
      setError("单个附件最大50MB，请压缩后再发送");
      return;
    }
    setUploading(true);
    setError("");
    const f = new FormData();
    f.append("file", file);
    try {
      await call(base + "/files", { method: "POST", body: f });
      reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  }
  return (
    <div className="chat-window">
      <div className="message-scroll" ref={list}>
        {!messages.length && (
          <div className="chat-start">
            <img src="/assets/logo.jpg" alt="菲亚达门窗" />
            <h3>
              {customer ? "您好，欢迎联系菲亚达。" : "等待客户的第一条消息"}
            </h3>
            <p>
              {customer
                ? "您可以发送文字、图片或视频，说明咨询或售后问题。客服会在接待后回复。"
                : "收到消息后，即可在这里回复并查看完整对话。"}
            </p>
          </div>
        )}
        {messages.map((m: Data) => {
          const mine = customer
            ? m.sender === "customer"
            : m.sender === "staff";
          return (
            <div className={"message " + (mine ? "mine" : "")} key={m.id}>
              <span className="message-avatar">
                {m.sender === "staff" ? "菲" : "客"}
              </span>
              <div className="message-content">
                <div className="message-meta">
                  {m.sender === "staff" ? m.staffName || "品牌客服" : "客户"}
                  <time>{formatTime(m.created)}</time>
                </div>
                {m.type === "text" ? (
                  <div className="message-bubble">{m.text}</div>
                ) : (
                  <button
                    className="message-file"
                    onClick={() => setPreview(m)}
                  >
                    {m.type === "image" ? (
                      <img src={m.url} alt={m.name || "聊天图片"} />
                    ) : (
                      <>
                        <video src={m.url} preload="metadata" />
                        <span className="video-message-label">
                          <Film size={18} />
                          点击播放视频
                        </span>
                      </>
                    )}
                    <small>{m.name}</small>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="chat-compose">
        <ErrorBox message={error} />
        <div className="compose-tools">
          <button
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
          >
            <ImagePlus size={19} />
            图片 / 视频
          </button>
          <span>
            {uploading ? (
              <>
                <LoaderCircle size={14} className="spin" />
                正在上传…
              </>
            ) : (
              "支持图片及视频，单个不超过50MB"
            )}
          </span>
          <input
            ref={fileInput}
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) fileSend(f);
              e.target.value = "";
            }}
          />
        </div>
        <textarea
          aria-label="聊天消息"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={customer ? "请输入您想咨询的问题…" : "输入回复内容…"}
          maxLength={4000}
        />
        <div className="compose-footer">
          <span>Enter 发送 · Shift + Enter 换行</span>
          <Action
            disabled={sending || uploading || !text.trim()}
            onClick={send}
          >
            {sending ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Send size={16} />
            )}
            发送
          </Action>
        </div>
      </div>
      {preview && (
        <FileViewer file={preview} onClose={() => setPreview(null)} />
      )}
    </div>
  );
}
