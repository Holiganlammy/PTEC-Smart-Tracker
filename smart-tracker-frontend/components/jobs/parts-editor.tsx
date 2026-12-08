"use client";

import { useEffect, useRef, useState } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, type PartSuggestion } from "@/lib/api";
import { PartNameInput } from "./part-name-input";
import {
  cleanDecimal,
  formatBaht,
  isBlankPart,
  lineTotal,
  MAX_PARTS,
  MAX_PRICE,
  MAX_QTY,
  partProblem,
  sumTotal,
  type PartDraft,
} from "./parts-format";

/** การ์ด "อะไหล่ที่ใช้" ในหน้าส่งงานซ่อม: ชื่อ จำนวน ราคาต่อหน่วย และราคารวมที่คิดให้ */
export function PartsEditor({
  jobId,
  value,
  onChange,
  disabled,
}: {
  jobId: string;
  value: PartDraft[];
  onChange: (next: PartDraft[]) => void;
  disabled?: boolean;
}) {
  const nextKey = useRef(0);
  // แถวที่เพิ่งกดเพิ่ม → โฟกัสช่องชื่อให้เลย
  const [addedKey, setAddedKey] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<PartSuggestion[]>([]);

  useEffect(() => {
    let cancelled = false;
    api
      .getPartSuggestions(jobId)
      .then((list) => !cancelled && setSuggestions(list))
      .catch(() => {}); // โหลดรายการแนะนำไม่ได้ก็ยังพิมพ์เองได้
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  // รวมเฉพาะแถวที่กรอกจำนวนและราคาแล้ว
  const total = sumTotal(
    value.filter((p) => p.qty !== "" && p.price !== "").map((p) => ({ quantity: Number(p.qty) || 0, unitPrice: Number(p.price) || 0 })),
  );

  function add() {
    const key = `new-${++nextKey.current}`;
    setAddedKey(key);
    onChange([...value, { key, name: "", qty: "1", price: "" }]);
  }

  const update = (key: string, patch: Partial<PartDraft>) =>
    onChange(value.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  /** ช่องตัวเลข: รับเฉพาะค่าที่ใช้ได้ */
  function updateNumber(key: string, field: "qty" | "price", raw: string) {
    const next = cleanDecimal(raw, field === "qty" ? MAX_QTY : MAX_PRICE);
    if (next !== null) update(key, { [field]: next });
  }

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
      <h3 className="text-sm font-medium">
        อะไหล่ที่ใช้ <span className="font-normal text-muted-foreground">(ถ้ามี)</span>
      </h3>

      {value.map((p, i) => {
        const problem = isBlankPart(p) ? null : partProblem(p);
        const hasTotal = p.qty !== "" && p.price !== "";
        return (
          <div key={p.key} className="space-y-2 rounded-xl border p-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`part-name-${p.key}`} className="text-xs">
                  ชื่ออะไหล่ (รายการที่ {i + 1})
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="-my-1.5 -mr-1.5 text-muted-foreground hover:text-danger"
                  aria-label={`ลบรายการที่ ${i + 1}`}
                  disabled={disabled}
                  onClick={() => onChange(value.filter((x) => x.key !== p.key))}
                >
                  <Trash2Icon />
                </Button>
              </div>
              <PartNameInput
                id={`part-name-${p.key}`}
                value={p.name}
                suggestions={suggestions}
                autoFocus={p.key === addedKey}
                disabled={disabled}
                onType={(name) => update(p.key, { name })}
                // เลือกจากรายการ → เติมราคาครั้งล่าสุดให้ (แก้ต่อได้)
                onPick={(s) => update(p.key, { name: s.name, price: String(s.lastUnitPrice) })}
              />
            </div>

            <div className="grid grid-cols-[minmax(0,4.5rem)_minmax(0,1fr)_minmax(0,1fr)] gap-2">
              <div className="space-y-1">
                <Label htmlFor={`part-qty-${p.key}`} className="text-xs">
                  จำนวน
                </Label>
                <Input
                  id={`part-qty-${p.key}`}
                  className="h-10 text-right tabular-nums"
                  inputMode="decimal"
                  autoComplete="off"
                  value={p.qty}
                  disabled={disabled}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => updateNumber(p.key, "qty", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`part-price-${p.key}`} className="text-xs">
                  ราคา/หน่วย
                </Label>
                <Input
                  id={`part-price-${p.key}`}
                  className="h-10 text-right tabular-nums"
                  inputMode="decimal"
                  autoComplete="off"
                  value={p.price}
                  disabled={disabled}
                  placeholder="0.00"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => updateNumber(p.key, "price", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`part-total-${p.key}`} className="text-xs">
                  รวม (บาท)
                </Label>
                <output
                  id={`part-total-${p.key}`}
                  htmlFor={`part-qty-${p.key} part-price-${p.key}`}
                  className="flex h-10 items-center justify-end rounded-lg bg-muted px-2.5 text-sm font-medium tabular-nums"
                >
                  {hasTotal ? formatBaht(lineTotal(Number(p.qty) || 0, Number(p.price) || 0)) : "—"}
                </output>
              </div>
            </div>

            {problem && <p className="text-xs text-warning">{problem}</p>}
          </div>
        );
      })}

      <Button
        type="button"
        variant="outline"
        className="h-11 w-full gap-1.5 rounded-xl border-dashed"
        disabled={disabled || value.length >= MAX_PARTS}
        onClick={add}
      >
        <PlusIcon className="size-4" />
        เพิ่มรายการ
      </Button>

      {value.length > 0 && (
        <p className="flex items-baseline justify-between gap-3 border-t pt-3 text-sm">
          <span>รวมค่าอะไหล่ทั้งหมด</span>
          <span className="font-heading text-lg font-semibold tabular-nums">{formatBaht(total)} บาท</span>
        </p>
      )}
    </section>
  );
}
