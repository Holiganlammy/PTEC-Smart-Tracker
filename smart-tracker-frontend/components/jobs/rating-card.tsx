"use client";

import Link from "next/link";
import { StarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { JobDetail, JobRatingPart } from "@/lib/api";
import { RATING_PARTS } from "./rating-format";
import { ScoreBadge } from "./rating-stars";

const ratedFormat = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC", // เวลาในฐานข้อมูลเป็นเวลาท้องถิ่น ไม่มี timezone — แสดงตามค่าที่เก็บ
});

/**
 * การ์ด "ผลประเมินงาน" ในหน้าติดตามงาน: ดาวรวม + ผลแต่ละส่วน (Operation / ผู้จัดการสาขา)
 * ผู้ประเมินที่ยังไม่ได้ประเมินส่วนของตัวเองมีปุ่ม "ประเมินงาน" ไปหน้าฟอร์ม (ปุ่มอยู่จนกว่าจะส่ง)
 * แสดงเฉพาะงานหลักที่ปิดแล้ว (job.rating ไม่เป็น null)
 */
export function RatingCard({ job }: { job: JobDetail }) {
  const rating = job.rating;
  if (!rating) return null;
  const done = rating.parts.length;

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-1.5 font-heading text-base font-medium">
          <StarIcon className="size-4 text-muted-foreground" />
          ผลประเมินงาน
        </h3>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
            rating.complete
              ? "bg-success-soft text-success"
              : done > 0
                ? "bg-warning-soft text-warning"
                : "bg-muted text-muted-foreground"
          }`}
        >
          {rating.complete ? "ประเมินครบ 2 ส่วน" : done > 0 ? `ประเมินแล้ว ${done}/2 ส่วน` : "ยังไม่มีผลประเมิน"}
        </span>
      </div>

      {rating.average !== null && <ScoreBadge average={rating.average} className="size-5" />}

      <ul className="space-y-2.5">
        {RATING_PARTS.map((meta) => {
          const saved = rating.parts.find((p) => p.part === meta.part);
          return (
            <li key={meta.part} className="space-y-1.5 rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 font-medium">
                  {meta.no}. {meta.title}
                </p>
                {saved ? (
                  <ScoreBadge average={saved.average} />
                ) : (
                  <span className="shrink-0 text-xs text-muted-foreground">รอประเมิน</span>
                )}
              </div>
              {saved && <PartDetail saved={saved} />}
            </li>
          );
        })}
      </ul>

      {done === 0 && !rating.canRate && (
        <p className="text-xs text-muted-foreground">
          ผู้ว่าจ้างจะประเมินผลงานหลังปิดงาน คะแนนจะแสดงที่นี่และในหน้า “คะแนนของฉัน”
        </p>
      )}

      {rating.canRate && (
        <Button
          className="h-12 w-full rounded-xl bg-brand text-white hover:bg-brand/90"
          nativeButton={false}
          render={<Link href={`/jobs/${job.id}/rating`} />}
        >
          ประเมินงาน
        </Button>
      )}
    </section>
  );
}

function PartDetail({ saved }: { saved: JobRatingPart }) {
  return (
    <>
      {saved.comment && (
        <p className="rounded-lg bg-card px-3 py-2 text-xs leading-relaxed wrap-break-word whitespace-pre-line">
          “{saved.comment}”
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        ประเมินโดย {[saved.byName ?? "—", ratedFormat.format(new Date(saved.at))].join(" · ")}
      </p>
    </>
  );
}
