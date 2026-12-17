"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BuildingIcon, ClockIcon } from "lucide-react";
import { toast } from "sonner";
import { VenderCombobox } from "@/components/admin/vender-combobox";
import { PICKED_VENDER_KEY } from "@/components/jobs/job-list";
import {
  filledStars,
  formatScore,
  MAX_SCORE,
  RATING_PARTS,
  type RatingPartMeta,
} from "@/components/jobs/rating-format";
import { Stars } from "@/components/jobs/rating-stars";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, RoleId, type CompanyScore, type ScoreFilter, type ScoreItem, type Vender } from "@/lib/api";
import { useMemberGate } from "@/lib/use-member-gate";

const FILTERS: { value: ScoreFilter; label: string }[] = [
  { value: "all", label: "ทั้งหมด" },
  { value: "high", label: "4.5 ขึ้นไป" },
  { value: "low", label: "ต่ำกว่า 4" },
];

const dateFormat = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC", // เวลาในฐานข้อมูลเป็นเวลาท้องถิ่น ไม่มี timezone — แสดงตามค่าที่เก็บ
});

/** คะแนนต่ำ (ต่ำกว่า 3.5) ไฮไลต์สีส้มให้เห็นว่าหัวข้อไหนต้องปรับปรุง (Figma) */
const isLow = (score: number) => score < 3.5;

const barPercent = (score: number) => `${(score / MAX_SCORE) * 100}%`;

/**
 * หน้า "คะแนนของฉัน" (Figma Page 11): บริษัทผู้รับเหมาดูผลประเมินจากผู้ว่าจ้างหลังปิดงาน
 * นับเฉพาะงานที่ประเมินครบ 2 ส่วน (Operation + ผู้จัดการสาขา) แอดมินเลือกดูทีละบริษัทได้
 */
export function ScoreView() {
  const gate = useMemberGate();
  const isAdmin = gate.name === "ready" && gate.me.roleId === RoleId.ADMIN;
  const canView = gate.name === "ready" && (isAdmin || gate.me.roleId === RoleId.CONTRACTOR || gate.me.roleId === RoleId.HEAD);
  const ownVender = gate.name === "ready" ? (gate.me.venderCode ?? "") : "";

  const [picked, setPicked] = useState<string | null>(null);
  const [venders, setVenders] = useState<Vender[] | null>(null);
  const [filter, setFilter] = useState<ScoreFilter>("all");
  const [score, setScore] = useState<CompanyScore | null>(null);
  const [items, setItems] = useState<ScoreItem[]>([]);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0); // กันผลของคำขอเก่าเขียนทับของใหม่

  // แอดมิน: ใช้บริษัทที่เลือกไว้ในหน้ารายการงาน (ไม่เคยเลือก = บริษัทของตัวเอง)
  useEffect(() => {
    if (!isAdmin) return;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPicked(window.sessionStorage.getItem(PICKED_VENDER_KEY));
    } catch {
      // อ่านไม่ได้ก็ใช้บริษัทของตัวเอง
    }
  }, [isAdmin]);

  const venderCode = isAdmin ? (picked ?? ownVender) : undefined;
  const ready = canView && (!isAdmin || !!venderCode);

  const load = useCallback(
    async (nextPage: number) => {
      const id = ++requestId.current;
      try {
        const res = await api.getScores({ filter, page: nextPage, venderCode });
        if (id !== requestId.current) return;
        setError(null);
        setScore(res);
        setPage(res.page);
        setItems((prev) => (nextPage === 1 ? res.items : [...prev, ...res.items]));
      } catch (e) {
        if (id !== requestId.current) return;
        const message = e instanceof Error ? e.message : "โหลดคะแนนไม่สำเร็จ";
        if (nextPage === 1) setError(message);
        else toast.error("โหลดเพิ่มไม่สำเร็จ", { description: message });
      }
    },
    [filter, venderCode],
  );

  useEffect(() => {
    if (!ready) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(1);
  }, [ready, load]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    api
      .getVenders()
      .then((list) => !cancelled && setVenders(list))
      .catch(() => !cancelled && setVenders([]));
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const venderOptions = useMemo(() => {
    if (!venders || !venderCode || venders.some((v) => v.venderCode === venderCode)) return venders;
    const name = gate.name === "ready" && venderCode === gate.me.venderCode ? gate.me.venderName : null;
    return [{ venderCode, venderName: name ?? venderCode }, ...venders];
  }, [venders, venderCode, gate]);

  function changeVender(code: string) {
    try {
      window.sessionStorage.setItem(PICKED_VENDER_KEY, code);
    } catch {
      // เก็บไม่ได้ก็แค่ไม่จำค่าที่เลือก
    }
    setPicked(code);
    setScore(null);
    setItems([]);
    setError(null);
  }

  async function loadMore() {
    setLoadingMore(true);
    await load(page + 1);
    setLoadingMore(false);
  }

  if (gate.name === "loading") {
    return <p className="p-8 text-center text-sm text-muted-foreground">กำลังโหลด…</p>;
  }
  if (gate.name === "error") {
    return <p className="p-8 text-center text-sm text-danger">{gate.message}</p>;
  }
  if (!canView) {
    return (
      <p className="px-6 py-14 text-center text-sm text-muted-foreground">
        หน้านี้สำหรับบริษัทผู้รับเหมา (ผู้รับเหมาช่วงและสาขาไม่มีคะแนนของตัวเอง)
      </p>
    );
  }

  const companyName = score?.venderName ?? gate.me.venderName ?? gate.me.venderCode ?? "";

  return (
    <div className="space-y-4 p-4">
      <header className="space-y-1">
        <h2 className="font-heading text-2xl font-semibold">คะแนนของฉัน</h2>
        <p className="text-sm text-muted-foreground">
          ผลประเมินจากผู้ว่าจ้างหลังปิดงาน{companyName ? ` · ${companyName}` : ""}
        </p>
      </header>

      {isAdmin && (
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <BuildingIcon className="size-3.5 shrink-0" />
            ดูคะแนนของบริษัท (แอดมินเลือกได้ทุกบริษัท)
          </p>
          <VenderCombobox
            venders={venderOptions ?? []}
            value={venderCode ?? ""}
            onChange={changeVender}
            disabled={venderOptions === null}
          />
        </div>
      )}

      {!ready ? (
        <p className="py-10 text-center text-sm text-muted-foreground">เลือกบริษัทเพื่อดูคะแนน</p>
      ) : error ? (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <p className="text-sm text-danger">{error}</p>
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={() => {
              setError(null);
              void load(1);
            }}
          >
            ลองอีกครั้ง
          </Button>
        </div>
      ) : score === null ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <Overview score={score} />
          {RATING_PARTS.map((meta) => (
            <PartCard
              key={meta.part}
              meta={meta}
              average={score.partAverages[meta.part]}
              topics={score.topicAverages[meta.part]}
            />
          ))}
          <Items
            score={score}
            items={items}
            filter={filter}
            onFilter={(f) => {
              setFilter(f);
              setItems([]);
            }}
            loadingMore={loadingMore}
            onLoadMore={() => void loadMore()}
          />
        </>
      )}
    </div>
  );
}

/** คะแนนรวม + แถบรายส่วน + สัดส่วนดาว + งานที่รอประเมิน */
function Overview({ score }: { score: CompanyScore }) {
  const maxCount = Math.max(1, ...score.distribution);
  return (
    <>
      <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
        <p className="text-sm">คะแนนรวม</p>
        <p className="flex items-baseline gap-1.5">
          <span className="font-heading text-4xl font-semibold tabular-nums">
            {score.average === null ? "—" : formatScore(score.average)}
          </span>
          <span className="text-base font-medium text-muted-foreground">/ {MAX_SCORE}</span>
        </p>
        <Stars filled={score.average === null ? 0 : filledStars(score.average)} className="size-4" />
        <p className="text-xs text-muted-foreground">
          จาก {score.jobs.toLocaleString("th-TH")} งานที่ประเมินครบทั้ง 2 ส่วน
        </p>
        <div className="space-y-3 pt-1">
          {RATING_PARTS.map((p) => (
            <Bar
              key={p.part}
              label={`ส่วนที่ ${p.no} · ${p.part === "operation" ? "Contact Center / Operation" : "ผู้จัดการสาขา (หน้างาน)"}`}
              value={score.partAverages[p.part]}
            />
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
        <h3 className="text-sm font-medium">สัดส่วนคะแนน</h3>
        <ul className="space-y-2">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = score.distribution[star - 1];
            return (
              <li key={star} className="flex items-center gap-3 text-sm text-muted-foreground">
                <span className="w-11 shrink-0">{star} ดาว</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-amber-500" style={{ width: `${(count / maxCount) * 100}%` }} />
                </div>
                <span className="w-7 shrink-0 text-right tabular-nums">{count.toLocaleString("th-TH")}</span>
              </li>
            );
          })}
        </ul>
        {score.waiting.count > 0 && (
          <p className="flex items-start gap-2.5 rounded-xl bg-sub-accent/10 px-3 py-3 text-sm leading-relaxed text-sub-accent">
            <ClockIcon className="mt-0.5 size-4 shrink-0" />
            <span>
              รอประเมิน {score.waiting.count.toLocaleString("th-TH")} งาน (ครบ 2 ส่วน)
              <span className="block">
                {score.waiting.codes.join(", ")}
                {score.waiting.count > score.waiting.codes.length ? " และอื่น ๆ" : ""} จะนับเป็นคะแนนเมื่อผู้ว่าจ้างประเมินครบ
                2 ส่วน และคะแนนจะเข้ามาที่หน้านี้
              </span>
            </span>
          </p>
        )}
      </section>
    </>
  );
}

function PartCard({ meta, average, topics }: { meta: RatingPartMeta; average: number | null; topics: number[] }) {
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm">
      <h3 className="text-sm font-medium">{meta.scoreTitle}</h3>
      <p className="flex items-center gap-3">
        <span className="flex items-baseline gap-1.5">
          <span className="font-heading text-4xl font-semibold tabular-nums">
            {average === null ? "—" : formatScore(average)}
          </span>
          <span className="text-base font-medium text-muted-foreground">/ {MAX_SCORE}</span>
        </span>
        <Stars filled={average === null ? 0 : filledStars(average)} className="size-5" />
      </p>
      {topics.length > 0 ? (
        <div className="space-y-3">
          {meta.topics.map((t, i) => (
            <Bar key={t.title} label={t.title} value={topics[i] ?? null} />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">ยังไม่มีงานที่ประเมินครบ 2 ส่วน</p>
      )}
    </section>
  );
}

function Bar({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 text-muted-foreground">{label}</span>
        <span className="shrink-0 font-medium tabular-nums">{value === null ? "—" : formatScore(value)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-amber-500" style={{ width: value === null ? "0%" : barPercent(value) }} />
      </div>
    </div>
  );
}

/** ผลประเมินรายงาน: ตัวกรอง + การ์ดต่องาน (ล่าสุดก่อน) */
function Items({
  score,
  items,
  filter,
  onFilter,
  loadingMore,
  onLoadMore,
}: {
  score: CompanyScore;
  items: ScoreItem[];
  filter: ScoreFilter;
  onFilter: (f: ScoreFilter) => void;
  loadingMore: boolean;
  onLoadMore: () => void;
}) {
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">ผลประเมินรายงาน</h3>
        <p className="text-xs text-muted-foreground">
          แสดง {items.length.toLocaleString("th-TH")} จาก {score.total.toLocaleString("th-TH")} รายการล่าสุด
        </p>
      </div>
      <div role="group" aria-label="กรองผลประเมิน" className="flex gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => onFilter(f.value)}
            className={`h-8 rounded-full border px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
              filter === f.value ? "border-foreground bg-foreground font-medium text-background" : "text-muted-foreground"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {score.total === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {filter === "all" ? "ยังไม่มีผลประเมินรายงาน" : "ไม่มีรายการที่ตรงกับตัวกรอง"}
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <ItemCard key={item.jobId} item={item} />
          ))}
        </ul>
      )}

      {items.length < score.total && (
        <Button variant="outline" className="h-11 w-full rounded-xl" disabled={loadingMore} onClick={onLoadMore}>
          {loadingMore ? "กำลังโหลด…" : "โหลดเพิ่ม"}
        </Button>
      )}
    </section>
  );
}

function ItemCard({ item }: { item: ScoreItem }) {
  // ชิปสรุป 3 ด้านหลัก: ค่าใช้จ่าย (Operation ข้อ 4), หน้างาน (เฉลี่ยส่วนสาขา), SLA (Operation ข้อ 2)
  const chips = [
    { label: "ค่าใช้จ่าย", value: item.operation[3] },
    { label: "หน้างาน", value: Math.round((item.branch.reduce((s, v) => s + v, 0) / item.branch.length) * 10) / 10 },
    { label: "SLA", value: item.operation[1] },
  ];
  const comments = [
    item.branchComment ? { by: "ผู้จัดการสาขา", text: item.branchComment } : null,
    item.operationComment ? { by: "Operation", text: item.operationComment } : null,
  ].filter((c): c is { by: string; text: string } => c !== null);

  return (
    <li className="space-y-2 rounded-2xl border p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs text-muted-foreground">
            {item.refCode ?? item.jobCode} · {dateFormat.format(new Date(item.at))}
          </p>
          <p className="font-heading leading-snug font-medium">{item.jobType ?? "งานซ่อม"}</p>
        </div>
        <div className="shrink-0 space-y-1 text-right">
          <p className="font-heading text-xl font-semibold tabular-nums">{formatScore(item.average)}</p>
          <Stars filled={filledStars(item.average)} className="size-3" />
        </div>
      </div>
      {item.branchName && <p className="text-xs text-muted-foreground">{item.branchName}</p>}
      <p className="text-xs text-muted-foreground">
        ประเมินโดย {item.branchByName ?? "—"} · ผู้จัดการสาขา
      </p>
      <div className="flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <span
            key={c.label}
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
              isLow(c.value) ? "bg-warning-soft text-warning" : "bg-muted text-foreground"
            }`}
          >
            {c.label} {Number.isInteger(c.value) ? c.value : c.value.toFixed(1)}/{MAX_SCORE}
          </span>
        ))}
      </div>
      {comments.map((c) => (
        <p key={c.by} className="rounded-xl bg-muted px-3 py-2.5 text-sm leading-relaxed wrap-break-word whitespace-pre-line">
          “{c.text}”
          {comments.length > 1 && <span className="block text-xs text-muted-foreground">— {c.by}</span>}
        </p>
      ))}
      <Button
        variant="outline"
        size="sm"
        className="rounded-lg"
        nativeButton={false}
        render={<Link href={`/jobs/${item.jobId}`} />}
      >
        ดูงาน
      </Button>
    </li>
  );
}
