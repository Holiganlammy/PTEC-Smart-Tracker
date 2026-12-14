"use client";

import { useEffect, useState } from "react";
import { AlertTriangleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api, type DispatchVender } from "@/lib/api";
import { VenderCombobox } from "./vender-combobox";

/** รายชื่อผู้รับเหมาที่จ่ายงานให้ได้ (ไม่รวม SCT) */
export function useDispatchVenders(enabled = true) {
  const [venders, setVenders] = useState<DispatchVender[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    api
      .getDispatchVenders()
      .then((list) => !cancelled && setVenders(list))
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "โหลดรายชื่อบริษัทไม่สำเร็จ");
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, attempt]);

  const retry = () => {
    setError(null);
    setAttempt((n) => n + 1);
  };
  return { venders, error, retry };
}

/** ช่องเลือกผู้รับเหมาที่จะจ่ายงานให้ พร้อมเตือนเมื่อบริษัทนั้นยังไม่มีผู้ใช้ในระบบ */
export function DispatchVenderField({
  list,
  value,
  onChange,
  disabled,
  invalid,
  id = "dispatch-vender",
}: {
  list: ReturnType<typeof useDispatchVenders>;
  value: string;
  onChange: (venderCode: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
}) {
  const { venders, error, retry } = list;
  const selected = venders?.find((v) => v.venderCode === value) ?? null;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        ผู้รับเหมา <span className="text-danger">*</span>
      </Label>
      {error ? (
        <div className="space-y-2">
          <p className="text-xs text-danger">{error}</p>
          <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={retry}>
            ลองอีกครั้ง
          </Button>
        </div>
      ) : venders === null ? (
        <p className="text-xs text-muted-foreground">กำลังโหลดรายชื่อบริษัท…</p>
      ) : (
        <VenderCombobox
          id={id}
          venders={venders}
          value={value}
          onChange={onChange}
          disabled={disabled}
          invalid={invalid}
        />
      )}
      {selected?.members === 0 && (
        <p className="flex gap-1.5 rounded-xl bg-warning/10 px-3 py-2 text-xs text-warning">
          <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
          บริษัทนี้ยังไม่มีผู้ใช้ที่อนุมัติแล้ว จะยังไม่มีใครเห็นงานและไม่ได้รับแจ้งเตือน LINE
        </p>
      )}
    </div>
  );
}
