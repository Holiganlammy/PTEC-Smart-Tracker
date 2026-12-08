/** เวลาไทยล่วงหน้า UTC 7 ชั่วโมง (ไม่มีเวลาออมแสง) */
const THAI_OFFSET_MS = 7 * 60 * 60_000;

/**
 * คอลัมน์เวลาในฐานข้อมูลเป็นเวลาไทยบนนาฬิกา (datetime2 ไม่มี timezone) และ driver ตั้ง useUTC: true
 * → Date ที่อ่าน/เขียนผ่าน driver ต้องมี "ตัวเลข UTC = เวลาบนนาฬิกาไทย"
 *
 * ใช้ฟังก์ชันนี้แทน new Date() เมื่อจะเขียนลงฐานข้อมูล หรือเทียบกับค่าที่อ่านจากฐานข้อมูล
 * (ถ้าเขียนด้วย query ให้ใช้ SYSDATETIME() ได้เลย) — ค่าที่ได้ไม่ใช่ "เวลาจริง" ห้ามใช้ตั้งวันหมดอายุ cookie/token
 */
export function wallClock(instant: number = Date.now()): Date {
  return new Date(instant + THAI_OFFSET_MS);
}
