"use client";

import Link from "next/link";
import { ShieldCheckIcon } from "lucide-react";
import { toDateStr } from "@/components/date-picker";
import { Button } from "@/components/ui/button";
import type { JobDetail, JobWarranty } from "@/lib/api";
import { daysBetween, describeSpan, formatWarrantyDate } from "./warranty-format";

const savedFormat = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC", // เวลาในฐานข้อมูลเป็นเวลาท้องถิ่น ไม่มี timezone — แสดงตามค่าที่เก็บ
});

function badgeOf(w: JobWarranty | null, today: string) {
  if (!w) return { label: "ยังไม่กำหนด", className: "bg-muted text-muted-foreground" };
  if (!w.hasWarranty || !w.endDate) return { label: "ไม่มีประกัน", className: "bg-muted text-muted-foreground" };
  return w.endDate >= today
    ? { label: "อยู่ในประกัน", className: "bg-success-soft text-success" }
    : { label: "หมดประกัน", className: "bg-danger/10 text-danger" };
}

/**
 * การ์ด "สถานะประกัน" (Figma Page 17) — ใช้ในหน้าติดตามงานและหน้าประกันงานซ่อม
 * withAction = มีปุ่มไปหน้ากำหนด/แก้ประกัน (เฉพาะคนที่มีสิทธิ์)
 */
export function WarrantyCard({ job, withAction = false }: { job: JobDetail; withAction?: boolean }) {
  const w = job.warranty;
  const today = toDateStr(new Date());
  const badge = badgeOf(w, today);

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-1.5 font-heading text-base font-medium">
          <ShieldCheckIcon className="size-4 text-muted-foreground" />
          สถานะประกัน
        </h3>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${badge.className}`}>{badge.label}</span>
      </div>

      {!w ? (
        <p className="text-sm text-muted-foreground">
          Head ผู้รับเหมายังไม่ได้กำหนดประกันของงานนี้ เมื่อกำหนดแล้วผู้ว่าจ้างจะได้รับแจ้งทาง LINE
        </p>
      ) : (
        <div className="space-y-2 text-sm">
          {w.endDate ? (
            <dl className="space-y-1">
              <Row label="เริ่มนับ (วันส่งงาน)" value={formatWarrantyDate(w.startDate)} />
              <Row label="สิ้นสุด" value={formatWarrantyDate(w.endDate)} />
              <Row label="ระยะเวลา" value={describeSpan(w.startDate, w.endDate)} />
              {w.endDate >= today && <Row label="เหลืออีก" value={`${daysBetween(today, w.endDate)} วัน`} />}
            </dl>
          ) : (
            <p className="text-muted-foreground">งานนี้ไม่มีการรับประกัน</p>
          )}
          {w.note && <p className="rounded-lg bg-muted px-3 py-2 text-xs wrap-break-word whitespace-pre-line">{w.note}</p>}
          <p className="text-xs text-muted-foreground">
            บันทึกโดย {[w.byName ?? "—", savedFormat.format(new Date(w.at))].join(" · ")}
          </p>
        </div>
      )}

      {withAction && job.canSetWarranty && (
        <Button
          variant={w ? "outline" : "default"}
          className={`h-12 w-full rounded-xl ${w ? "" : "bg-brand text-white hover:bg-brand/90"}`}
          nativeButton={false}
          render={<Link href={`/jobs/${job.id}/warranty`} />}
        >
          {w ? "แก้ไขประกัน" : "กำหนดประกันงาน"}
        </Button>
      )}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{value}</dd>
    </div>
  );
}
