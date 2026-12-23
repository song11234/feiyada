import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./admin-layout.css";

// The breadcrumb is the visible page title; keep a single accessible heading
// without reserving another large title block above the actual work area.
export default function AdminPageHeading({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setTarget(document.getElementById("admin-page-actions"));
  }, []);
  const actions = children ? (
    <div className="compact-admin-actions">{children}</div>
  ) : null;
  return (
    <>
      <div className="admin-page-heading-copy">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions &&
        (target ? (
          createPortal(actions, target)
        ) : (
          <div className="admin-actions-fallback">{actions}</div>
        ))}
    </>
  );
}
