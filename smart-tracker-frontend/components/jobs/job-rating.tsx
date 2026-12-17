"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckIcon, ClockIcon, FileTextIcon, SendIcon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, refOf, type JobDetail, type JobRating, type RatingPart } from "@/lib/api";
import { deliveredAt } from "./job-warranty";
import { formatDuration } from "./job-timeline";
import { JobPhotos } from "./job-photos";
import {
  averageOf,
  filledStars,
  formatScore,
  levelText,
  MAX_SCORE,
  partMeta,
  RATING_PARTS,
  type RatingPartMeta,
} from "./rating-format";
import { Stars, StarInput } from "./rating-stars";
import { useJob } from "./use-job";

const dateTimeFormat = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC", // เวลาในฐานข้อมูลเป็นเวลาท้องถิ่น ไม่มี timezone — แสดงตามค่าที่เก็บ
});

const baht = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });

/** หน้า "ประเมินผลงานผู้รับเหมา" (Figma Page 9): ประเมินได้หลังปิดงาน (คีย์ประกันเสร็จ) ส่วนละครั้ง */
export function JobRatingView({ id }: { id: string }) {
  const { gate, job, error } = useJob(id);

  if (gate.name === "loading") {
    return <p className="p-8 text-center text-sm text-muted-foreground">กำลังโหลด…</p>;
  }
  if (gate.name === "error") {
    return <p className="p-8 text-center text-sm text-danger">{gate.message}</p>;
  }
  if (error) {
    return <Problem message={error} />;
  }
  if (!job) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }
  if (!job.rating) {
    return <Problem message="ประเมินได้หลังปิดงานเท่านั้น (ต้องคีย์ประกันงานซ่อมให้เรียบร้อยก่อน)" jobId={job.id} />;
  }

  const delivered = deliveredAt(job);
  return (
    <div className="space-y-4 p-4">
      <header className="space-y-1">
        <h2 className="font-heading text-2xl font-semibold">ประเมินผลงานผู้รับเหมา</h2>
        <p className="text-sm text-muted-foreground">
          {refOf(job) ? `${refOf(job)} · ` : ""}
          <span className="font-mono">{job.jobCode}</span>
          {` · ${job.jobType ?? "งานซ่อม"}`}
          {delivered ? ` · ผู้รับเหมาส่งงานเมื่อ ${dateTimeFormat.format(new Date(delivered))} น.` : ""}
        </p>
      </header>

      <RatingForm job={job} rating={job.rating} />
      <Contractor job={job} delivered={delivered} />

      <Button
        variant="outline"
        className="h-12 w-full rounded-xl"
        nativeButton={false}
        render={<Link href={`/jobs/${job.id}`} />}
      >
        กลับไปหน้าติดตามงาน
      </Button>
    </div>
  );
}

function Problem({ message, jobId }: { message: string; jobId?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <p className="text-sm text-danger">{message}</p>
      <Button
        variant="outline"
        className="h-12 w-full rounded-xl"
        nativeButton={false}
        render={<Link href={jobId ? `/jobs/${jobId}` : "/jobs"} />}
      >
        ย้อนกลับ
      </Button>
    </div>
  );
}

const emptyDraft = () => Array.from({ length: MAX_SCORE }, () => 0);

/** ฟอร์ม 2 แท็บ + การ์ดคะแนนรวม (คะแนนที่กำลังกรอกอัปเดตในการ์ดทันที) */
function RatingForm({ job, rating }: { job: JobDetail; rating: JobRating }) {
  const router = useRouter();
  const mine = rating.canRate; // ส่วนที่ผู้ใช้คนนี้ประเมินได้
  const [tab, setTab] = useState<RatingPart>(mine ?? rating.parts[0]?.part ?? "operation");
  const [draft, setDraft] = useState<number[]>(emptyDraft);
  const [comment, setComment] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false); // กล่องยืนยันก่อนส่ง (ส่งแล้วแก้ไขไม่ได้)
  const [busy, setBusy] = useState(false);

  const meta = partMeta(tab);
  const saved = rating.parts.find((p) => p.part === tab);
  const editing = !saved && mine === tab;
  const complete = draft.every((v) => v > 0);

  async function submit() {
    if (!mine) return;
    setBusy(true);
    try {
      await api.rateJob(job.id, { part: mine, scores: draft, comment: comment.trim() || undefined });
      toast.success("ส่งผลการประเมินแล้ว");
      router.replace(`/jobs/${job.id}`); // busy ค้างไว้จนเปลี่ยนหน้า กันกดซ้ำ
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ส่งผลการประเมินไม่สำเร็จ");
      if (e instanceof ApiError && (e.status === 409 || e.status === 403)) {
        router.replace(`/jobs/${job.id}`); // ถูกประเมินไปแล้ว/สถานะเปลี่ยน
        return;
      }
      setConfirmOpen(false);
      setBusy(false);
    }
  }

  // คะแนนที่แสดงในการ์ดรวม: ที่บันทึกแล้ว หรือที่กำลังกรอก (ส่วนของผู้ใช้เอง)
  const shown = (part: RatingPart): number[] | null =>
    rating.parts.find((p) => p.part === part)?.scores ?? (mine === part && draft.some((v) => v > 0) ? draft : null);
  const overall = averageOf(RATING_PARTS.flatMap((p) => shown(p.part) ?? []));

  return (
    <>
      <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm">
        <div role="tablist" aria-label="ส่วนการประเมิน" className="grid gap-1 rounded-2xl bg-muted p-1">
          {RATING_PARTS.map((p) => {
            const active = p.part === tab;
            const done = rating.parts.some((x) => x.part === p.part);
            return (
              <button
                key={p.part}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={busy}
                onClick={() => setTab(p.part)}
                className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
                  active ? "bg-card shadow-sm" : "text-muted-foreground"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    {p.no}. {p.title}
                  </span>
                  <span className="block text-xs">{p.subtitle}</span>
                </span>
                {done && <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-label="ประเมินแล้ว" />}
              </button>
            );
          })}
        </div>

        {saved ? (
          <SavedPart meta={meta} scores={saved.scores} comment={saved.comment} byName={saved.byName} at={saved.at} />
        ) : editing ? (
          <>
            <ol className="divide-y">
              {meta.topics.map((t, i) => (
                <li key={t.title} className="space-y-2 py-4 first:pt-1">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium">
                      {i + 1}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <p className="font-medium">{t.title}</p>
                      <p className="text-sm leading-relaxed text-muted-foreground">{t.hint}</p>
                    </div>
                  </div>
                  <div className="space-y-1.5 pl-9">
                    <StarInput
                      value={draft[i]}
                      label={t.title}
                      disabled={busy}
                      onChange={(n) => setDraft((d) => d.map((v, k) => (k === i ? n : v)))}
                    />
                    <p className="text-xs text-muted-foreground">{levelText(draft[i])}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="space-y-1.5 border-t pt-4">
              <label htmlFor="rating-comment" className="text-xs text-muted-foreground">
                ข้อเสนอแนะเพิ่มเติม (ไม่บังคับ)
              </label>
              <Textarea
                id="rating-comment"
                value={comment}
                rows={3}
                maxLength={1000}
                disabled={busy}
                placeholder={
                  tab === "operation"
                    ? "เช่น ช่างทำงานเรียบร้อย แจ้งความคืบหน้าสม่ำเสมอ"
                    : "เช่น ช่างสุภาพ เก็บงานเรียบร้อย อธิบายการใช้งานชัดเจน"
                }
                onChange={(e) => setComment(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Button
                className="h-14 w-full rounded-xl bg-brand text-base text-white hover:bg-brand/90"
                disabled={busy || !complete}
                onClick={() => setConfirmOpen(true)}
              >
                <SendIcon className="size-5" />
                ส่งผลการประเมิน
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                {complete ? "ส่งแล้วแก้ไขไม่ได้" : "ให้คะแนนให้ครบทุกหัวข้อก่อนส่ง"}
              </p>
            </div>
          </>
        ) : (
          <p className="rounded-xl bg-muted px-3 py-6 text-center text-sm text-muted-foreground">
            {mine ? `ส่วนนี้ประเมินโดย${meta.rater} ส่วนของคุณอยู่อีกแท็บ` : `รอ${meta.rater}ประเมินส่วนนี้`}
          </p>
        )}
      </section>

      <Summary overall={overall} shown={shown} />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="ส่งผลการประเมิน?"
        description="ส่งแล้วแก้ไขไม่ได้ และผู้รับเหมาจะเห็นคะแนนกับข้อเสนอแนะนี้"
        confirmLabel="ส่งผลการประเมิน"
        busyLabel="กำลังส่ง…"
        cancelLabel="ตรวจดูอีกครั้ง"
        busy={busy}
        onConfirm={() => void submit()}
      >
        <p className="rounded-xl bg-muted px-3 py-2.5 text-sm">
          <span className="font-medium">
            {meta.no}. {meta.title}
          </span>
          <span className="block text-muted-foreground">
            คะแนนเฉลี่ย {formatScore(averageOf(draft) ?? 0)} / {MAX_SCORE}
          </span>
        </p>
      </ConfirmDialog>
    </>
  );
}

/** ผลที่ส่งแล้ว (อ่านอย่างเดียว) */
function SavedPart({
  meta,
  scores,
  comment,
  byName,
  at,
}: {
  meta: RatingPartMeta;
  scores: number[];
  comment: string | null;
  byName: string | null;
  at: string;
}) {
  return (
    <div className="space-y-3">
      <ol className="divide-y">
        {meta.topics.map((t, i) => (
          <li key={t.title} className="flex items-center justify-between gap-3 py-3 first:pt-1">
            <p className="min-w-0 text-sm">{t.title}</p>
            <span className="flex shrink-0 items-center gap-1.5">
              <Stars filled={scores[i]} />
              <span className="w-7 text-right text-sm font-semibold tabular-nums">{formatScore(scores[i])}</span>
            </span>
          </li>
        ))}
      </ol>
      {comment && (
        <p className="rounded-xl bg-muted px-3 py-2.5 text-sm leading-relaxed wrap-break-word whitespace-pre-line">
          “{comment}”
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        ประเมินโดย {[byName ?? "—", dateTimeFormat.format(new Date(at))].join(" · ")}
      </p>
    </div>
  );
}

/** การ์ด "คะแนนรวม": ค่าเฉลี่ยทุกหัวข้อที่ให้แล้ว + แถบคะแนนรายหัวข้อของแต่ละส่วน */
function Summary({ overall, shown }: { overall: number | null; shown: (part: RatingPart) => number[] | null }) {
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="space-y-1.5">
        <p className="text-sm">คะแนนรวม</p>
        <p className="flex items-baseline gap-1.5">
          <span className="font-heading text-4xl font-semibold tabular-nums">
            {overall === null ? "—" : formatScore(overall)}
          </span>
          <span className="text-base font-medium text-muted-foreground">/ {MAX_SCORE}</span>
        </p>
        <Stars filled={overall === null ? 0 : filledStars(overall)} className="size-4" />
      </div>

      {RATING_PARTS.map((p) => {
        const scores = shown(p.part);
        return (
          <div key={p.part} className="space-y-3 border-t pt-4">
            <p className="text-sm font-semibold">
              {p.no}. {p.title}
            </p>
            <ul className="space-y-3">
              {p.topics.map((t, i) => {
                const v = scores?.[i] ?? 0;
                return (
                  <li key={t.title} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-muted-foreground">{t.short}</span>
                      <span className="font-medium tabular-nums">{v > 0 ? formatScore(v) : "—"}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-amber-500" style={{ width: `${(v / MAX_SCORE) * 100}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/** การ์ด "ผู้รับเหมาที่ถูกประเมิน": ข้อมูลที่ผู้ประเมินใช้ประกอบการให้คะแนน (บริษัท/ส่งงานเมื่อ/อะไหล่/รูปหลังซ่อม) */
function Contractor({ job, delivered }: { job: JobDetail; delivered: string | null }) {
  const deliverer = [...job.timeline].reverse().find((e) => e.action === "delivered")?.actorName ?? null;
  const subs = [
    ...new Set(
      job.subJobs
        .filter((s) => s.statusCode !== "cancelled" && s.statusCode !== "rejected")
        .map((s) => s.venderName ?? s.venderCode),
    ),
  ];

  // SLA: เวลาแจ้งงานกับเวลาส่งงานในฐานข้อมูลเป็นเวลาท้องถิ่นเหมือนกัน เทียบกันตรง ๆ ได้
  const sla = job.priority?.slaHours ?? null;
  const slaLeftMs =
    sla !== null && delivered
      ? new Date(job.opsRequestedAt ?? job.requestedAt).getTime() + sla * 3600_000 - new Date(delivered).getTime()
      : null;
  const partsTotal = job.parts.reduce((s, p) => s + p.quantity * p.unitPrice, 0);
  const hasPhotos = job.attachments.some((a) => a.kind === "completed" && a.isImage);

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
      <h3 className="font-heading text-base font-medium">ผู้รับเหมาที่ถูกประเมิน</h3>
      <dl className="divide-y text-sm">
        <Item icon={<UserPlusIcon className="size-4" />} label="บริษัท · ผู้ส่งงาน">
          {[job.venderName ?? job.venderCode, deliverer].filter(Boolean).join(" · ")}
        </Item>
        {subs.length > 0 && (
          <Item icon={<SendIcon className="size-4" />} label="ผู้รับเหมาช่วง">
            {subs.join(" · ")}
          </Item>
        )}
        {delivered && (
          <Item icon={<ClockIcon className="size-4" />} label="ส่งงานเมื่อ">
            {dateTimeFormat.format(new Date(delivered))} น.
            {slaLeftMs !== null && (
              <span className={slaLeftMs >= 0 ? "text-success" : "text-danger"}>
                {slaLeftMs >= 0
                  ? ` · ภายใน SLA (เหลือ ${formatDuration(slaLeftMs)})`
                  : ` · เกิน SLA ${formatDuration(slaLeftMs)}`}
              </span>
            )}
          </Item>
        )}
        {job.parts.length > 0 && (
          <Item icon={<FileTextIcon className="size-4" />} label="อะไหล่/ค่าใช้จ่ายที่ผู้รับเหมาแจ้ง">
            <span className="block space-y-0.5">
              {job.parts.map((p) => (
                <span key={p.id} className="block">
                  {p.name} × {p.quantity}
                </span>
              ))}
              {partsTotal > 0 && (
                <span className="block text-xs font-normal text-muted-foreground">รวม {baht.format(partsTotal)} บาท</span>
              )}
            </span>
          </Item>
        )}
      </dl>
      {hasPhotos && (
        <div className="space-y-1 border-t pt-3">
          <p className="text-sm text-muted-foreground">รูปหลังซ่อมที่ผู้รับเหมาแนบ</p>
          <JobPhotos
            jobId={job.id}
            kind="completed"
            stepTitle="ส่งงาน"
            attachments={job.attachments}
            uploadable={false}
            onChange={() => {}}
          />
        </div>
      )}
    </section>
  );
}

function Item({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5 first:pt-0">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 space-y-0.5">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="font-medium wrap-break-word">{children}</dd>
      </div>
    </div>
  );
}
