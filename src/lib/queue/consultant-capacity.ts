export const DEFAULT_CONSULTANT_CAPACITY = 50;
export const CAPACITY_STATUSES = ["ASSIGNED", "HUMAN_ACTIVE", "WAITING_CUSTOMER"] as const;

export function consultantCapacity(load: number, limit: number) {
  return { load, limit, atLimit: load >= limit, remaining: Math.max(0, limit - load) };
}

export function resolveConsultantLimit(personal: unknown, company: number) {
  const text = String(personal ?? "");
  return Math.max(1, /^\d+$/.test(text) ? Number(text) : company);
}