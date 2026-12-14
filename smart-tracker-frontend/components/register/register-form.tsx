"use client";

import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { MessageCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BranchCombobox } from "@/components/admin/branch-combobox";
import { ApiError, api, type BranchOption, type RegisteredMe, type Vender } from "@/lib/api";
import { DebugTracePanel } from "@/components/debug-trace-panel";
import {
  MAX_LOADS_PER_WINDOW,
  registerPageLoad,
  resetLoadGuard,
  trace,
} from "@/lib/debug-trace";
import { loginWithLine, restoreSession } from "@/lib/auth";
import { getLineSession, type LineSession } from "@/lib/liff";
import { RegisteredView } from "./registered-view";
import { BenefitsCard } from "./benefits-card";
import { VenderCombobox } from "./vender-combobox";

type Stage =
  | { name: "loading" }
  | { name: "error"; message: string }
  | { name: "form" }
  | { name: "registered"; me: RegisteredMe };

const PHONE_PATTERN = /^0\d{8,9}$/; // ตรงกับ backend (AddUserDto)

const venderValue = z.object({ venderCode: z.string(), venderName: z.string() }).nullable();

const baseSchema = z.object({
  fullName: z.string().trim().min(1, "กรุณากรอกชื่อ-นามสกุล"),
  phone: z.string().regex(PHONE_PATTERN, "เบอร์โทรต้องเป็นตัวเลข 9-10 หลัก ขึ้นต้นด้วย 0"),
  email: z.union([z.literal(""), z.email("รูปแบบอีเมลไม่ถูกต้อง")]),
  userType: z.enum(["contractor", "branch"]),
  vender: venderValue,
  branchId: z.number().nullable(),
});

// ช่องที่บังคับขึ้นกับประเภทผู้สมัคร
const SCHEMAS = {
  contractor: baseSchema.extend({
    vender: venderValue.refine((v) => v !== null, "กรุณาเลือกบริษัทผู้รับเหมา"),
  }),
  branch: baseSchema.extend({
    branchId: z.number().nullable().refine((v) => v !== null, "กรุณาเลือกสาขา"),
  }),
};

type RegisterType = z.input<typeof baseSchema>;

export default function RegisterForm() {
  const [stage, setStage] = useState<Stage>({ name: "loading" });
  const [session, setSession] = useState<LineSession | null>(null);
  const [venders, setVenders] = useState<Vender[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [userType, setUserType] = useState<RegisterType["userType"]>("contractor");
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<RegisterType, unknown, RegisterType>({
    resolver: zodResolver(SCHEMAS[userType]),
    defaultValues: { fullName: "", phone: "", email: "", userType: "contractor", vender: null, branchId: null },
  });

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        // ตัดวงจรวน: โหลดหน้านี้ซ้ำเกินกำหนดใน 1 นาที = มี redirect วนอยู่ ให้หยุดก่อนเรียก LIFF
        const loads = registerPageLoad();
        trace(`หน้านี้โหลดครั้งที่ ${loads} ใน 1 นาที UA=${navigator.userAgent}`);
        if (loads > MAX_LOADS_PER_WINDOW) {
          throw new Error(
            "หน้านี้ถูกโหลดซ้ำหลายครั้งผิดปกติ (น่าจะวนล็อกอิน) จึงหยุดไว้ก่อน — ดูบันทึกด้านล่าง",
          );
        }

        const line = await getLineSession();
        if (!line) return; // กำลังพาไปล็อกอิน LINE
        if (cancelled) return;
        setSession(line);
        // หน้านี้ต้องใช้ชื่อ LINE และ ID Token (ตอนสมัคร) จึงผ่าน LIFF เสมอ แต่ถ้ายังมี session เดิมก็ไม่ต้องล็อกอินระบบซ้ำ
        if (!(await restoreSession())) await loginWithLine(line.idToken);

        const me = await api.getMe();
        if (cancelled) return;

        if (me.registered) {
          setStage({ name: "registered", me });
          return;
        }

        const [venderList, branchList] = await Promise.all([
          api.getVenders(),
          api.getBranches().catch(() => []), // โหลดสาขาไม่ได้ ผู้รับเหมายังสมัครได้
        ]);
        setVenders(venderList);
        setBranches(branchList);
        if (!cancelled) setStage({ name: "form" });
      } catch (e) {
        if (!cancelled) {
          setStage({
            name: "error",
            message: e instanceof Error ? e.message : "เกิดข้อผิดพลาด",
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  /** โหลดข้อมูลที่ลงทะเบียนไว้ แล้วแสดงหน้า "คุณลงทะเบียนแล้ว" */
  const showRegistered = async () => {
    const me = await api.getMe();
    if (me.registered) setStage({ name: "registered", me });
  };

  function changeUserType(next: RegisterType["userType"]) {
    setUserType(next);
    form.setValue("userType", next);
    form.clearErrors(["vender", "branchId"]);
  }

  const onSubmit = async (values: RegisterType) => {
    const branch = branches.find((b) => b.branchId === values.branchId);
    const target =
      values.userType === "branch"
        ? branch && { userType: "branch" as const, branchCode: branch.code }
        : values.vender && { userType: "contractor" as const, venderCode: values.vender.venderCode };
    if (!session || !target) return;

    setSubmitting(true);
    try {
      // ID Token ของ LINE อายุสั้น — ขอตัวล่าสุดก่อนส่ง (ถ้าหมดอายุจะพาไปล็อกอิน LINE ใหม่)
      const line = await getLineSession();
      if (!line) return;
      await api.register({
        idToken: line.idToken,
        fullName: values.fullName,
        phoneNumber: values.phone,
        email: values.email.trim() || undefined,
        ...target,
      });
      toast.success("ลงทะเบียนสำเร็จ", { description: "รอผู้ดูแลตรวจสอบและอนุมัติ" });
      await showRegistered();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // สมัครไปแล้ว — แสดงสถานะแทน
        toast.info("บัญชี LINE นี้ลงทะเบียนไว้แล้ว");
        await showRegistered().catch(() => {});
      } else {
        const message = err instanceof Error ? err.message : "ลงทะเบียนไม่สำเร็จ";
        toast.error("ลงทะเบียนไม่สำเร็จ", { description: message });
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (stage.name === "loading") {
    return <p className="p-8 text-center text-sm text-muted-foreground">กำลังโหลด…</p>;
  }

  if (stage.name === "error") {
    return (
      <div className="space-y-3 p-8 text-center">
        <p className="text-sm text-danger">{stage.message}</p>
        <Button
          variant="outline"
          onClick={() => {
            resetLoadGuard();
            location.reload();
          }}
        >
          ลองอีกครั้ง
        </Button>
        <DebugTracePanel />
      </div>
    );
  }

  // บัญชี LINE นี้ลงทะเบียนแล้ว → แสดงหน้าสถานะเลย ไม่แสดงฟอร์ม (สมัครซ้ำไม่ได้)
  if (stage.name === "registered") {
    return <RegisteredView me={stage.me} />;
  }

  return (
    <div className="space-y-4 p-4">
      <div className="px-1 pt-2">
        <h2 className="font-heading text-xl font-medium">ลงทะเบียนใช้งาน</h2>
        <p className="text-sm text-muted-foreground">
          กรอกข้อมูลให้ครบก่อนเริ่มใช้งานระบบแจ้งซ่อม
        </p>
      </div>

      {stage.name === "form" && (
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          noValidate
          className="space-y-4 rounded-3xl border bg-card p-4 shadow-sm"
        >
          <div className="flex items-center gap-3 rounded-xl bg-success-soft px-3 py-2.5 text-success">
            <MessageCircleIcon className="size-5 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] leading-tight">เชื่อมต่อ LINE แล้ว</p>
              <p className="truncate font-medium">{session?.displayName}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm leading-none font-medium">คุณเป็น</p>
            <Tabs value={userType} onValueChange={(v) => changeUserType(v as RegisterType["userType"])}>
              <TabsList className="grid h-auto group-data-horizontal/tabs:h-auto w-full grid-cols-2 rounded-2xl p-1">
                <TabsTrigger value="contractor" className="h-auto rounded-xl py-2.5 text-sm">
                  ผู้รับเหมา
                </TabsTrigger>
                <TabsTrigger value="branch" className="h-auto rounded-xl py-2.5 text-sm">
                  พนักงานสาขา
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Controller
            name="fullName"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={field.name}>ชื่อจริง / นามสกุล</FieldLabel>
                <Input
                  {...field}
                  id={field.name}
                  placeholder="มนตรี การช่าง"
                  autoComplete="name"
                  aria-invalid={fieldState.invalid}
                  className="h-11 rounded-xl"
                />
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />

          <Controller
            name="phone"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={field.name}>เบอร์โทร</FieldLabel>
                <Input
                  {...field}
                  id={field.name}
                  type="tel"
                  inputMode="numeric"
                  onChange={(e) => field.onChange(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="08X-XXX-XXXX"
                  autoComplete="tel"
                  aria-invalid={fieldState.invalid}
                  className="h-11 rounded-xl"
                />
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />

          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={field.name}>อีเมล</FieldLabel>
                <Input
                  {...field}
                  id={field.name}
                  type="email"
                  placeholder="name@company.com"
                  autoComplete="email"
                  aria-invalid={fieldState.invalid}
                  className="h-11 rounded-xl"
                />
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />

          {userType === "contractor" ? (
            <Controller
              key="vender"
              name="vender"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel>เลือกบริษัทผู้รับเหมา</FieldLabel>
                  <VenderCombobox
                    venders={venders}
                    value={field.value}
                    onChange={field.onChange}
                    invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
          ) : (
            <Controller
              key="branch"
              name="branchId"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="register-branch">เลือกสาขาของคุณ</FieldLabel>
                  <BranchCombobox
                    id="register-branch"
                    branches={branches}
                    value={field.value}
                    onChange={field.onChange}
                    invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
          )}


          <Button type="submit" size="lg" className="h-12 w-full rounded-xl" disabled={submitting}>
            {submitting ? "กำลังบันทึก…" : "ลงทะเบียน"}
          </Button>
        </form>
      )}

      <BenefitsCard branch={userType === "branch"} />
    </div>
  );
}
