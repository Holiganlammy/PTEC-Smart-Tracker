/** คำนวณวันที่/ระยะเวลาประกัน — ทุกค่าเป็นวันที่ล้วน "YYYY-MM-DD" คิดในกรอบ UTC จะได้ไม่เลื่อนวัน */

export type WarrantyUnit = "day" | "month" | "year";

export const UNIT_ITEMS: { value: WarrantyUnit; label: string }[] = [
  { value: "day", label: "วัน" },
  { value: "month", label: "เดือน" },
  { value: "year", label: "ปี" },
];

export const WARRANTY_PRESETS: { label: string; amount: number; unit: WarrantyUnit }[] = [
  { label: "30 วัน", amount: 30, unit: "day" },
  { label: "3 เดือน", amount: 3, unit: "month" },
  { label: "6 เดือน", amount: 6, unit: "month" },
  { label: "1 ปี", amount: 1, unit: "year" },
  { label: "2 ปี", amount: 2, unit: "year" },
];

/** ประกันยาวสุด (ตรงกับที่ server ตรวจ) */
export const MAX_WARRANTY_YEARS = 10;

const DAY_MS = 86_400_000;
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);
const toStr = (date: Date) => date.toISOString().slice(0, 10);

const dateFormat = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "2027-07-01" → "1 ก.ค. 2570" */
export const formatWarrantyDate = (date: string) => dateFormat.format(toUtc(date));

/** บวกระยะเวลา — เดือน/ปีที่ไม่มีวันนั้น (31 ม.ค. + 1 เดือน) ใช้วันสุดท้ายของเดือน */
export function addDuration(start: string, amount: number, unit: WarrantyUnit): string {
  const from = toUtc(start);
  if (unit === "day") return toStr(new Date(from.getTime() + amount * DAY_MS));
  const months = unit === "year" ? amount * 12 : amount;
  const lastDay = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months + 1, 0));
  lastDay.setUTCDate(Math.min(from.getUTCDate(), lastDay.getUTCDate()));
  return toStr(lastDay);
}

export const daysBetween = (from: string, to: string) =>
  Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);

/** ระยะจาก start ถึง end เช่น "9 เดือน 8 วัน (281 วัน)" — ไม่ถึงเดือนบอกแค่จำนวนวัน */
export function describeSpan(start: string, end: string): string {
  const from = toUtc(start);
  const to = toUtc(end);
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  if (addDuration(start, months, "month") > end) months -= 1;
  const days = daysBetween(addDuration(start, months, "month"), end);
  const total = `${daysBetween(start, end)} วัน`;
  if (months < 1) return total;
  const parts = [
    months >= 12 ? `${Math.floor(months / 12)} ปี` : null,
    months % 12 > 0 ? `${months % 12} เดือน` : null,
    days > 0 ? `${days} วัน` : null,
  ].filter(Boolean);
  return `${parts.join(" ")} (${total})`;
}
