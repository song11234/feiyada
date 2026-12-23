// Shared by the browser list and server CSV export to keep their scopes identical.
export const orderStatuses = ["待生产", "生产中", "待交付", "已交付", "已归档"];
export const productionBases = ["佛山基地", "湖北基地"];
export function createdDay(value) {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const pick = (type) => parts.find((p) => p.type === type)?.value || "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}
export function validOrderDate(value) {
  return (
    !value ||
    (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(new Date(value + "T00:00:00Z").getTime()) &&
      new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value)
  );
}
export function filterOrders(orders, filters = {}) {
  const q = String(filters.q || "")
    .trim()
    .toLowerCase();
  return orders.filter((o) => {
    const day = createdDay(o.created);
    return (
      (!filters.customer || o.clientId === filters.customer) &&
      (!filters.status || o.status === filters.status) &&
      (!filters.base || o.base === filters.base) &&
      (!q ||
        [o.code, o.product, o.owner, o.phone]
          .join(" ")
          .toLowerCase()
          .includes(q)) &&
      (!filters.dateFrom || (day && day >= filters.dateFrom)) &&
      (!filters.dateTo || (day && day <= filters.dateTo))
    );
  });
}
export function orderFilterQuery(filters = {}) {
  const query = new URLSearchParams();
  for (const key of ["customer", "q", "status", "base", "dateFrom", "dateTo"])
    if (filters[key]) query.set(key, filters[key]);
  return query.toString();
}
