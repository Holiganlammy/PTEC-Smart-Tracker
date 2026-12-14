"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SendIcon } from "lucide-react";
import { toast } from "sonner";
import { formatSla } from "@/components/jobs/job-detail";
import { PhotoPicker } from "@/components/jobs/photo-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, RoleId, type CreateJobOptions, type PriorityOption } from "@/lib/api";
import { useMemberGate } from "@/lib/use-member-gate";
import { GateScreen, useAdminGate } from "./admin-gate";
import { BranchCombobox, branchOptionLabel } from "./branch-combobox";
import { DispatchVenderField, useDispatchVenders } from "./dispatch-vender-field";
import { JobTypeCombobox } from "./job-type-combobox";

const MAX_PHOTOS = 5; // ตรงกับ backend

/** แอดมินสร้างแทนสาขา แล้วจ่ายให้ผู้รับเหมาทันที (ข้อมูลสาขา/ประเภทงาน/ความเร่งด่วนอ้างอิง OPS) */
export function JobCreate() {
  const gate = useAdminGate();
  // สร้างเสร็จ → เปลี่ยน key ล้างฟอร์มทั้งหมด (Next เก็บสถานะหน้าเดิมไว้เมื่อกลับมาอีกครั้ง)
  const [formKey, setFormKey] = useState(0);

  if (gate.name !== "ready") return <GateScreen gate={gate} />;
  return <CreateForm key={formKey} onCreated={() => setFormKey((k) => k + 1)} />;
}

/** ผู้ใช้สาขาแจ้งซ่อมของสาขาตัวเอง — ไม่เลือกผู้รับเหมา (แอดมินเลือกให้) */
export function BranchJobCreate() {
  const gate = useMemberGate();
  const [formKey, setFormKey] = useState(0);

  if (gate.name === "loading") {
    return <p className="p-8 text-center text-sm text-muted-foreground">กำลังโหลด…</p>;
  }
  if (gate.name === "error") {
    return <p className="p-8 text-center text-sm text-danger">{gate.message}</p>;
  }
  if (gate.me.roleId !== RoleId.BRANCH) {
    return <p className="p-8 text-center text-sm text-muted-foreground">หน้านี้สำหรับพนักงานสาขาแจ้งซ่อม</p>;
  }
  return <CreateForm key={formKey} forBranch onCreated={() => setFormKey((k) => k + 1)} />;
}

function CreateForm({ forBranch = false, onCreated }: { forBranch?: boolean; onCreated: () => void }) {
  const router = useRouter();
  const venders = useDispatchVenders(!forBranch);

  const [options, setOptions] = useState<CreateJobOptions | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const [branchId, setBranchId] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  const [reporterName, setReporterName] = useState("");
  const [reporterPhone, setReporterPhone] = useState("");
  const [loadingBranch, setLoadingBranch] = useState(false);
  const branchRequest = useRef(0); // เปลี่ยนสาขาเร็ว ๆ — ใช้ผลของครั้งล่าสุดเท่านั้น

  const [jobTypeId, setJobTypeId] = useState<number | null>(null);
  const [priorities, setPriorities] = useState<PriorityOption[] | null>(null);
  const [policyId, setPolicyId] = useState<number | null>(null);
  const priorityRequest = useRef(0);

  const [refPrefix, setRefPrefix] = useState("");
  const [details, setDetails] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [venderCode, setVenderCode] = useState("");

  const [tried, setTried] = useState(false); // กดสร้างแล้ว → ไฮไลต์ช่องที่ยังไม่กรอก
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = forBranch
      ? api.getBranchForm().then(({ branch, info, jobTypes }) => {
          if (cancelled) return;
          setBranchId(branch.branchId);
          setAddress(info.address ?? "");
          setReporterName(info.reporterName ?? "");
          setReporterPhone(info.reporterPhone ?? "");
          setOptions({ branches: [branch], jobTypes });
        })
      : api.getCreateOptions().then((o) => {
          if (!cancelled) setOptions(o);
        });
    load.catch((e: unknown) => {
      if (!cancelled) setOptionsError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    });
    return () => {
      cancelled = true;
    };
  }, [attempt, forBranch]);

  /** เลือกสาขา → เติมที่อยู่และผู้จัดการสาขาจาก OPS (แก้ต่อได้) */
  async function changeBranch(id: number | null) {
    if (id === branchId) return;
    const request = ++branchRequest.current;
    setBranchId(id);
    setAddress("");
    setReporterName("");
    setReporterPhone("");
    setLoadingBranch(id !== null);
    if (id === null) return;
    try {
      const info = await api.getBranchInfo(id);
      if (request !== branchRequest.current) return;
      setAddress(info.address ?? "");
      setReporterName(info.reporterName ?? "");
      setReporterPhone((info.reporterPhone ?? "").slice(0, 30));
    } catch (e) {
      if (request !== branchRequest.current) return;
      toast.error("ดึงข้อมูลสาขาไม่สำเร็จ กรอกเองได้", { description: e instanceof Error ? e.message : undefined });
    }
    setLoadingBranch(false);
  }

  /** ระดับความเร่งด่วนขึ้นกับประเภทงาน */
  async function loadPriorities(typeId: number | null) {
    const request = ++priorityRequest.current;
    setPriorities(null);
    setPolicyId(null);
    if (typeId === null) return;
    try {
      const list = await (forBranch ? api.getBranchPriorities(typeId) : api.getPriorities(typeId));
      if (request !== priorityRequest.current) return;
      setPriorities(list);
      if (list.length === 1) setPolicyId(list[0].policyId);
    } catch (e) {
      if (request !== priorityRequest.current) return;
      setJobTypeId(null); // ให้เลือกประเภทใหม่อีกครั้ง
      toast.error("โหลดความเร่งด่วนไม่สำเร็จ", { description: e instanceof Error ? e.message : undefined });
    }
  }

  function changeJobType(name: string) {
    const id = options?.jobTypes.find((t) => t.name === name)?.jobTypeId ?? null;
    if (id === jobTypeId) return;
    setJobTypeId(id);
    void loadPriorities(id);
  }

  const target = venders.venders?.find((v) => v.venderCode === venderCode) ?? null;
  const refError =
    refPrefix.length !== 3
      ? "กรุณาพิมพ์ตัวอักษรอังกฤษ 3 ตัว"
      : refPrefix === "STK"
        ? "ใช้ STK ไม่ได้ เพราะเป็นเลขงานหลัก"
        : null;
  const missing = {
    ref: refError !== null,
    branch: branchId === null,
    jobType: jobTypeId === null,
    priority: jobTypeId !== null && priorities !== null && priorities.length > 0 && policyId === null,
    details: details.trim() === "",
    vender: !forBranch && !target,
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    if (jobTypeId !== null && priorities === null) {
      toast.info("รอโหลดความเร่งด่วนสักครู่");
      return;
    }
    if (branchId === null || jobTypeId === null || Object.values(missing).some(Boolean)) {
      toast.error("กรอกข้อมูลที่มี * ให้ครบก่อน");
      return;
    }
    setBusy(true);
    try {
      const input = {
        refPrefix,
        jobTypeId,
        policyId: policyId ?? undefined,
        details: details.trim(),
        brand: brand.trim() || undefined,
        model: model.trim() || undefined,
        reporterName: reporterName.trim() || undefined,
        reporterPhone: reporterPhone.trim() || undefined,
        address: address.trim() || undefined,
        files,
      };
      const created = await (target
        ? api.createJob({ ...input, branchId, venderCode: target.venderCode })
        : api.createBranchJob(input));
      toast.success(target ? `สร้างงาน ${created.jobCode} แล้ว` : `ส่งแจ้งซ่อม ${created.jobCode} แล้ว`, {
        description: `Ref ${created.refCode} · ${target ? `จ่ายให้ ${target.venderName}` : "รอแอดมินเลือกผู้รับเหมา"}`,
      });
      onCreated();
      router.push(`/jobs/${created.id}`);
    } catch (err) {
      toast.error("สร้างงานไม่สำเร็จ", { description: err instanceof Error ? err.message : undefined });
      setBusy(false);
    }
  }

  if (optionsError) {
    return (
      <div className="space-y-3 p-8 text-center">
        <p className="text-sm text-danger">{optionsError}</p>
        <Button
          variant="outline"
          className="rounded-xl"
          onClick={() => {
            setOptionsError(null);
            setAttempt((n) => n + 1);
          }}
        >
          ลองอีกครั้ง
        </Button>
      </div>
    );
  }
  if (!options) {
    return (
      <div className="space-y-4 p-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-40 rounded-2xl" />
        ))}
      </div>
    );
  }

  const jobTypeName = options.jobTypes.find((t) => t.jobTypeId === jobTypeId)?.name ?? "";
  const branchHint = loadingBranch ? "กำลังดึงข้อมูลสาขา…" : undefined;
  const ownBranch = forBranch ? options.branches[0] : null;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4 p-4 text-sm">
      <Section title="สาขาและผู้แจ้ง">
        {ownBranch ? (
          <p className="rounded-xl bg-brand/10 px-3.5 py-3 font-medium text-brand">
            {branchOptionLabel(ownBranch)}
          </p>
        ) : (
          <Field id="new-branch" label="สาขา" required error={tried && missing.branch ? "กรุณาเลือกสาขา" : null}>
            <BranchCombobox
              id="new-branch"
              branches={options.branches}
              value={branchId}
              onChange={(id) => void changeBranch(id)}
              disabled={busy}
              invalid={tried && missing.branch}
            />
          </Field>
        )}
        <Field id="new-address" label="สถานที่ / ที่อยู่">
          <Textarea
            id="new-address"
            value={address}
            rows={3}
            maxLength={500}
            disabled={busy || loadingBranch}
            placeholder={branchHint ?? "เติมให้อัตโนมัติเมื่อเลือกสาขา แก้ไขได้"}
            className="rounded-xl"
            onChange={(e) => setAddress(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field id="new-reporter" label="ผู้แจ้ง">
            <Input
              id="new-reporter"
              value={reporterName}
              maxLength={200}
              disabled={busy || loadingBranch}
              placeholder={branchHint ?? "ชื่อผู้แจ้ง"}
              className="h-11 rounded-xl"
              onChange={(e) => setReporterName(e.target.value)}
            />
          </Field>
          <Field id="new-phone" label="เบอร์โทร">
            <Input
              id="new-phone"
              type="tel"
              inputMode="tel"
              value={reporterPhone}
              maxLength={30}
              disabled={busy || loadingBranch}
              placeholder={branchHint ?? "08x-xxx-xxxx"}
              className="h-11 rounded-xl"
              onChange={(e) => setReporterPhone(e.target.value)}
            />
          </Field>
        </div>
      </Section>

      <Section title="งานซ่อม">
        <Field id="new-ref" label="รหัสอ้างอิง (Ref)" required error={tried ? refError : null}>
          <Input
            id="new-ref"
            value={refPrefix}
            disabled={busy}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={tried && missing.ref}
            aria-describedby="new-ref-hint"
            placeholder="ABC"
            className="h-11 rounded-xl font-mono uppercase"
            // เก็บเฉพาะ A-Z 3 ตัว (ไม่ใช้ maxLength: วางข้อความที่มีช่องว่าง/ขีดแล้วตัวอักษรจะหาย)
            onChange={(e) => setRefPrefix(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3))}
          />
          <p id="new-ref-hint" className="text-xs text-muted-foreground">
            ตัวอักษรอังกฤษ 3 ตัว ระบบต่อเลขให้เอง เช่น ABC261200001
          </p>
        </Field>

        <Field id="new-type" label="ประเภทงาน" required error={tried && missing.jobType ? "กรุณาเลือกประเภทงาน" : null}>
          <JobTypeCombobox
            id="new-type"
            types={options.jobTypes}
            value={jobTypeName}
            onChange={changeJobType}
            disabled={busy}
            invalid={tried && missing.jobType}
          />
        </Field>

        {jobTypeId !== null && (priorities === null || priorities.length > 0) && (
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 text-sm leading-none font-medium">
              ความเร่งด่วน <span className="text-danger">*</span>
            </legend>
            {priorities === null ? (
              <Skeleton className="h-24 rounded-xl" />
            ) : (
              priorities.map((p) => (
                <label
                  key={p.policyId}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-brand/50 ${
                    policyId === p.policyId ? "border-brand bg-brand/10" : tried && missing.priority ? "border-danger/60" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="priority"
                    value={p.policyId}
                    checked={policyId === p.policyId}
                    disabled={busy}
                    onChange={() => setPolicyId(p.policyId)}
                    className="size-4 shrink-0 accent-brand"
                  />
                  <span className="min-w-0 flex-1 leading-snug">{p.name || "ระดับมาตรฐาน"}</span>
                  {p.slaHours !== null && (
                    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      SLA {formatSla(p.slaHours)}
                    </span>
                  )}
                </label>
              ))
            )}
            {tried && missing.priority && <p className="text-xs text-danger">กรุณาเลือกความเร่งด่วน</p>}
          </fieldset>
        )}

        <Field id="new-details" label="รายละเอียดปัญหา" required error={tried && missing.details ? "กรุณากรอกรายละเอียดปัญหา" : null}>
          <Textarea
            id="new-details"
            value={details}
            rows={4}
            maxLength={2000}
            disabled={busy}
            aria-invalid={tried && missing.details}
            placeholder="อาการที่พบ จุดที่เสีย ผลกระทบ"
            className="rounded-xl"
            onChange={(e) => setDetails(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field id="new-brand" label="ยี่ห้อ">
            <Input
              id="new-brand"
              value={brand}
              maxLength={100}
              disabled={busy}
              className="h-11 rounded-xl"
              onChange={(e) => setBrand(e.target.value)}
            />
          </Field>
          <Field id="new-model" label="รุ่น">
            <Input
              id="new-model"
              value={model}
              maxLength={100}
              disabled={busy}
              className="h-11 rounded-xl"
              onChange={(e) => setModel(e.target.value)}
            />
          </Field>
        </div>

        <div className="space-y-1.5">
          <p className="text-sm leading-none font-medium">รูปประกอบ (สูงสุด {MAX_PHOTOS} รูป)</p>
          <PhotoPicker files={files} onChange={setFiles} max={MAX_PHOTOS} disabled={busy} />
        </div>
      </Section>

      {!forBranch && (
        <Section title="จ่ายงานให้">
          <DispatchVenderField
            list={venders}
            value={venderCode}
            onChange={setVenderCode}
            disabled={busy}
            invalid={tried && missing.vender}
          />
          {tried && missing.vender && <p className="text-xs text-danger">กรุณาเลือกผู้รับเหมา</p>}
        </Section>
      )}

      <Button
        type="submit"
        disabled={busy}
        className="h-12 w-full gap-1.5 rounded-xl bg-success text-sm text-white hover:bg-success/90"
      >
        <SendIcon className="size-4" />
        {forBranch ? (busy ? "กำลังส่ง…" : "ส่งแจ้งซ่อม") : busy ? "กำลังสร้างงาน…" : "สร้างและจ่ายงาน"}
      </Button>
      <p className="px-2 text-center text-xs text-muted-foreground">
        {forBranch
          ? "แอดมินจะเลือกผู้รับเหมาให้ ติดตามสถานะได้ที่เมนู “งานของสาขา”"
          : "งานจะเข้าสถานะ “แจ้งงาน” ของบริษัทที่เลือกทันที บันทึกใน Smart Tracker เท่านั้น ไม่ส่งกลับ OPS"}
      </p>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Field({
  id,
  label,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-danger">*</span>}
      </Label>
      {children}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
