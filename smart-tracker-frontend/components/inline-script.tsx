"use client";

/**
 * script ที่ต้องรันตอนเบราว์เซอร์อ่าน HTML (ก่อนวาดจอ)
 * ตามคู่มือ Next "preventing-flash-before-hydration": ฝั่ง client เปลี่ยน type เป็น text/plain React จึงไม่เตือนเรื่องแท็ก script
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
