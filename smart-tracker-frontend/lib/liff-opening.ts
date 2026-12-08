/**
 * หน้า loading ตอนเปิดแอปจากลิงก์ที่มีหน้าปลายทาง (ปุ่มในการ์ด LINE)
 * LINE เปิดหน้าแรกพร้อม ?liff.state=/jobs/45 ก่อนเสมอ แล้ว SDK ค่อยพาไป — จึงเอาหน้า loading ทับไว้ ไม่ให้เห็นหน้าหลักวูบ
 * แสดง/ซ่อนด้วย attribute บน <html> (ดู globals.css และ components/liff-opening-screen.tsx)
 */
const ATTR = "data-liff-opening";

/** ค้างหน้า loading นานสุดเท่านี้ กันผู้ใช้ติดอยู่ถ้ามีอะไรพลาด */
const MAX_MS = 12_000;

/** liff.state ที่ชี้ไปหน้าอื่นที่ไม่ใช่หน้าแรก ("/jobs/45" ใช่ — "/" หรือ "/?x=1" ไม่ใช่) */
const DEEP_PATH = /^\/?[^/?#]/;

/** URL ปัจจุบันเป็นลิงก์ที่กำลังจะพาไปหน้าอื่นไหม */
export function hasDeepLink(): boolean {
  return DEEP_PATH.test(new URLSearchParams(location.search).get("liff.state") ?? "");
}

export function setOpening(on: boolean) {
  document.documentElement.toggleAttribute(ATTR, on);
}

/** script ใน <head>: ทำงานก่อนหน้าจอวาดครั้งแรก (ถ้ารอ React หน้าหลักจะโผล่ก่อน) */
export const LIFF_OPENING_SCRIPT = `(function(){try{var s=new URLSearchParams(location.search).get("liff.state");if(s&&${DEEP_PATH}.test(s)){var d=document.documentElement;d.setAttribute("${ATTR}","");setTimeout(function(){d.removeAttribute("${ATTR}")},${MAX_MS})}}catch(e){}})()`;
