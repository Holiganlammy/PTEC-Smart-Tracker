import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans_Thai, Kanit } from "next/font/google";
import "./globals.css";
import { InlineScript } from "@/components/inline-script";
import { LiffOpeningScreen } from "@/components/liff-opening-screen";
import { LiffStateRedirect } from "@/components/liff-state-redirect";
import { LIFF_OPENING_SCRIPT } from "@/lib/liff-opening";
import { Toaster } from "@/components/ui/sonner"

const plexThai = IBM_Plex_Sans_Thai({
  variable: "--font-plex-thai",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

const kanit = Kanit({
  variable: "--font-kanit",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "PTEC Contractor Portal",
  description: "ระบบแจ้งซ่อมสำหรับผู้รับเหมา PTEC",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: attribute ของ <html> ถูกเติมก่อน React ทำงาน (data-liff-opening จาก script ด้านล่าง
    // และ style="--android-safe-area-inset-…" จากแอป LINE บน Android) — มีผลเฉพาะแท็กนี้ แท็กข้างในยังเตือนตามปกติ
    <html
      lang="th"
      className={`${plexThai.variable} ${kanit.variable} ${plexMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={LIFF_OPENING_SCRIPT} />
      </head>
      <body className="min-h-full bg-muted/40">
        {/* ออกแบบสำหรับมือถือ: โทรศัพท์ (กว้าง < 480px เช่น iPhone 16 Pro Max = 440px) เต็มจอ
            จอที่กว้างกว่านั้น (iPad/คอม) จำกัดความกว้างไว้ที่ 430px กลางจอ */}
        <div className="mx-auto flex min-h-dvh w-full max-w-none flex-col bg-background shadow-sm min-[480px]:max-w-[430px]">
          <LiffStateRedirect />
          {children}
          <Toaster position="top-center" />
        </div>
        <LiffOpeningScreen />
      </body>
    </html>
  );
}
