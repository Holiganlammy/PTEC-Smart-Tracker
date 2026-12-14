export { cn } from "cn"

/** ชื่อสาขาพร้อมคำนำ "สาขา" — ชื่อใน OPS บางรายการมีคำนี้อยู่แล้ว ไม่เติมซ้ำ */
export function branchLabel(name: string | null | undefined): string {
  if (!name) return "สาขา -"
  return name.includes("สาขา") ? name : `สาขา ${name}`
}
