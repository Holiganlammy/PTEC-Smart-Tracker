import { StarIcon } from "lucide-react";
import { filledStars, formatScore, MAX_SCORE } from "./rating-format";

/** ดาว 5 ดวงแบบแสดงผล (ไม่กดได้) — filled = จำนวนดาวเต็ม */
export function Stars({ filled, className = "size-4" }: { filled: number; className?: string }) {
  return (
    <span className="inline-flex gap-0.5" aria-hidden>
      {Array.from({ length: MAX_SCORE }, (_, i) => (
        <StarIcon
          key={i}
          className={`${className} ${i < filled ? "fill-amber-500 text-amber-500" : "text-muted-foreground/40"}`}
        />
      ))}
    </span>
  );
}

/** ค่าเฉลี่ยคู่ดาว เช่น ★★★★☆ 4.3 — ใช้บนการ์ดรายการงานและหน้าติดตามงาน */
export function ScoreBadge({
  average,
  suffix,
  className = "size-4",
}: {
  average: number;
  suffix?: string;
  className?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`คะแนน ${formatScore(average)} จาก ${MAX_SCORE}`}>
      <Stars filled={filledStars(average)} className={className} />
      <span className="text-sm font-semibold tabular-nums">{formatScore(average)}</span>
      {suffix && <span className="text-xs text-muted-foreground">{suffix}</span>}
    </span>
  );
}

/** แถวให้คะแนน (กดดาวเลือก 1-5) — ใช้ role=radiogroup ให้คีย์บอร์ด/โปรแกรมอ่านหน้าจอใช้ได้ */
export function StarInput({
  value,
  onChange,
  label,
  disabled,
}: {
  value: number;
  onChange: (next: number) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-2.5">
      {Array.from({ length: MAX_SCORE }, (_, i) => {
        const n = i + 1;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} ดาว`}
            disabled={disabled}
            onClick={() => onChange(n)}
            className="rounded-md p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-brand/50 disabled:opacity-60"
          >
            <StarIcon className={`size-8 ${n <= value ? "fill-amber-500 text-amber-500" : "text-foreground/70"}`} />
          </button>
        );
      })}
    </div>
  );
}
