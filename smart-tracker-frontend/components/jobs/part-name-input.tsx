"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { ChevronDownIcon } from "lucide-react";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import type { PartSuggestion } from "@/lib/api";
import { formatBaht } from "./parts-format";

/**
 * ช่องชื่ออะไหล่: พิมพ์ชื่อใหม่ได้อิสระ หรือเลื่อนเลือกจากที่เคยใช้
 * ใช้ Base UI Autocomplete (หน้าตาแบบ shadcn) — Combobox ของ shadcn บังคับให้เลือกจากรายการเท่านั้น
 */
export function PartNameInput({
  id,
  value,
  suggestions,
  onType,
  onPick,
  disabled,
  autoFocus,
}: {
  id: string;
  value: string;
  suggestions: PartSuggestion[];
  /** พิมพ์เอง */
  onType: (name: string) => void;
  /** กดเลือกจากรายการ */
  onPick: (picked: PartSuggestion) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <Autocomplete.Root
      items={suggestions}
      itemToStringValue={(s: PartSuggestion) => s.name}
      value={value}
      openOnInputClick
      disabled={disabled}
      onValueChange={(next, details) => {
        const picked = details.reason === "item-press" ? suggestions.find((s) => s.name === next) : undefined;
        if (picked) onPick(picked);
        else onType(next);
      }}
    >
      <Autocomplete.InputGroup render={<InputGroup className="h-10" />}>
        <Autocomplete.Input
          render={<InputGroupInput className="h-full" />}
          id={id}
          maxLength={200}
          autoFocus={autoFocus}
          placeholder="เช่น ตลับหมึกเลเซอร์ HP 85A"
        />
        {suggestions.length > 0 && (
          <InputGroupAddon align="inline-end">
            <Autocomplete.Trigger
              render={<InputGroupButton size="icon-sm" />}
              aria-label="ดูอะไหล่ที่เคยใช้"
              disabled={disabled}
            >
              <ChevronDownIcon />
            </Autocomplete.Trigger>
          </InputGroupAddon>
        )}
      </Autocomplete.InputGroup>

      <Autocomplete.Portal>
        <Autocomplete.Positioner className="isolate z-50" sideOffset={6} align="start">
          {/* ไม่มีรายการที่ตรง = ซ่อน ไม่ให้บังตอนพิมพ์ชื่อใหม่ */}
          <Autocomplete.Popup className="w-(--anchor-width) max-w-(--available-width) overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 data-empty:hidden">
            <p className="border-b px-3 py-2 text-xs text-muted-foreground">อะไหล่ที่เคยใช้</p>
            <Autocomplete.List className="max-h-[min(15rem,calc(var(--available-height)-2.5rem))] scroll-py-1 overflow-y-auto overscroll-contain p-1">
              {(s: PartSuggestion) => (
                <Autocomplete.Item
                  key={s.name}
                  value={s}
                  className="flex min-h-12 cursor-default items-center gap-3 rounded-md px-2 py-1.5 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words">{s.name}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      ล่าสุด {formatBaht(s.lastUnitPrice)} บาท/หน่วย
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    ใช้ {s.times} ครั้ง
                  </span>
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
