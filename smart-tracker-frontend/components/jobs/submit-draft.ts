/**
 * ร่างของหน้าส่งงานซ่อม เก็บใน localStorage ของเครื่อง (ไม่ต้องใช้เน็ต)
 * เน็ตหลุดหรือหน้าถูกปิดไป เปิดใหม่แล้วข้อความกับรายการอะไหล่ยังอยู่ — รูปไม่ได้เก็บ
 */
import type { PartDraft } from "./parts-format";

export type SubmitDraft = {
  /** วันเวลาซ่อมเสร็จที่ผู้ใช้เลือกเอง (null = ยังใช้เวลาปัจจุบัน) */
  repaired: { date: string; time: string } | null;
  details: string;
  parts: PartDraft[];
};

type Stored = SubmitDraft & { savedAt: number; reworkAt: string | null };

const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const keyOf = (jobId: string) => `smt:submit-draft:${jobId}`;

const isPart = (p: unknown): p is PartDraft => {
  const row = p as Partial<PartDraft> | null;
  return typeof row?.name === "string" && typeof row.qty === "string" && typeof row.price === "string";
};

export function clearDraft(jobId: string) {
  try {
    localStorage.removeItem(keyOf(jobId));
  } catch {
    // เครื่องที่ปิด localStorage: ไม่มีร่างให้ลบ
  }
}

export function writeDraft(jobId: string, reworkAt: string | null, draft: SubmitDraft) {
  try {
    const stored: Stored = { ...draft, reworkAt, savedAt: Date.now() };
    localStorage.setItem(keyOf(jobId), JSON.stringify(stored));
  } catch {
    // พื้นที่เต็ม/ถูกปิด: ฟอร์มยังใช้งานได้ตามปกติ แค่ไม่มีร่าง
  }
}

/** reworkAt = เวลาถูกตีกลับครั้งล่าสุดของงานตอนนี้ ร่างที่เก็บไว้ก่อนการตีกลับรอบนั้นไม่เอามาใช้ */
export function readDraft(jobId: string, reworkAt: string | null): SubmitDraft | null {
  try {
    const raw = localStorage.getItem(keyOf(jobId));
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<Stored>;
    const fresh = Date.now() - Number(d.savedAt) < MAX_AGE_MS && d.reworkAt === reworkAt;
    if (!fresh || typeof d.details !== "string" || !Array.isArray(d.parts)) {
      clearDraft(jobId);
      return null;
    }
    const r = d.repaired;
    return {
      repaired: typeof r?.date === "string" && typeof r.time === "string" ? r : null,
      details: d.details,
      // ออก key ใหม่ ไม่ให้ชนกับแถวที่จะกดเพิ่มต่อจากนี้
      parts: d.parts.filter(isPart).map((p, i) => ({ ...p, key: `draft-${i}` })),
    };
  } catch {
    return null;
  }
}
