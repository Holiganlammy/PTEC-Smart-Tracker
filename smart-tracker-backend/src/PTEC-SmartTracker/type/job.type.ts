import type { RoleCode } from '../service/job-permission';
import type { JobAttatchItem, UploadKind } from './job-attatch.type';
import type { JobRating, JobRatingBrief } from './job-rating.type';

/** การกระทำของผู้รับเหมาที่เปลี่ยนสถานะงาน (POST /jobs/:id/status) */
export const JOB_ACTIONS = [
  'accept', // แจ้งงาน → รับงานแล้ว
  'start', // รับงานแล้ว → กำลังดำเนินการ
  'wait_parts', // กำลังดำเนินการ → รออะไหล่
  'resume', // รออะไหล่ → กำลังดำเนินการ
  'deliver', // กำลังดำเนินการ/รออะไหล่ → ส่งมอบงาน
  'reject', // แจ้งงาน/รับงานแล้ว → ปฏิเสธงาน (ต้องระบุเหตุผล รอแอดมินจ่ายให้บริษัทอื่น)
] as const;
export type JobAction = (typeof JOB_ACTIONS)[number];

export interface JobItem {
  id: string;
  jobCode: string;
  opsJobCode: string | null;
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
  venderName?: string | null;
  /** ดาวและสิทธิ์ประเมินบนการ์ดในรายการ — เฉพาะงานหลักที่ปิดงานแล้ว */
  ratingBrief?: JobRatingBrief | null;
}

export interface JobTypeItem {
  jobTypeId: number;
  name: string;
}

export interface ReviewJobItem extends JobItem {
  venderName: string | null;
  needsVender: boolean;
}

export interface RejectedJobItem extends JobItem {
  venderName: string | null;
  rejectedAt: string | null;
  rejectedByName: string | null;
  reason: string | null;
  afterAccept: boolean;
}

export interface JobCounts {
  all: number;
  open: number;
  closed: number;
  rejected: number;
}

export interface JobList<T = JobItem> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  counts?: JobCounts;
}

export interface JobFilterOptions {
  statuses: { id: number; code: string; name: string; closed: boolean }[];
  branches: { code: string; name: string }[];
}

export type JobRow = Omit<
  JobItem,
  | 'closed'
  | 'requestedAt'
  | 'assigneeName'
  | 'parentVenderName'
  | 'subJobCount'
  | 'reworking'
  | 'venderName'
  | 'ratingBrief'
> & {
  closed: boolean | number;
  requestedAt: Date;
  assigneeFirstName: string | null;
  assigneeLastName: string | null;
  parentVenderCode: string | null;
};

export interface JobTimelineEvent {
  id: string;
  action: string;
  statusId: number;
  at: string;
  actorName: string | null;
  note: string | null;
}

export interface JobRework {
  count: number;
  note: string | null;
  byName: string | null;
  at: string;
}

export type JobHistoryRelation = 'same_job' | 'same_type' | 'same_branch';

export interface JobHistoryItem {
  id: string;
  jobCode: string;
  opsJobCode: string | null;
  refCode: string | null;
  jobType: string | null;
  requestedAt: string;
  statusCode: string;
  statusName: string;
  relation: JobHistoryRelation;
}

export interface JobTeamMember {
  userId: string;
  name: string;
  companyName: string | null;
  role: RoleCode;
  kind: 'accepted' | 'assigned';
}

export interface JobPartItem {
  id: string;
  name: string;
  quantity: number;
  /** บาทต่อ 1 หน่วย */
  unitPrice: number;
}

export interface PartSuggestion {
  name: string;
  lastUnitPrice: number;
  times: number;
}

export interface SubJobItem {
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
  canInspect: boolean;
  reworkCount: number;
  reworking: boolean;
}

export interface SubJobHistory extends Omit<SubJobItem, 'canCancel'> {
  closed: boolean;
  requestedAt: string;
  repairedAt: string | null;
  repairDetails: string | null;
  parts: JobPartItem[];
  timeline: JobTimelineEvent[];
  attachments: JobAttatchItem[];
}

export interface SubJobOrigin {
  parentJobId: string;
  parentJobCode: string;
  parentOpsJobCode: string | null;
  parentVenderName: string | null;
  assignedByName: string | null;
  dueDate: string | null;
  dueTime: string | null;
  note: string | null;
}

export interface JobDetail extends JobItem {
  team: JobTeamMember[];
  priority: { name: string | null; slaHours: number | null } | null;
  opsRequestedAt: string | null;
  keyedByName: string | null;
  history: JobHistoryItem[];
  timeline: JobTimelineEvent[];
  attachments: JobAttatchItem[];
  uploadableKinds: UploadKind[];
  actions: JobAction[];
  repairedAt: string | null;
  repairDetails: string | null;
  parts: JobPartItem[];
  subJobs: SubJobItem[];
  canAddSubJob: boolean;
  subJobOrigin: SubJobOrigin | null;
  rework: JobRework | null;
  venderName: string | null;
  returnReason: string | null;
  warranty: JobWarranty | null;
  canSetWarranty: boolean;
  /** ผลประเมินหลังปิดงาน (เฉพาะงานหลักที่ปิดแล้ว null = ยังไม่ถึงขั้นประเมิน) */
  rating: JobRating | null;
}

export interface JobWarranty {
  hasWarranty: boolean;
  startDate: string;
  endDate: string | null;
  note: string | null;
  byName: string | null;
  at: string;
}
