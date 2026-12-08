/** อะไหล่ที่ใช้ซ่อม: ค่าในฟอร์ม การตรวจ และการคิดเงิน (เพดานตัวเลขต้องตรงกับ JobPartDto ฝั่ง backend) */
import type { JobPart, JobPartInput } from "@/lib/api";

export const MAX_PARTS = 50;
export const MAX_QTY = 9999;
export const MAX_PRICE = 9_999_999.99;

/** 1 แถวในฟอร์ม — จำนวน/ราคาเก็บเป็นข้อความตามที่พิมพ์ (พิมพ์ "2." ค้างไว้ได้) */
export type PartDraft = { key: string; name: string; qty: string; price: string };

export const toDraft = (p: JobPart): PartDraft => ({
  key: `saved-${p.id}`,
  name: p.name,
  qty: String(p.quantity),
  price: String(p.unitPrice),
});

/**
 * ค่าที่พิมพ์ในช่องจำนวน/ราคา → ตัวเลขกับจุดทศนิยมไม่เกิน 2 ตำแหน่ง และไม่เกิน max
 * คืน null = ไม่รับการพิมพ์ครั้งนั้น (คอมมาคั่นหลักพันถูกตัดออกให้)
 */
export function cleanDecimal(value: string, max: number): string | null {
  const v = value.replace(/,/g, "");
  return /^\d*(\.\d{0,2})?$/.test(v) && Number(v) <= max ? v : null;
}

/** แถวที่กดเพิ่มแล้วยังไม่ได้กรอกอะไร — ไม่ส่ง และไม่ขวางการส่งงาน */
export const isBlankPart = (p: PartDraft) => p.name.trim() === "" && p.price === "";

/** ข้อความบอกว่าแถวนี้ยังขาดอะไร (null = ครบ) */
export function partProblem(p: PartDraft): string | null {
  if (p.name.trim() === "") return "กรอกชื่ออะไหล่";
  if (!(Number(p.qty) > 0)) return "จำนวนต้องมากกว่า 0";
  if (p.price === "" || p.price === ".") return "กรอกราคาต่อหน่วย (ไม่มีค่าใช้จ่ายใส่ 0)";
  return null;
}

export const toPartInputs = (drafts: PartDraft[]): JobPartInput[] =>
  drafts
    .filter((p) => !isBlankPart(p))
    // ยุบช่องว่างซ้ำ (backend ทำเหมือนกัน) ชื่อเดียวกันจะได้รวมเป็นรายการเดียวใน Auto Complete
    .map((p) => ({ name: p.name.replace(/\s+/g, " ").trim(), quantity: Number(p.qty), unitPrice: Number(p.price) }));

/** ราคารวมของ 1 รายการ เป็นสตางค์ — คิดด้วยจำนวนเต็มกันทศนิยมคลาด (ปัดเหมือน ROUND ใน SQL) */
const lineSatang = (quantity: number, unitPrice: number) =>
  Math.round((Math.round(quantity * 100) * Math.round(unitPrice * 100)) / 100);

export const lineTotal = (quantity: number, unitPrice: number) => lineSatang(quantity, unitPrice) / 100;

export const sumTotal = (parts: { quantity: number; unitPrice: number }[]) =>
  parts.reduce((sum, p) => sum + lineSatang(p.quantity, p.unitPrice), 0) / 100;

export const formatBaht = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatQty = (n: number) => n.toLocaleString("th-TH", { maximumFractionDigits: 2 });
