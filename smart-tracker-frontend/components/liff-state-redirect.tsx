"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { initLiff } from "@/lib/liff";
import { hasDeepLink, setOpening } from "@/lib/liff-opening";

/** รอให้ SDK พาไปเองก่อน (มิลลิวินาที) ถ้ายังอยู่หน้าเดิมค่อยพาไปเอง */
const SDK_REDIRECT_WAIT_MS = 1_500;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * รับลิงก์ LIFF ที่มี path ต่อท้าย (เช่น ปุ่ม "ดูงานและรับงาน" ในการ์ด LINE → https://liff.line.me/{id}/jobs/33)
 *
 * LINE เปิดหน้า endpoint (หน้าหลัก) พร้อม ?liff.state=/jobs/33 ก่อน แล้ว SDK ถึงจะพาไป /jobs/33 ตอน liff.init()
 * แต่แอปเรียก liff.init() เฉพาะตอนต้องล็อกอิน LINE ใหม่ (ปกติใช้ refresh cookie) จึงค้างอยู่หน้าหลัก — ที่นี่เรียก init ให้ทุกครั้งที่มี liff.state
 * ถ้า SDK ไม่ได้พาไปให้ (หรือแค่เปลี่ยน URL เฉย ๆ) ก็พาไปเองด้วย router
 */
export function LiffStateRedirect() {
  const router = useRouter();

  // ตอน dev: Strict Mode ล้าง attribute ของ <html> ที่ script ใน <head> ใส่ไว้ → ใส่ซ้ำก่อนวาดจอ
  useLayoutEffect(() => {
    if (hasDeepLink()) setOpening(true);
  }, []);

  useEffect(() => {
    const startPath = location.pathname;
    if (!new URLSearchParams(location.search).has("liff.state")) return;

    let cancelled = false;
    // SDK พาไปหน้าปลายทางด้วย location.replace (โหลดหน้าใหม่) → ถ้ากำลังออกจากหน้านี้ ไม่ต้องพาไปซ้ำ และคงหน้า loading ไว้
    let leaving = false;
    const onLeave = () => {
      leaving = true;
    };
    window.addEventListener("beforeunload", onLeave);

    void (async () => {
      try {
        await initLiff();
      } catch {
        // init ไม่ผ่าน (เช่น ยังไม่ตั้ง LIFF ID) — ปล่อยให้ขั้นล็อกอินแสดง error เอง
      }
      await sleep(SDK_REDIRECT_WAIT_MS);
      if (cancelled || leaving) return;

      const state = new URLSearchParams(location.search).get("liff.state");
      let target: string | null = null;
      if (state) {
        target = state.startsWith("/") ? state : `/${state}`;
      } else if (location.pathname !== startPath) {
        target = location.pathname + location.search + location.hash;
      }
      // เฉพาะ path ในแอปนี้ (กัน open redirect ด้วย //host)
      if (target && !target.startsWith("//")) {
        router.replace(target);
        // รอให้ถึงหน้าปลายทางก่อนปิดหน้า loading (ไม่เกิน 10 วินาที)
        for (let i = 0; i < 100 && location.pathname === startPath; i++) await sleep(100);
      }
      setOpening(false);
    })();

    return () => {
      cancelled = true;
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [router]);

  return null;
}
