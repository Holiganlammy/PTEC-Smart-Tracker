import { JobStatusId } from '../model/job-status.model';
import { DISPATCH_VENDER_CODE } from './dispatch-rules';
import {
  buildCard,
  clean,
  duration,
  thaiDateTime,
  type CardSpec,
  type FlexMessage,
} from './line-flex';

/**
 * เนื้อหาการ์ดแจ้งเตือนทุกใบ (โครงอยู่ใน line-flex.ts)
 * ใบที่มีใน Figma: new_job, taken, accepted, started, delivered — ที่เหลือทำเพิ่มตามโครงเดียวกัน
 * งานย่อยใช้การ์ดชุดเดียวกัน แค่เปลี่ยนคำ ("ผู้รับเหมาช่วง", "งานย่อย") และลิงก์ไปงานหลักสำหรับฝั่งผู้รับเหมาหลัก
 */

/** ข้อมูลงานที่การ์ดใช้ — เวลาเป็นข้อความบนนาฬิกาจาก SQL ('YYYY-MM-DD HH:mm') */
export interface NotifyJob {
  id: string;
  jobCode: string;
  venderCode: string;
  venderName: string | null;
  statusId: number;
  parentJobId: string | null;
  parentCode: string | null;
  parentVenderName: string | null;
  branchName: string | null;
  address: string | null;
  jobType: string | null;
  brand: string | null;
  model: string | null;
  details: string | null;
  reporterName: string | null;
  priorityName: string | null;
  slaHours: number | null;
  keyedByName: string | null;
  reportedAt: string | null;
  slaDueAt: string | null;
  dueAt: string | null;
  repairedAt: string | null;
  repairDetails: string | null;
  subTotal: number;
  subDone: number;
  photoCount: number;
  /** งานจาก OPS (false = สร้างจากเว็บ: สาขาแจ้งเอง/แอดมินสร้าง) */
  fromOps: boolean;
  /** เลข Ref: งานจาก OPS = เลขงาน OPS, งานจากเว็บ = ตัวย่อ + เลขรัน (งานย่อยไม่มี) */
  refCode: string | null;
}

/** เหตุการณ์ที่ทำให้ส่งการ์ด (มาจาก Jobs_Logs) */
export interface NotifyEvent {
  actorName: string | null;
  /** เวลาที่เกิดเหตุการณ์ (ข้อความบนนาฬิกา) */
  at: string | null;
  note: string | null;
  fromStatusId: number | null;
  /** นาทีตั้งแต่แจ้งงานจนถึงเหตุการณ์ (คิด SLA ตอนส่งงาน) */
  elapsedMin: number | null;
}

export const JOB_CARD_KINDS = [
  'ops_review',
  'new_job',
  'taken',
  'accepted',
  'accepted_self',
  'started',
  'waiting_parts',
  'resumed',
  'delivered',
  'rejected',
  'moved_away',
  'cancelled',
  'assigned',
  'unassigned',
  'inspected',
  'rework',
  'warranty_due',
  'warranty',
] as const;
export type JobCardKind = (typeof JOB_CARD_KINDS)[number];

/** ผู้ใช้ในการ์ดลงทะเบียน */
export interface NotifyUser {
  name: string;
  venderName: string | null;
  /** มีเฉพาะผู้ใช้ role สาขา (แสดงแทนบริษัท) */
  branchName?: string | null;
  phone: string | null;
  roleName: string | null;
  reason: string | null;
  /** เวลาที่ลงทะเบียน (ข้อความบนนาฬิกา) */
  registeredAt: string | null;
}

export const USER_CARD_KINDS = [
  'reg_submitted',
  'reg_admin',
  'reg_approved',
  'reg_rejected',
] as const;
export type UserCardKind = (typeof USER_CARD_KINDS)[number];

/** path ในแอป → ลิงก์เปิดใน LINE MINI App */
export type LinkFn = (path: string) => string;

// ───────── ข้อความที่ใช้ร่วมกัน ─────────

const isSub = (j: NotifyJob) => j.parentJobId !== null;
const contractor = (j: NotifyJob) =>
  isSub(j) ? 'ผู้รับเหมาช่วง' : 'ผู้รับเหมา';

function subtitle(j: NotifyJob): string {
  const p = clean(j.priorityName, 40);
  const code = j.refCode ? `${j.jobCode} · Ref ${j.refCode}` : j.jobCode;
  return p ? `${code} · ความเร่งด่วน: ${p}` : code;
}

/** หัวข้องาน = บรรทัดแรกของรายละเอียด (อาการ/ขอบเขตงาน) */
function headline(j: NotifyJob): string | null {
  const first = (j.details ?? '').split(/\r?\n/).find((l) => l.trim());
  return clean(first, 160) ?? clean(j.jobType);
}

function jobTypeText(j: NotifyJob): string | null {
  const brandModel = [j.brand, j.model]
    .map((v) => clean(v, 60))
    .filter(Boolean)
    .join(' ');
  return [clean(j.jobType, 80), brandModel].filter(Boolean).join(' · ') || null;
}

function reporterText(j: NotifyJob): string | null {
  return (
    [clean(j.reporterName, 80), clean(j.branchName, 120)]
      .filter(Boolean)
      .join(' · ') || null
  );
}

function placeText(j: NotifyJob): string | null {
  return clean(j.address) ?? clean(j.branchName);
}

/** กำหนดเสร็จ: งานย่อยใช้ due_at, งานหลักใช้ เวลาแจ้ง + SLA */
function dueText(j: NotifyJob): string | null {
  return thaiDateTime(isSub(j) ? j.dueAt : j.slaDueAt);
}

/** ขั้นในแถบ 4 ขั้นตามสถานะ */
const STEP_BY_STATUS: Record<number, number> = {
  [JobStatusId.NEW]: 0,
  [JobStatusId.ACCEPTED]: 1,
  [JobStatusId.IN_PROGRESS]: 2,
  [JobStatusId.WAITING_PARTS]: 2,
  [JobStatusId.DELIVERED]: 3,
  [JobStatusId.COMPLETED]: 3,
};

function stepOf(statusId: number): number | null {
  return STEP_BY_STATUS[Number(statusId)] ?? null;
}

/** หน้าที่ฝั่งผู้รับเหมาหลักใช้ดูงานย่อย = หน้างานหลัก (การ์ดงานย่อยอยู่ในนั้น) */
function ownerSidePath(j: NotifyJob): string {
  return `/jobs/${isSub(j) ? j.parentJobId : j.id}`;
}

function slaHighlight(j: NotifyJob, e: NotifyEvent): string | null {
  if (isSub(j) || !j.slaHours || e.elapsedMin === null) return null;
  const limit = j.slaHours * 60;
  return e.elapsedMin <= limit
    ? `ส่งงานทัน SLA · ใช้เวลา ${duration(e.elapsedMin)}`
    : `เกิน SLA ${duration(e.elapsedMin - limit)} · ใช้เวลา ${duration(e.elapsedMin)}`;
}

/** งานย่อย: ส่งทันกำหนดเสร็จไหม (เทียบข้อความเวลาบนนาฬิกาเดียวกัน) */
function dueHighlight(j: NotifyJob, e: NotifyEvent): string | null {
  if (!isSub(j) || !j.dueAt || !e.at) return null;
  return e.at <= j.dueAt ? 'ส่งงานทันกำหนดเสร็จ' : 'ส่งงานเลยกำหนดเสร็จ';
}

// ───────── การ์ดของงาน ─────────

type JobSpecFn = (
  j: NotifyJob,
  e: NotifyEvent,
  link: LinkFn,
) => Omit<CardSpec, 'altText'>;

const PROGRESS = {
  started: { badge: 'ดำเนินการ', verb: 'เริ่มดำเนินการแล้ว', at: 'เริ่มเมื่อ' },
  waiting_parts: {
    badge: 'รออะไหล่',
    verb: 'รออะไหล่/อุปกรณ์',
    at: 'แจ้งเมื่อ',
  },
  resumed: {
    badge: 'ดำเนินการต่อ',
    verb: 'กลับมาดำเนินการต่อ',
    at: 'กลับมาทำเมื่อ',
  },
} as const;

function progressSpec(kind: keyof typeof PROGRESS): JobSpecFn {
  return (j, e, link) => ({
    tone: 'progress',
    badge: PROGRESS[kind].badge,
    title: `${contractor(j)}${PROGRESS[kind].verb}`,
    subtitle: subtitle(j),
    step: 2,
    headline: headline(j),
    rows: [
      { label: 'ผู้รับผิดชอบ', value: e.actorName },
      { label: 'บริษัท', value: j.venderName },
      { label: PROGRESS[kind].at, value: thaiDateTime(e.at) },
      { label: 'กำหนดเสร็จ', value: dueText(j) },
      {
        label: 'งานย่อย',
        value:
          !isSub(j) && j.subTotal > 0
            ? `${j.subTotal} รายการ (เสร็จแล้ว ${j.subDone})`
            : null,
      },
    ],
    highlight: { label: `หมายเหตุจาก${contractor(j)}`, text: e.note },
    button: { label: 'ดูสถานะงาน', uri: link(ownerSidePath(j)) },
  });
}

const JOB_SPECS: Record<JobCardKind, JobSpecFn> = {
  // แอดมิน: งานใหม่ (จาก OPS หรือสาขาแจ้ง) เข้าคิวรอจ่าย
  ops_review: (j, _e, link) => ({
    tone: 'new',
    badge: 'รอจ่ายงาน',
    title: j.fromOps ? 'มีงานใหม่จาก OPS รอจ่ายงาน' : 'สาขาแจ้งซ่อม รอจ่ายงาน',
    subtitle: subtitle(j),
    headline: headline(j),
    rows: [
      {
        label: 'ผู้รับเหมา',
        value:
          j.venderCode === DISPATCH_VENDER_CODE
            ? 'รอเลือกผู้รับเหมา'
            : j.venderName,
      },
      { label: 'ผู้แจ้ง', value: reporterText(j) },
      { label: 'สถานที่', value: placeText(j) },
      { label: 'ประเภท', value: jobTypeText(j) },
      { label: 'คีย์โดย', value: j.fromOps ? j.keyedByName : null },
      { label: 'แจ้งเมื่อ', value: thaiDateTime(j.reportedAt) },
    ],
    button: { label: 'ตรวจสอบและจ่ายงาน', uri: link('/admin/jobs') },
  }),

  // Figma ใบ 1 (น้ำเงิน): ทุกคนในบริษัท — ใช้ทั้งตอนแอดมินอนุมัติ / ย้ายงานมาให้ / จ่ายงานย่อย
  new_job: (j, _e, link) => ({
    tone: 'new',
    badge: isSub(j) ? 'งานย่อยใหม่' : 'งานใหม่',
    title: isSub(j) ? 'คุณได้รับงานย่อยใหม่' : 'คุณได้รับงานซ่อมใหม่',
    subtitle: subtitle(j),
    step: 0,
    headline: headline(j),
    rows: isSub(j)
      ? [
          { label: 'รับช่วงจาก', value: j.parentVenderName },
          { label: 'งานหลัก', value: j.parentCode },
          { label: 'สถานที่', value: placeText(j) },
          { label: 'ประเภท', value: jobTypeText(j) },
          { label: 'กำหนดเสร็จ', value: dueText(j) },
        ]
      : [
          { label: 'ผู้แจ้ง', value: reporterText(j) },
          { label: 'สถานที่', value: placeText(j) },
          { label: 'ประเภท', value: jobTypeText(j) },
          { label: 'แจ้งเมื่อ', value: thaiDateTime(j.reportedAt) },
          { label: 'กำหนดเสร็จ', value: dueText(j) },
        ],
    note: 'ผู้ที่กดรับงานก่อนจะเป็นผู้รับผิดชอบงานนี้',
    button: { label: 'ดูงานและรับงาน', uri: link(`/jobs/${j.id}`) },
  }),

  // Figma ใบ 2 (เทาเขียว): คนอื่นในบริษัทที่ได้ใบ 1
  taken: (j, e, link) => ({
    tone: 'taken',
    badge: 'มีผู้รับแล้ว',
    title: isSub(j) ? 'งานย่อยนี้มีผู้รับไปแล้ว' : 'งานนี้มีผู้รับไปแล้ว',
    subtitle: subtitle(j),
    headline: headline(j),
    rows: [
      { label: 'ผู้รับงาน', value: e.actorName },
      { label: 'ประเภท', value: jobTypeText(j) },
      { label: 'แจ้งเมื่อ', value: thaiDateTime(j.reportedAt) },
    ],
    note: 'ไม่ต้องดำเนินการเพิ่ม ผู้รับงานจะเป็นผู้รับผิดชอบงานนี้',
    button: { label: 'ดูสถานะงาน', uri: link(`/jobs/${j.id}`) },
  }),

  // Figma ใบ 3 (เขียว)
  accepted: (j, e, link) => ({
    tone: 'accepted',
    badge: 'รับงานแล้ว',
    title: isSub(j)
      ? 'ผู้รับเหมาช่วงรับงานย่อยแล้ว'
      : 'ผู้รับเหมายืนยันรับงานแล้ว',
    subtitle: subtitle(j),
    step: 1,
    headline: headline(j),
    rows: [
      { label: 'ผู้รับผิดชอบ', value: e.actorName },
      { label: 'บริษัท', value: j.venderName },
      { label: 'รับงานเมื่อ', value: thaiDateTime(e.at) },
      { label: 'กำหนดเสร็จ', value: dueText(j) },
    ],
    button: { label: 'ดูสถานะงาน', uri: link(ownerSidePath(j)) },
  }),

  // เตือนความจำคนที่กดรับงานเอง (ไม่มีใน Figma — ใช้โทนเขียวเดียวกับใบ 3)
  accepted_self: (j, e, link) => ({
    tone: 'accepted',
    badge: 'คุณรับงานแล้ว',
    title: isSub(j) ? 'คุณรับงานย่อยนี้แล้ว' : 'คุณรับงานนี้แล้ว',
    subtitle: subtitle(j),
    step: 1,
    headline: headline(j),
    rows: [
      { label: 'ผู้แจ้ง', value: reporterText(j) },
      { label: 'สถานที่', value: placeText(j) },
      { label: 'ประเภท', value: jobTypeText(j) },
      { label: 'รับงานเมื่อ', value: thaiDateTime(e.at) },
      { label: 'กำหนดเสร็จ', value: dueText(j) },
    ],
    note: 'คุณเป็นผู้รับผิดชอบงานนี้ อย่าลืมกดเริ่มดำเนินการและส่งงานก่อนกำหนดเสร็จ',
    button: { label: 'เปิดงานของฉัน', uri: link(`/jobs/${j.id}`) },
  }),

  // Figma ใบ 4 (ส้ม) + รออะไหล่ / กลับมาทำต่อ
  started: progressSpec('started'),
  waiting_parts: progressSpec('waiting_parts'),
  resumed: progressSpec('resumed'),

  // Figma ใบ 5 (ม่วง) — ยังไม่มีรูปใหญ่ด้านบน (ต้องมีลิงก์รูป https สาธารณะก่อน)
  delivered: (j, e, link) => ({
    tone: 'delivered',
    badge: 'ส่งงานแล้ว',
    title: isSub(j) ? 'ผู้รับเหมาช่วงส่งงานย่อยแล้ว' : 'ผู้รับเหมาส่งงานแล้ว',
    subtitle: subtitle(j),
    step: 3,
    headline: headline(j),
    rows: [
      { label: 'ผู้ส่งงาน', value: e.actorName },
      { label: 'บริษัท', value: j.venderName },
      { label: 'ส่งเมื่อ', value: thaiDateTime(e.at) },
      { label: 'ซ่อมเสร็จ', value: thaiDateTime(j.repairedAt) },
      { label: 'สรุปงาน', value: j.repairDetails },
      {
        label: 'รูปแนบ',
        value: j.photoCount > 0 ? `${j.photoCount} รูป` : null,
      },
    ],
    highlight: { text: slaHighlight(j, e) ?? dueHighlight(j, e) },
    button: isSub(j)
      ? { label: 'ตรวจรับงาน', uri: link(ownerSidePath(j)) }
      : { label: 'ดูสถานะงาน', uri: link(`/jobs/${j.id}`) },
  }),

  // แอดมิน (งานหลัก) / ผู้รับเหมาหลัก (งานย่อย)
  rejected: (j, e, link) => ({
    tone: 'danger',
    badge: 'ปฏิเสธงาน',
    title: isSub(j) ? 'ผู้รับเหมาช่วงปฏิเสธงานย่อย' : 'ผู้รับเหมาปฏิเสธงาน',
    subtitle: subtitle(j),
    headline: headline(j),
    rows: [
      { label: 'บริษัท', value: j.venderName },
      { label: 'ผู้ปฏิเสธ', value: e.actorName },
      { label: 'ปฏิเสธเมื่อ', value: thaiDateTime(e.at) },
      {
        label: 'ตอนปฏิเสธ',
        value:
          Number(e.fromStatusId) === Number(JobStatusId.ACCEPTED)
            ? 'รับงานไปแล้ว'
            : 'ยังไม่ได้รับงาน',
      },
    ],
    highlight: { label: 'เหตุผล', text: e.note },
    button: isSub(j)
      ? { label: 'มอบหมายงานย่อยใหม่', uri: link(ownerSidePath(j)) }
      : { label: 'ย้ายงานให้บริษัทอื่น', uri: link(`/jobs/${j.id}`) },
  }),

  // บริษัทเดิม: แอดมินย้ายงานไปบริษัทอื่น (งานหายจากรายการแล้ว จึงไม่มีปุ่ม)
  moved_away: (j, e) => ({
    tone: 'danger',
    badge: 'ย้ายงาน',
    title: 'งานนี้ถูกย้ายไปผู้รับเหมารายอื่น',
    subtitle: subtitle(j),
    headline: headline(j),
    rows: [
      { label: 'สถานที่', value: placeText(j) },
      { label: 'ประเภท', value: jobTypeText(j) },
      { label: 'ย้ายเมื่อ', value: thaiDateTime(e.at) },
    ],
    note: 'แอดมินย้ายงานนี้ให้ผู้รับเหมารายอื่นแล้ว ไม่ต้องดำเนินการต่อ',
  }),

  cancelled: (j, e, link) => ({
    tone: 'danger',
    badge: 'ยกเลิก',
    title: isSub(j) ? 'งานย่อยถูกยกเลิก' : 'งานนี้ถูกยกเลิก',
    subtitle: subtitle(j),
    headline: headline(j),
    rows: [
      { label: 'สถานที่', value: placeText(j) },
      { label: 'ประเภท', value: jobTypeText(j) },
      { label: 'ยกเลิกโดย', value: e.actorName },
      { label: 'ยกเลิกเมื่อ', value: thaiDateTime(e.at) },
    ],
    highlight: { label: 'เหตุผล', text: e.note },
    note: 'ไม่ต้องดำเนินการต่อ',
    button: { label: 'ดูงาน', uri: link(`/jobs/${j.id}`) },
  }),

  // Head มอบหมายงานให้ลูกทีม / ผู้รับเหมาช่วง
  assigned: (j, e, link) => ({
    tone: 'new',
    badge: 'มอบหมายงาน',
    title: 'คุณได้รับมอบหมายงาน',
    subtitle: subtitle(j),
    step: stepOf(j.statusId),
    headline: headline(j),
    rows: [
      { label: 'มอบหมายโดย', value: e.actorName },
      { label: 'ผู้แจ้ง', value: reporterText(j) },
      { label: 'สถานที่', value: placeText(j) },
      { label: 'ประเภท', value: jobTypeText(j) },
      { label: 'กำหนดเสร็จ', value: dueText(j) },
    ],
    button: { label: 'ดูงาน', uri: link(`/jobs/${j.id}`) },
  }),

  unassigned: (j, e) => ({
    tone: 'muted',
    badge: 'ถอนมอบหมาย',
    title: 'คุณถูกถอนจากงานนี้',
    subtitle: subtitle(j),
    headline: headline(j),
    rows: [
      { label: 'ถอนโดย', value: e.actorName },
      { label: 'เมื่อ', value: thaiDateTime(e.at) },
    ],
    note: 'ไม่ต้องดำเนินการต่อ',
  }),

  // ผู้รับงานย่อย: ผลการตรวจรับจากผู้รับเหมาหลัก
  inspected: (j, e, link) => ({
    tone: 'accepted',
    badge: 'ตรวจรับผ่าน',
    title: 'งานย่อยผ่านการตรวจรับแล้ว',
    subtitle: subtitle(j),
    step: 3,
    headline: headline(j),
    rows: [
      { label: 'ตรวจรับโดย', value: e.actorName },
      { label: 'ตรวจรับเมื่อ', value: thaiDateTime(e.at) },
      { label: 'งานหลัก', value: j.parentCode },
    ],
    highlight: { label: 'หมายเหตุ', text: e.note },
    button: { label: 'ดูงาน', uri: link(`/jobs/${j.id}`) },
  }),

  rework: (j, e, link) => ({
    tone: 'danger',
    badge: 'ตีกลับแก้ไข',
    title: 'งานย่อยถูกตีกลับให้แก้ไข',
    subtitle: subtitle(j),
    step: 2,
    headline: headline(j),
    rows: [
      { label: 'ตีกลับโดย', value: e.actorName },
      { label: 'ตีกลับเมื่อ', value: thaiDateTime(e.at) },
      { label: 'กำหนดเสร็จ', value: dueText(j) },
    ],
    highlight: { label: 'สิ่งที่ต้องแก้', text: e.note },
    button: { label: 'ดูงานและแก้ไข', uri: link(`/jobs/${j.id}`) },
  }),

  // หัวหน้าผู้รับเหมา: ส่งมอบงานหลักแล้ว ต้องคีย์ประกันถึงจะปิดงาน
  warranty_due: (j, e, link) => ({
    tone: 'new',
    badge: 'รอกำหนดประกัน',
    title: 'ส่งงานแล้ว กรุณากำหนดประกันงานซ่อม',
    subtitle: subtitle(j),
    step: 3,
    headline: headline(j),
    rows: [
      { label: 'ผู้ส่งงาน', value: e.actorName },
      { label: 'ส่งเมื่อ', value: thaiDateTime(e.at) },
      { label: 'สถานที่', value: placeText(j) },
      { label: 'ประเภท', value: jobTypeText(j) },
    ],
    note: 'บันทึกประกันแล้วงานจะปิดในระบบ',
    button: {
      label: 'กำหนดประกันงาน',
      uri: link(`/jobs/${j.id}/warranty`),
    },
  }),

  // แอดมิน (แทนผู้ว่าจ้าง): กำหนด/แก้ประกันงานซ่อมแล้ว — note = สรุปประกันจากประวัติงาน
  warranty: (j, e, link) => ({
    tone: 'accepted',
    badge: e.fromStatusId === null ? 'แก้ไขประกัน' : 'ปิดงานแล้ว',
    title: 'บันทึกประกันงานซ่อมแล้ว',
    subtitle: subtitle(j),
    step: 3,
    headline: headline(j),
    rows: [
      { label: 'บริษัท', value: j.venderName },
      { label: 'บันทึกโดย', value: e.actorName },
      { label: 'บันทึกเมื่อ', value: thaiDateTime(e.at) },
    ],
    highlight: { label: 'ประกัน', text: e.note },
    button: { label: 'ดูงาน', uri: link(`/jobs/${j.id}`) },
  }),
};

export function buildJobCard(
  kind: JobCardKind,
  job: NotifyJob,
  event: NotifyEvent,
  link: LinkFn,
): FlexMessage {
  const spec = JOB_SPECS[kind](job, event, link);
  return buildCard({ ...spec, altText: `${spec.title} · ${job.jobCode}` });
}

// ───────── การ์ดลงทะเบียน (ไม่มีแถบ 4 ขั้น) ─────────

/** สังกัดของผู้ใช้: สาขา หรือ บริษัทผู้รับเหมา */
const affiliation = (u: NotifyUser) =>
  u.branchName
    ? { label: 'สาขา', value: u.branchName }
    : { label: 'บริษัท', value: u.venderName };

const USER_SPECS: Record<
  UserCardKind,
  (u: NotifyUser, link: LinkFn) => Omit<CardSpec, 'altText'>
> = {
  reg_submitted: (u, link) => ({
    tone: 'new',
    badge: 'รออนุมัติ',
    title: 'ส่งคำขอลงทะเบียนแล้ว',
    subtitle: 'รอแอดมิน PTEC ตรวจสอบ',
    rows: [
      { label: 'ชื่อ', value: u.name },
      affiliation(u),
      { label: 'เบอร์โทร', value: u.phone },
    ],
    note: 'ระบบจะแจ้งผลการอนุมัติทาง LINE นี้',
    button: { label: 'ดูสถานะ', uri: link('/') },
  }),
  reg_admin: (u, link) => ({
    tone: 'new',
    badge: 'ผู้ใช้ใหม่',
    title: 'มีผู้ลงทะเบียนใหม่รออนุมัติ',
    rows: [
      { label: 'ชื่อ', value: u.name },
      affiliation(u),
      { label: 'เบอร์โทร', value: u.phone },
      { label: 'ลงทะเบียน', value: thaiDateTime(u.registeredAt) },
    ],
    button: { label: 'ตรวจสอบผู้ใช้', uri: link('/admin/users') },
  }),
  reg_approved: (u, link) => ({
    tone: 'accepted',
    badge: 'อนุมัติแล้ว',
    title: 'บัญชีของคุณพร้อมใช้งาน',
    rows: [
      { label: 'ชื่อ', value: u.name },
      affiliation(u),
      { label: 'สิทธิ์', value: u.roleName },
    ],
    note: u.branchName
      ? 'เข้าใช้งานเพื่อแจ้งซ่อมและติดตามงานของสาขาได้เลย'
      : 'งานของบริษัทจะแจ้งเตือนเข้ามาทาง LINE นี้',
    button: { label: 'เข้าใช้งาน', uri: link('/') },
  }),
  reg_rejected: (u, link) => ({
    tone: 'danger',
    badge: 'ไม่อนุมัติ',
    title: 'คำขอลงทะเบียนไม่ผ่าน',
    rows: [{ label: 'ชื่อ', value: u.name }, affiliation(u)],
    highlight: { label: 'เหตุผล', text: u.reason },
    note: 'สอบถามเพิ่มเติมได้ที่แอดมิน PTEC',
    button: { label: 'ดูรายละเอียด', uri: link('/') },
  }),
};

export function buildUserCard(
  kind: UserCardKind,
  user: NotifyUser,
  link: LinkFn,
): FlexMessage {
  const spec = USER_SPECS[kind](user, link);
  return buildCard({ ...spec, altText: `${spec.title} · ${user.name}` });
}
