/** หน้า loading เต็มจอ ตอนเปิดจากปุ่มในการ์ด LINE — ซ่อนไว้ตลอด แสดงเฉพาะตอน <html> มี data-liff-opening (ดู lib/liff-opening.ts) */
export function LiffOpeningScreen() {
  return (
    <div
      role="status"
      className="liff-opening fixed inset-0 z-[100] flex-col items-center justify-center gap-3 bg-background px-8 text-center"
    >
      <span aria-hidden className="mb-2 size-12 animate-spin rounded-full border-4 border-brand/20 border-t-brand" />
      <p className="font-heading text-lg font-medium">PTEC Contractor Portal</p>
      <p className="text-sm text-muted-foreground">กำลังเปิดหน้าที่เลือก…</p>
    </div>
  );
}
