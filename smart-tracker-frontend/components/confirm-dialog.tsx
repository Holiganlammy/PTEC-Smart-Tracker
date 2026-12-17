"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * กล่องยืนยันก่อนทำรายการที่ย้อนกลับไม่ได้ (shadcn AlertDialog) — ใช้แทนการให้แตะปุ่มซ้ำสองครั้ง
 * ปุ่มยืนยันไม่ปิดกล่องเอง: ผู้เรียกปิดเมื่อทำเสร็จ/ล้มเหลว (ระหว่าง busy ปิดด้วยการกดฉากหลัง/Esc ไม่ได้ กันกดซ้ำ)
 * children = รายละเอียดเสริมใต้ข้อความ เช่น สรุปสิ่งที่กำลังจะบันทึก
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  busyLabel = "กำลังดำเนินการ…",
  cancelLabel = "ยกเลิก",
  busy = false,
  destructive = false,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  busyLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  /** true = ปุ่มยืนยันสีแดง (ล้างข้อมูล/ลบ) */
  destructive?: boolean;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            className={destructive ? undefined : "bg-brand text-white hover:bg-brand/90"}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? busyLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
