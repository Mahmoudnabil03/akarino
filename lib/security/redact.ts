export function redactPersonalData(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[بريد محذوف]")
    .replace(/(?:\+?(?:20|٢٠|۲۰)|0|٠|۰)?[1١۱][0125٠١٢٥۰۱۲۵][0-9٠-٩۰-۹]{8}/g, "[رقم محذوف]");
}
