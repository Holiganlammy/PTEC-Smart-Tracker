import { http } from "./http";

export { ApiError } from "./http";

export type Vender = { venderCode: string; venderName: string };

export type UserStatus = "pending" | "approved" | "rejected" | "suspended";

/** id ของ role (ตรงกับตาราง roles ใน backend) */
export const RoleId = { CONTRACTOR: 1, HEAD: 2, SUB_CONTRACTOR: 3, ADMIN: 4, BRANCH: 5 } as const;
export type RoleId = (typeof RoleId)[keyof typeof RoleId];

export type UserRole = "contractor" | "head" | "sub_contractor" | "admin" | "branch"; // รหัสที่ /users ส่งมา (ใช้แสดงผลเท่านั้น)

/** ผู้ใช้ตามที่แอดมินเห็นในหน้าอนุมัติ */
export type AdminUser = {
  id: string;
  firstName: string;
  lastName: string | null;
  phoneNumber: string;
  email: string | null;
  lineDisplayName: string | null;
  linePictureUrl: string | null;
  venderCode: string | null;
  venderName: string | null;
  /** มีค่าเฉพาะผู้ใช้ role สาขา */
  branchCode: string | null;
  branchName: string | null;
  roleId: RoleId;
  role: UserRole;
  roleName: string;
  status: UserStatus;
  active: boolean;
  rejectReason: string | null;
  approvedAt: string | null;
  createdAt: string;
};

export type UserCounts = Partial<Record<UserStatus, number>>;

/** สิทธิ์ที่เลือกได้ (จากตาราง roles) */
export type AdminRole = { id: RoleId; code: UserRole; nameTh: string };

/** ช่องที่แอดมินแก้ได้ (ส่งเฉพาะช่องที่เปลี่ยน; lastName/email ส่งค่าว่างเพื่อล้าง) */
export type UpdateUserInput = {
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  email?: string;
  venderCode?: string;
  branchCode?: string;
  roleId?: RoleId;
};

export type RegisteredMe = {
  registered: true;
  id: string;
  status: UserStatus;
  active: boolean;
  roleId: RoleId;
  roleName: string;
  rejectReason: string | null;
  firstName: string;
  lastName: string | null;
  phoneNumber: string;
  email: string | null;
  venderCode: string | null;
  venderName: string | null;
  branchCode: string | null;
  branchName: string | null;
  createdAt: string;
  approvedAt: string | null;
  line: { displayName: string | null; pictureUrl: string | null };
};

export type MeResponse = { registered: false } | RegisteredMe;

export type RegisterInput = {
  idToken: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  /** ไม่ส่ง = ผู้รับเหมา */
  userType?: "contractor" | "branch";
  venderCode?: string;
  branchCode?: string;
};

export type JobGroup = "all" | "open" | "closed" | "rejected";

export type Job = {
  id: string;
  /** เลขงานของเรา */
  jobCode: string;
  /** เลขงานของ OPS (ถ้ามาจาก OPS) */
  opsJobCode: string | null;
  /** เลข Ref ของงานที่สร้างจากเว็บ (null = งานจาก OPS) อยากแสดง Ref ใช้ refOf() */
  refCode: string | null;
  venderCode: string;
  requestedAt: string;
  branchCode: string | null;
  branchName: string | null;
  jobType: string | null;
  statusId: number;
  statusCode: string;
  statusName: string;
  closed: boolean;
  details: string | null;
  brand: string | null;
  model: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  reporterName: string | null;
  reporterPhone: string | null;
  address: string | null;
  parentJobId: string | null;
  parentVenderName?: string | null;
  subJobCount?: number;
  reworking?: boolean;
  /** เฉพาะรายการงานของผู้ใช้สาขา: ชื่อผู้รับเหมา (null = ยังไม่ได้เลือก) */
  venderName?: string | null;
  /** ดาวและสิทธิ์ประเมินบนการ์ดในรายการ — เฉพาะงานหลักที่ปิดงานแล้ว */
  ratingBrief?: JobRatingBrief | null;
};

/** 2 ส่วนของการประเมิน: Contact Center · Operation (แอดมิน) และผู้จัดการสาขา */
export type RatingPart = "operation" | "branch";

export type JobRatingBrief = {
  /** เฉลี่ยทุกหัวข้อที่ประเมินแล้ว (null = ยังไม่มีใครประเมิน) */
  average: number | null;
  /** ส่วนที่ประเมินแล้ว */
  parts: RatingPart[];
  /** ผู้ใช้คนนี้ประเมินงานนี้ได้ (ปุ่ม "ประเมินงาน") */
  canRate: boolean;
};

export type JobRatingPart = {
  part: RatingPart;
  /** คะแนน 1-5 ตามลำดับหัวข้อ */
  scores: number[];
  average: number;
  comment: string | null;
  byName: string | null;
  at: string;
};

export type JobRating = {
  parts: JobRatingPart[];
  average: number | null;
  /** ประเมินครบ 2 ส่วนแล้ว */
  complete: boolean;
  /** ส่วนที่ผู้ใช้คนนี้ประเมินได้ตอนนี้ (null = ประเมินไม่ได้/ประเมินแล้ว) */
  canRate: RatingPart | null;
};

export type RateJobInput = { part: RatingPart; scores: number[]; comment?: string };

export type ScoreItem = {
  jobId: string;
  jobCode: string;
  refCode: string | null;
  jobType: string | null;
  branchName: string | null;
  average: number;
  operation: number[];
  branch: number[];
  branchByName: string | null;
  operationComment: string | null;
  branchComment: string | null;
  at: string;
};

export type ScoreFilter = "all" | "high" | "low";

/** คะแนนของบริษัท (หน้า "คะแนนของฉัน") — นับเฉพาะงานที่ประเมินครบ 2 ส่วน */
export type CompanyScore = {
  venderCode: string;
  venderName: string | null;
  jobs: number;
  average: number | null;
  partAverages: Record<RatingPart, number | null>;
  topicAverages: Record<RatingPart, number[]>;
  /** จำนวนงานตามดาว index 0 = 1 ดาว … 4 = 5 ดาว */
  distribution: number[];
  waiting: { count: number; codes: string[] };
  items: ScoreItem[];
  total: number;
  page: number;
  pageSize: number;
};

/** เลข Ref ของงาน: มาจาก OPS = เลขงาน OPS, สร้างจากเว็บ = ตัวย่อ + เลขรัน */
export const refOf = (job: { opsJobCode: string | null; refCode: string | null }) =>
  job.opsJobCode ?? job.refCode;

/** จำนวนงานแต่ละกลุ่ม (ตามตัวกรองที่เลือกอยู่) */
export type JobCounts = { all: number; open: number; closed: number; rejected: number };

export type JobList = {
  items: Job[];
  total: number;
  page: number;
  pageSize: number;
  counts?: JobCounts;
};

/** ตัวกรองหน้ารายการงาน */
export type JobFilters = {
  status: number[];
  branch: string;
  days: number | null;
};

export type JobFilterOptions = {
  statuses: { id: number; code: string; name: string; closed: boolean }[];
  branches: { code: string; name: string }[];
};

/** เหตุการณ์เปลี่ยนสถานะของงาน (ใช้แสดง timeline) */
export type JobTimelineEvent = {
  id: string;
  action: string;
  statusId: number;
  at: string;
  actorName: string | null;
  note: string | null;
};

/** งานอื่นของสถานที่เดียวกัน (ประวัติแจ้งซ่อมของสถานที่นี้) */
export type JobHistoryRelation = "same_job" | "same_type" | "same_branch";
export type JobHistoryItem = {
  id: string;
  jobCode: string;
  opsJobCode: string | null;
  refCode: string | null;
  jobType: string | null;
  requestedAt: string;
  statusCode: string;
  statusName: string;
  relation: JobHistoryRelation;
};

/** ชนิดไฟล์แนบ ผูกกับขั้นตอน: report=แจ้งงาน(OPS) accepted=ยืนยันรับงาน progress=กำลังดำเนินงาน completed=ส่งงาน */
export type AttatchKind = "report" | "accepted" | "progress" | "completed" | "document";
export type UploadKind = "accepted" | "progress" | "completed";

export type JobAttatch = {
  id: string;
  source: "ops" | "strack";
  kind: AttatchKind;
  originalName: string | null;
  mimeType: string | null;
  isImage: boolean;
  sizeBytes: number | null;
  uploadedByName: string | null;
  createdAt: string;
  canDelete: boolean;
};

/** การกระทำที่เปลี่ยนสถานะงาน: รับงาน / เริ่มดำเนินการ / รออะไหล่ / กลับมาทำต่อ / ส่งงาน */
export type JobAction = "accept" | "start" | "wait_parts" | "resume" | "deliver" | "reject";

/** อะไหล่ 1 รายการที่ใช้ซ่อม unitPrice = บาทต่อ 1 หน่วย */
export type JobPart = { id: string; name: string; quantity: number; unitPrice: number };
export type JobPartInput = Omit<JobPart, "id">;
/** ชื่ออะไหล่ที่บริษัทเคยใช้: ราคาครั้งล่าสุด และเคยใช้ในกี่งาน */
export type PartSuggestion = { name: string; lastUnitPrice: number; times: number };

/** ข้อมูลที่ส่งตอนเปลี่ยนสถานะ (รูปแนบไปในคำขอเดียวกัน) */
export type ChangeJobStatusInput = {
  action: JobAction;
  note?: string;
  repairedAt?: string;
  details?: string;
  /** ตอนส่งงาน: แทนรายการอะไหล่เดิมทั้งชุด ([] = ไม่ใช้อะไหล่) */
  parts?: JobPartInput[];
  files?: File[];
  beforeFiles?: File[];
};

/** แชทของงาน — อ่านได้ทุกคนที่เห็นงาน พิมพ์ได้เฉพาะเจ้าของงาน (คนที่รับงาน/ผู้รับเหมาช่วงที่ถูกมอบหมาย) และแอดมิน */
export type MessageSenderRole = "contractor" | "head" | "sub_contractor" | "admin";

export type JobMessage = {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: MessageSenderRole;
  body: string;
  createdAt: string;
  mine: boolean;
};

/** เหตุที่พิมพ์ไม่ได้: closed = งานปิด/ยกเลิก, no_owner_yet = ยังไม่มีผู้รับงาน, not_owner = ไม่ใช่ผู้รับงานนี้ */
export type ChatBlockReason = "closed" | "rejected" | "no_owner_yet" | "not_owner";

export type JobMessageList = {
  items: JobMessage[];
  canPost: boolean;
  blockedReason: ChatBlockReason | null;
};

/** สมาชิกทีมรับผิดชอบของงาน (เป็นรายการ เพิ่มแถวได้เรื่อย ๆ) kind: accepted = กดรับงาน, assigned = ถูกมอบหมาย */
export type JobTeamMember = {
  userId: string;
  name: string;
  companyName: string | null;
  role: MessageSenderRole;
  kind: "accepted" | "assigned";
};

/** งานย่อยที่ผู้รับเหมาหลักมอบหมายต่อให้บริษัทอื่น (การ์ด "มอบหมายงานผู้รับเหมา") */
export type SubJob = {
  id: string;
  jobCode: string;
  venderCode: string;
  venderName: string | null;
  statusId: number;
  statusCode: string;
  statusName: string;
  scope: string | null;
  dueDate: string | null;
  dueTime: string | null;
  acceptedByName: string | null;
  acceptedByPhone: string | null;
  canCancel: boolean;
  /** ผู้ดูเป็นผู้ตรวจงานย่อย และงานย่อยส่งมอบแล้ว → ตรวจรับ/ตีกลับได้ */
  canInspect: boolean;
  reworkCount: number;
  reworking: boolean;
};

export type JobRework = {
  count: number;
  note: string | null;
  byName: string | null;
  at: string;
};

/** ฝั่งงานย่อย: ใครมอบหมายต่อมาให้ */
/** ประวัติงานย่อยโดยละเอียด ให้ฝั่งงานแม่ดู (อ่านอย่างเดียว) */
export type SubJobHistory = Omit<SubJob, "canCancel"> & {
  closed: boolean;
  requestedAt: string;
  repairedAt: string | null;
  repairDetails: string | null;
  parts: JobPart[];
  timeline: JobTimelineEvent[];
  attachments: JobAttatch[];
};

export type SubJobOrigin = {
  parentJobId: string;
  parentJobCode: string;
  parentOpsJobCode: string | null;
  parentVenderName: string | null;
  assignedByName: string | null;
  dueDate: string | null;
  dueTime: string | null;
  note: string | null;
};

/** ข้อมูลที่ส่งตอนมอบหมายงานย่อย (รูปประกอบแนบไปในคำขอเดียวกัน) */
export type AddSubJobInput = {
  venderCode: string;
  scope: string;
  dueDate: string;
  dueTime: string;
  note?: string;
  files?: File[];
};

/** รายละเอียดงานเต็ม */
export type JobDetail = Job & {
  team: JobTeamMember[];
  priority: { name: string | null; slaHours: number | null } | null;
  opsRequestedAt: string | null;
  keyedByName: string | null;
  history: JobHistoryItem[];
  timeline: JobTimelineEvent[];
  attachments: JobAttatch[];
  uploadableKinds: UploadKind[];
  actions: JobAction[];
  repairedAt: string | null;
  repairDetails: string | null;
  parts: JobPart[];
  subJobs: SubJob[];
  canAddSubJob: boolean;
  subJobOrigin: SubJobOrigin | null;
  rework: JobRework | null;
  /** ชื่อผู้รับเหมา (null = ยังไม่ได้เลือก) */
  venderName: string | null;
  /** เหตุผลที่แอดมินตีกลับ (เฉพาะงานสถานะตีกลับ) */
  returnReason: string | null;
  /** ประกันงานซ่อม (เฉพาะงานหลักที่ส่งมอบ/ปิดแล้ว null = ยังไม่กำหนด) */
  warranty: JobWarranty | null;
  /** ผู้ใช้คนนี้กำหนด/แก้ประกันได้ตอนนี้ (หัวหน้าผู้รับเหมา/แอดมิน) */
  canSetWarranty: boolean;
  /** ผลประเมินหลังปิดงาน (เฉพาะงานหลักที่ปิดแล้ว null = ยังไม่ถึงขั้นประเมิน) */
  rating: JobRating | null;
};

export type JobWarranty = {
  hasWarranty: boolean;
  /** วันเริ่มนับ = วันส่งงาน "YYYY-MM-DD" */
  startDate: string;
  /** null = ไม่มีประกัน */
  endDate: string | null;
  note: string | null;
  byName: string | null;
  at: string;
};

export type SaveWarrantyInput = { hasWarranty: boolean; endDate?: string; note?: string };

/** needsVender = งานจาก OPS หรือสาขาแจ้ง ที่ยังไม่มีผู้รับเหมาจริง แอดมินต้องเลือกก่อน */
export type ReviewJob = Job & { venderName: string | null; needsVender: boolean };
export type JobType = { jobTypeId: number; name: string };
export type JobEditFields = {
  jobType: string;
  branchName: string;
  details: string;
  brand: string;
  model: string;
  reporterName: string;
  reporterPhone: string;
  address: string;
};
export type ReviewJobList = { items: ReviewJob[]; total: number; page: number; pageSize: number };

/** งานที่บริษัทปฏิเสธ รอแอดมินจ่ายให้บริษัทอื่น */
export type RejectedJob = Job & {
  venderName: string | null;
  rejectedAt: string | null;
  rejectedByName: string | null;
  reason: string | null;
  afterAccept: boolean;
};
export type RejectedJobList = { items: RejectedJob[]; total: number; page: number; pageSize: number };

// ── สร้างงานซ่อมจากเว็บ (สาขาแจ้งเอง / แอดมินสร้างแทน) และจ่ายงาน ──
/** ผู้รับเหมาที่จ่ายงานให้ได้ members = จำนวนผู้ใช้ที่จะเห็นงานและได้รับแจ้งเตือน */
export type DispatchVender = Vender & { members: number };
export type BranchOption = {
  branchId: number;
  code: string;
  name: string;
  /** ชื่อปั๊มของสาขาที่ชื่อเป็นเลข เช่น "เพียว-ระยอง" */
  station: string | null;
  district: string | null;
  province: string | null;
};
export type CreateJobOptions = {
  branches: BranchOption[];
  /** เฉพาะประเภทงานซ่อม */
  jobTypes: JobType[];
};
export type BranchInfo = { address: string | null; reporterName: string | null; reporterPhone: string | null };
export type PriorityOption = { policyId: number; name: string; slaHours: number | null };
/** ฟอร์มแจ้งซ่อมของผู้ใช้สาขา */
export type BranchForm = { branch: BranchOption; info: BranchInfo; jobTypes: JobType[] };
export type CreateBranchJobInput = {
  /** ตัวย่อ 3 ตัวอักษรอังกฤษของเลข Ref (ระบบต่อเลขรันให้) */
  refPrefix: string;
  jobTypeId: number;
  policyId?: number;
  details: string;
  brand?: string;
  model?: string;
  reporterName?: string;
  reporterPhone?: string;
  address?: string;
  files?: File[];
};
export type CreateJobInput = CreateBranchJobInput & { branchId: number; venderCode: string };
export type CreatedJob = { id: string; jobCode: string; refCode: string };

function jobForm({ files, ...fields }: CreateBranchJobInput) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== "") form.append(key, String(value));
  }
  for (const f of files ?? []) form.append("files", f, f.name);
  return form;
}

/** รวม endpoint ของ backend (ใช้ `http` จาก lib/http.ts) */
export const api = {
  getVenders: () => http.get<Vender[]>("/venders"),

  getMe: () => http.get<MeResponse>("/users/me"),

  register: (input: RegisterInput) =>
    http.post<{ id: string; status: UserStatus }>("/users/register", input),

  // ── งานซ่อมของบริษัทผู้รับเหมา ──
  listJobs: (params: {
    group?: JobGroup;
    q?: string;
    page?: number;
    pageSize?: number;
    filters?: JobFilters;
    venderCode?: string;
  }) => {
    const { filters, ...rest } = params;
    return http.get<JobList>("/jobs", {
      params: {
        ...rest,
        status: filters?.status.length ? filters.status.join(",") : undefined,
        branch: filters?.branch || undefined,
        days: filters?.days ?? undefined,
      },
    });
  },
  listJobFilters: (venderCode?: string) =>
    http.get<JobFilterOptions>("/jobs/filters", { params: { venderCode: venderCode || undefined } }),
  getJob: (id: string) => http.get<JobDetail>(`/jobs/${id}`),
  getPartSuggestions: (jobId: string) => http.get<PartSuggestion[]>(`/jobs/${jobId}/part-suggestions`),
  /** ประกันงานซ่อมของงานที่ส่งมอบแล้ว — ครั้งแรกบันทึกแล้วงานปิด คืนรายละเอียดงานล่าสุด */
  saveWarranty: (jobId: string, input: SaveWarrantyInput) =>
    http.patch<JobDetail>(`/jobs/${jobId}/warranty`, input),
  /** ประเมินผลงานผู้รับเหมาหลังปิดงาน (แอดมิน = Operation, สาขา = ผู้จัดการสาขา) ส่วนละครั้ง คืนรายละเอียดงานล่าสุด */
  rateJob: (jobId: string, input: RateJobInput) => http.post<JobDetail>(`/jobs/${jobId}/rating`, input),
  /** คะแนนของบริษัท (แอดมินเลือกบริษัทได้) */
  getScores: (params: { filter?: ScoreFilter; page?: number; venderCode?: string }) =>
    http.get<CompanyScore>("/scores", {
      params: {
        filter: params.filter && params.filter !== "all" ? params.filter : undefined,
        page: params.page && params.page > 1 ? params.page : undefined,
        venderCode: params.venderCode || undefined,
      },
    }),
  changeJobStatus: (id: string, input: ChangeJobStatusInput) => {
    const form = new FormData();
    form.append("action", input.action);
    if (input.note) form.append("note", input.note);
    if (input.repairedAt) form.append("repairedAt", input.repairedAt);
    if (input.details) form.append("details", input.details);
    if (input.parts) form.append("parts", JSON.stringify(input.parts));
    for (const f of input.files ?? []) form.append("files", f, f.name);
    for (const f of input.beforeFiles ?? []) form.append("beforeFiles", f, f.name);
    return http.post<JobDetail>(`/jobs/${id}/status`, form, { timeoutMs: 90_000 });
  },
  /** มอบหมายงานย่อยให้บริษัทผู้รับเหมาช่วง พร้อมรูปประกอบ — คืนรายละเอียดงานแม่ล่าสุด */
  addSubJob: (id: string, input: AddSubJobInput) => {
    const form = new FormData();
    form.append("venderCode", input.venderCode);
    form.append("scope", input.scope);
    form.append("dueDate", input.dueDate);
    form.append("dueTime", input.dueTime);
    if (input.note) form.append("note", input.note);
    for (const f of input.files ?? []) form.append("files", f, f.name);
    return http.post<JobDetail>(`/jobs/${id}/subjobs`, form, { timeoutMs: 90_000 });
  },
  /** ยกเลิกงานย่อยที่ยังไม่มีใครรับ — คืนรายละเอียดงานแม่ล่าสุด */
  cancelSubJob: (id: string, subId: string) => http.patch<JobDetail>(`/jobs/${id}/subjobs/${subId}/cancel`),
  inspectSubJob: (id: string, subId: string, body: { result: "approve" | "rework"; note?: string }) =>
  http.patch<JobDetail>(`/jobs/${id}/subjobs/${subId}/inspect`, body),
  getSubJobHistory: (id: string, subId: string) => http.get<SubJobHistory>(`/jobs/${id}/subjobs/${subId}`),
  getSubJobFile: (id: string, subId: string, attId: string) =>
    http.get<Blob>(`/jobs/${id}/subjobs/${subId}/attachments/${attId}/file`, {
      responseType: "blob",
      timeoutMs: 30_000,
    }),
  /** อัปโหลดรูปของงาน (ชนิด kind ตามขั้นตอน) */
  uploadJobFiles: (id: string, kind: UploadKind, files: File[]) => {
    const form = new FormData();
    form.append("kind", kind);
    for (const f of files) form.append("files", f, f.name);
    return http.post<JobAttatch[]>(`/jobs/${id}/attachments`, form, { timeoutMs: 60_000 });
  },
  deleteJobFile: (id: string, attId: string) => http.delete<void>(`/jobs/${id}/attachments/${attId}`),
  getJobMessages: (id: string, after?: string) =>
    http.get<JobMessageList>(`/jobs/${id}/messages${after ? `?after=${encodeURIComponent(after)}` : ""}`),
  sendJobMessage: (id: string, body: string) => http.post<JobMessage>(`/jobs/${id}/messages`, { body }),
  getJobFile: (id: string, attId: string) =>
    http.get<Blob>(`/jobs/${id}/attachments/${attId}/file`, { responseType: "blob", timeoutMs: 30_000 }),

  // ── แอดมิน: คิวตรวจงานจาก OPS ──
  listReviewJobs: (params: { q?: string; page?: number; pageSize?: number }) =>
    http.get<ReviewJobList>("/jobs/review", { params }),
  getReviewCount: () => http.get<{ pending: number }>("/jobs/review/count"),
  listJobTypes: () => http.get<JobType[]>("/jobs/types"),
  updateJob: (id: string, data: JobEditFields) => http.patch<{ id: string }>(`/jobs/${id}`, data),
  /** อนุมัติ = จ่ายงานให้บริษัท venderCode */
  approveJob: (id: string, venderCode: string) =>
    http.patch<{ id: string; statusId: number }>(`/jobs/${id}/approve`, { venderCode }),
  returnJob: (id: string, note: string) =>
    http.patch<{ id: string; statusId: number }>(`/jobs/${id}/return`, { note }),
  listRejectedJobs: (params: { q?: string; page?: number; pageSize?: number }) =>
    http.get<RejectedJobList>("/jobs/rejected", { params }),
  reassignJob: (id: string, input: { venderCode: string; note?: string }) =>
    http.patch<{ id: string; venderCode: string }>(`/jobs/${id}/reassign`, input),

  // ── แอดมิน: จ่ายงาน / สร้างงานซ่อม ──
  getDispatchVenders: () => http.get<DispatchVender[]>("/dispatch/venders"),
  getCreateOptions: () => http.get<CreateJobOptions>("/dispatch/options"),
  getBranchInfo: (branchId: number) => http.get<BranchInfo>(`/dispatch/branches/${branchId}`),
  getPriorities: (jobTypeId: number) => http.get<PriorityOption[]>(`/dispatch/job-types/${jobTypeId}/priorities`),
  createJob: (input: CreateJobInput) =>
    http.post<CreatedJob>("/dispatch/jobs", jobForm(input), { timeoutMs: 90_000 }),

  // ── ผู้ใช้สาขา ──
  /** รายชื่อสาขา (หน้าลงทะเบียน/แก้ผู้ใช้) */
  getBranches: () => http.get<BranchOption[]>("/branch/list"),
  getBranchForm: () => http.get<BranchForm>("/branch/form"),
  getBranchPriorities: (jobTypeId: number) =>
    http.get<PriorityOption[]>(`/branch/job-types/${jobTypeId}/priorities`),
  createBranchJob: (input: CreateBranchJobInput) =>
    http.post<CreatedJob>("/branch/jobs", jobForm(input), { timeoutMs: 90_000 }),

  // ── แอดมิน (ต้องเป็น role admin) ──
  listUsers: (params?: { status?: UserStatus; q?: string; active?: boolean }) =>
    http.get<AdminUser[]>("/users", {
      params: params && { ...params, active: params.active === undefined ? undefined : String(params.active) },
    }),
  getRoles: () => http.get<AdminRole[]>("/users/roles"),
  updateUser: (id: string, input: UpdateUserInput) => http.patch<{ id: string }>(`/users/${id}`, input),
  getUserCounts: () => http.get<UserCounts>("/users/counts"),
  approveUser: (id: string) => http.patch<{ id: string; status: UserStatus }>(`/users/${id}/approve`),
  rejectUser: (id: string, reason: string) =>
    http.patch<{ id: string; status: UserStatus }>(`/users/${id}/reject`, { reason }),
  setUserActive: (id: string, active: boolean) =>
    http.patch<{ id: string; active: boolean }>(`/users/${id}/active`, { active }),
};
