export type OrderFilters = {
  customer?: string;
  q?: string;
  status?: string;
  base?: string;
  dateFrom?: string;
  dateTo?: string;
};
export const orderStatuses: string[];
export const productionBases: string[];
export function createdDay(value: string): string;
export function validOrderDate(value: string): boolean;
export function filterOrders<T extends Record<string, any>>(
  orders: T[],
  filters?: OrderFilters,
): T[];
export function orderFilterQuery(filters?: OrderFilters): string;
