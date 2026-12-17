"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckIcon, ClockIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DatePicker, toDateStr } from "@/components/date-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, refOf, RoleId, type JobDetail } from "@/lib/api";
import { useJob } from "./use-job";
import { WarrantyCard } from "./warranty-card";
import {
  addDuration,
  describeSpan,
  formatWarrantyDate,
  MAX_WARRANTY_YEARS,
  UNIT_ITEMS,
  WARRANTY_PRESETS,
  type WarrantyUnit,
} from "./warranty-format";

const STATUS_COMPLETED = 7;

const deliveredFormat = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC", // เวลาในฐานข้อมูลเป็นเวลาท้องถิ่น ไม่มี timezone — แสดงตามค่าที่เก็บ
});

/** เวลาส่งงานล่าสุด (ISO) — ใช้เป็นวันเริ่มนับประกัน server คิดแบบเดียวกัน */
export function deliveredAt(job: JobDetail): string | null {
  return [...job.timeline].reverse().find((e) => e.action === "delivered")?.at ?? job.repairedAt;
}

/** หน้า "ประกันงานซ่อม" (Figma Page 17): ขั้นต่อจากส่งมอบงาน บันทึกแล้วงานปิดในระบบ */
export function JobWarrantyView({ id }: { id: string }) {
  const { gate, job, error } = useJob(id);

  if (gate.name === "loading") {
    return <p className="p-8 text-center text-sm text-muted-foreground">กำลังโหลด…</p>;
  }
  if (gate.name === "error") {
    return <p className="p-8 text-center text-sm text-danger">{gate.message}</p>;
  }
  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <p className="text-sm text-danger">{error}</p>
        <Button variant="outline" className="h-12 w-full rounded-xl" nativeButton={false} render={<Link href="/jobs" />}>
          ย้อนกลับ
        </Button>
      </div>
    );
  }
  if (!job) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  const delivered = deliveredAt(job);
  return (
    <div className="space-y-4 p-4">
      <header className="space-y-1">
        <h2 className="font-heading text-2xl font-semibold">ประกันงานซ่อม</h2>
        <p className="text-sm text-muted-foreground">
          {refOf(job) ? `${refOf(job)} · ` : ""}
          <span className="font-mono">{job.jobCode}</span>
          {` · ${job.jobType ?? "งานซ่อม"}`}
          {delivered ? ` · ผู้รับเหมาส่งงานเมื่อ ${deliveredFormat.format(new Date(delivered))} น.` : ""}
        </p>
      </header>

      {job.canSetWarranty && <WarrantyForm job={job} isAdmin={gate.me.roleId === RoleId.ADMIN} />}
      <WarrantyCard job={job} />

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

function WarrantyForm({ job, isAdmin }: { job: JobDetail; isAdmin: boolean }) {
  const router = useRouter();
  const saved = job.warranty;
  const start = saved?.startDate ?? (deliveredAt(job) ?? toDateStr(new Date())).slice(0, 10);
  const closing = job.statusId !== STATUS_COMPLETED;

  const [hasWarranty, setHasWarranty] = useState(saved?.hasWarranty ?? true);
  // กรอกได้ 2 ทาง: จำนวน + หน่วย (คำนวณวันสิ้นสุดให้) หรือเลือกวันสิ้นสุดเอง (ล้างช่องจำนวน)
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState<WarrantyUnit>("month");
  const [endDate, setEndDate] = useState(saved?.endDate ?? "");
  const [note, setNote] = useState(saved?.note ?? "");
  const [confirmOpen, setConfirmOpen] = useState(false); // กล่องยืนยันก่อนบันทึกแล้วปิดงาน
  const [busy, setBusy] = useState(false);

  const maxEnd = addDuration(start, MAX_WARRANTY_YEARS, "year");
  const endProblem = !endDate
    ? null
    : endDate <= start
      ? "วันสิ้นสุดต้องอยู่หลังวันส่งงาน"
      : endDate > maxEnd
        ? `ประกันยาวได้ไม่เกิน ${MAX_WARRANTY_YEARS} ปี`
        : null;
  const ready = !hasWarranty || (endDate !== "" && endProblem === null);

  function setDuration(nextAmount: string, nextUnit: WarrantyUnit) {
    setAmount(nextAmount);
    setUnit(nextUnit);
    const n = Number(nextAmount);
    setEndDate(n > 0 ? addDuration(start, n, nextUnit) : "");
  }

  /** ครั้งแรกบันทึกแล้วงานปิด (หัวหน้าแก้เองไม่ได้) จึงถามยืนยันก่อน — แอดมินแก้ประกันที่ปิดแล้วบันทึกได้เลย */
  function onSaveClick() {
    if (closing) setConfirmOpen(true);
    else void save();
  }

  async function save() {
    setBusy(true);
    try {
      await api.saveWarranty(job.id, {
        hasWarranty,
        endDate: hasWarranty ? endDate : undefined,
        note: note.trim() || undefined,
      });
      toast.success(closing ? "บันทึกประกันและปิดงานแล้ว" : "บันทึกการแก้ไขแล้ว");
      router.replace(`/jobs/${job.id}`); // busy ค้างไว้จนเปลี่ยนหน้า กันกดซ้ำ
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "บันทึกประกันไม่สำเร็จ");
      if (e instanceof ApiError && e.status === 409) {
        router.replace(`/jobs/${job.id}`); // สถานะเปลี่ยนไปแล้ว
        return;
      }
      setConfirmOpen(false);
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-heading text-base font-medium">กำหนดประกันงานซ่อม</h3>
        <span className="shrink-0 rounded-full bg-sub-accent/10 px-2.5 py-1 text-xs font-medium text-sub-accent">
          {isAdmin ? "Head / แอดมิน" : "เฉพาะ Head"}
        </span>
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium">การรับประกัน</p>
        <div role="group" aria-label="การรับประกัน" className="flex gap-2">
          {[
            { value: true, label: "มีประกัน" },
            { value: false, label: "ไม่มีประกัน" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              disabled={busy}
              aria-pressed={hasWarranty === o.value}
              onClick={() => setHasWarranty(o.value)}
              className={`h-9 rounded-full border px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
                hasWarranty === o.value ? "border-foreground bg-foreground text-background" : "text-muted-foreground"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {hasWarranty && (
        <>
          <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-3 text-sm">
            <ClockIcon className="size-4 shrink-0 text-muted-foreground" />
            <span>
              <span className="text-muted-foreground">เริ่มนับประกัน: </span>
              <span className="font-medium">วันส่งงาน {formatWarrantyDate(start)}</span>
            </span>
          </p>

          <div className="space-y-2">
            <Label htmlFor="warranty-amount">
              ระยะเวลาประกัน <span className="text-danger">*</span>
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <Input
                id="warranty-amount"
                inputMode="numeric"
                value={amount}
                disabled={busy}
                placeholder="เช่น 3"
                className="h-11 rounded-lg"
                onChange={(e) => setDuration(e.target.value.replace(/\D/g, "").slice(0, 4), unit)}
              />
              <Select items={UNIT_ITEMS} value={unit} disabled={busy} onValueChange={(v) => v && setDuration(amount, v)}>
                <SelectTrigger aria-label="หน่วยระยะเวลา" className="w-full rounded-lg data-[size=default]:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {UNIT_ITEMS.map((u) => (
                    <SelectItem key={u.value} value={u.value}>
                      {u.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WARRANTY_PRESETS.map((p) => {
                const active = amount === String(p.amount) && unit === p.unit;
                return (
                  <button
                    key={p.label}
                    type="button"
                    disabled={busy}
                    aria-pressed={active}
                    onClick={() => setDuration(String(p.amount), p.unit)}
                    className={`h-9 rounded-full border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
                      active ? "border-brand bg-brand/10 font-medium text-brand" : "text-muted-foreground"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="warranty-end">วันสิ้นสุดประกัน</Label>
            <DatePicker
              id="warranty-end"
              value={endDate}
              min={addDuration(start, 1, "day")}
              disabled={busy}
              invalid={endProblem !== null}
              onChange={(next) => {
                setAmount("");
                setEndDate(next);
              }}
            />
            {endProblem ? (
              <p className="text-xs text-danger">{endProblem}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {endDate
                  ? `ตรงกับ ${formatWarrantyDate(endDate)} · รวม ${describeSpan(start, endDate)}`
                  : "กรอกระยะเวลา กดปุ่มลัด หรือเลือกวันสิ้นสุด"}
              </p>
            )}
          </div>
        </>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="warranty-note">รายละเอียดการรับประกัน</Label>
        <Textarea
          id="warranty-note"
          value={note}
          rows={3}
          maxLength={1000}
          disabled={busy}
          placeholder={
            hasWarranty
              ? "เช่น ครอบคลุมอาการเดิมและอะไหล่ที่เปลี่ยน ไม่รวมความเสียหายจากการใช้งานผิดวิธี"
              : "เช่น เป็นการตรวจเช็กอย่างเดียว ไม่มีการเปลี่ยนอะไหล่"
          }
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <Button
          className="h-14 w-full rounded-xl bg-brand text-base text-white hover:bg-brand/90"
          disabled={busy || !ready}
          onClick={onSaveClick}
        >
          <CheckIcon className="size-5" />
          {busy && !confirmOpen ? "กำลังบันทึก…" : "บันทึกประกัน"}
        </Button>
        {closing && (
          <p className="text-center text-xs text-muted-foreground">
            บันทึกแล้วงานจะปิด แก้ไขประกันภายหลังได้โดยแอดมินเท่านั้น
          </p>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="บันทึกประกันและปิดงาน?"
        description="บันทึกแล้วงานจะปิดทันที หัวหน้าแก้ไขประกันภายหลังไม่ได้ ต้องให้แอดมินแก้ให้"
        confirmLabel="บันทึกและปิดงาน"
        busyLabel="กำลังบันทึก…"
        cancelLabel="ตรวจดูอีกครั้ง"
        busy={busy}
        onConfirm={() => void save()}
      >
        <p className="rounded-xl bg-muted px-3 py-2.5 text-sm font-medium">
          {hasWarranty && endDate
            ? `มีประกันถึง ${formatWarrantyDate(endDate)} · รวม ${describeSpan(start, endDate)}`
            : "ไม่มีประกัน"}
        </p>
      </ConfirmDialog>
    </section>
  );
}
