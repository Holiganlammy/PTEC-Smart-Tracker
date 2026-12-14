"use client";

import { useMemo, useState } from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import type { BranchOption as Branch } from "@/lib/api";

/** "สาขา 2 · เพียว-ระยอง (ระยอง)" — รายการที่ไม่มีชื่อปั๊ม/จังหวัดแสดงรหัสนำหน้าแทน */
export function branchOptionLabel(b: Branch): string {
  if (b.station || b.province) {
    return [b.name, b.station].filter(Boolean).join(" · ") + (b.province ? ` (${b.province})` : "");
  }
  return b.code && !b.name.startsWith(b.code) ? `${b.code} · ${b.name}` : b.name;
}

const searchText = (b: Branch) => `${b.code} ${branchOptionLabel(b)} ${b.district ?? ""}`.toLowerCase();

/** เลือกสาขา — พิมพ์ค้นหาจากชื่อ ชื่อปั๊ม รหัส อำเภอ หรือจังหวัดได้ */
export function BranchCombobox({
  branches,
  value,
  onChange,
  disabled,
  invalid,
  id,
}: {
  branches: Branch[];
  value: number | null;
  onChange: (branchId: number | null) => void;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
}) {
  const selected = useMemo(() => branches.find((b) => b.branchId === value) ?? null, [branches, value]);
  const [query, setQuery] = useState(() => (selected ? branchOptionLabel(selected) : ""));
  // ค่าที่ถูกเลือกไว้ให้ตั้งแต่แรก (หรือเปลี่ยนจากภายนอก) ต้องแสดงในช่องด้วย — เหมือน VenderCombobox
  const [shownId, setShownId] = useState(selected?.branchId);
  if (selected?.branchId !== shownId) {
    setShownId(selected?.branchId);
    if (selected) setQuery(branchOptionLabel(selected));
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    // ช่องค้นหาตรงกับสาขาที่เลือกอยู่ (เพิ่งเลือกเสร็จ) → แสดงทั้งหมด ไม่กรอง
    if (!q || (selected && q === branchOptionLabel(selected).toLowerCase())) return branches;
    return branches.filter((b) => searchText(b).includes(q));
  }, [branches, query, selected]);

  return (
    <Combobox<Branch>
      items={branches}
      filteredItems={filtered}
      value={selected}
      onValueChange={(b) => onChange(b?.branchId ?? null)}
      inputValue={query}
      onInputValueChange={setQuery}
      itemToStringLabel={branchOptionLabel}
      isItemEqualToValue={(a, b) => a.branchId === b.branchId}
      disabled={disabled}
    >
      <ComboboxInput
        id={id}
        placeholder="เลือกสาขา (พิมพ์ค้นหาได้)"
        aria-invalid={invalid}
        showClear={value !== null}
        className="h-11 rounded-xl"
      />
      <ComboboxContent>
        <ComboboxEmpty>ไม่พบสาขาที่ค้นหา</ComboboxEmpty>
        <ComboboxList>
          {(b: Branch) => (
            <ComboboxItem key={b.branchId} value={b}>
              <span className="min-w-0 flex-1 whitespace-normal">{branchOptionLabel(b)}</span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
