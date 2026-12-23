import { useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Action, ErrorBox, Overlay, request, type Data } from "./web-shared";
export default function ClientDeleteDialog({
  client,
  onClose,
  onDeleted,
}: {
  client: Data;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const count = client.orderCount ?? client.orders?.length ?? 0;
  return (
    <Overlay
      title="删除客户"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="client-delete-content">
        <div className="client-delete-summary">
          <AlertTriangle size={24} />
          <div>
            <h3>确认删除「{client.name}」？</h3>
            <p>{client.groupName || client.code}</p>
          </div>
        </div>
        <p>
          客户将从名单、客户管理、客服接待和打印选择中移除，原客户码及访问凭证会失效。
        </p>
        <p className="client-delete-retention">
          {count > 0 ? `该客户现有 ${count} 笔订单。` : ""}
          历史订单、工序视频图片、聊天及售后记录保留归档，不会一并清空。
        </p>
        <ErrorBox message={error} />
        <div className="client-delete-actions">
          <Action variant="light" disabled={busy} onClick={onClose}>
            取消
          </Action>
          <Action
            className="client-delete-confirm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await request("/clients/" + client.id, {
                  method: "DELETE",
                  body: JSON.stringify({ confirm: true }),
                });
                onDeleted();
              } catch (e: any) {
                setError(e.message);
                setBusy(false);
              }
            }}
          >
            <Trash2 size={15} />
            {busy ? "删除中…" : "确认删除客户"}
          </Action>
        </div>
      </div>
    </Overlay>
  );
}
