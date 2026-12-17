/** ผลประเมินงานหลังปิดงาน (ตาราง Jobs_Ratings, docs/sql/27) */

/** 2 ส่วนของการประเมิน: Contact Center · Operation (แอดมิน) และผู้จัดการสาขา */
export const RATING_PARTS = ['operation', 'branch'] as const;
export type RatingPart = (typeof RATING_PARTS)[number];

/** ค่า part ในฐานข้อมูล */
export const RATING_PART_NO: Record<RatingPart, number> = {
  operation: 1,
  branch: 2,
};

/** จำนวนหัวข้อต่อส่วน (ชื่อหัวข้ออยู่ที่หน้าเว็บ ตาม Figma) */
export const RATING_TOPICS = 5;

export interface JobRatingPart {
  part: RatingPart;
  /** คะแนน 1-5 ตามลำดับหัวข้อ */
  scores: number[];
  average: number;
  comment: string | null;
  byName: string | null;
  at: string;
}

/** ผลประเมินของงานหนึ่งใบ (แสดงในหน้าติดตามงานและหน้าประเมิน) */
export interface JobRating {
  /** เฉพาะส่วนที่ประเมินแล้ว เรียง Operation → สาขา */
  parts: JobRatingPart[];
  /** เฉลี่ยทุกหัวข้อที่ประเมินแล้ว (null = ยังไม่มีใครประเมิน) */
  average: number | null;
  /** ประเมินครบ 2 ส่วนแล้ว */
  complete: boolean;
  /** ส่วนที่ผู้ใช้คนนี้ประเมินได้ตอนนี้ (null = ประเมินไม่ได้/ประเมินแล้ว) */
  canRate: RatingPart | null;
}

/** ดาวบนการ์ดในรายการงาน */
export interface JobRatingBrief {
  average: number | null;
  parts: RatingPart[];
  canRate: boolean;
}

/** รายการประเมินรายงานในหน้า "คะแนนของฉัน" (เฉพาะงานที่ประเมินครบ 2 ส่วน) */
export interface ScoreItem {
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
  /** เวลาที่ประเมินครบ */
  at: string;
}

export interface CompanyScore {
  venderCode: string;
  venderName: string | null;
  /** เฉพาะงานที่ประเมินครบ 2 ส่วน */
  jobs: number;
  average: number | null;
  partAverages: Record<RatingPart, number | null>;
  /** ค่าเฉลี่ยรายหัวข้อ (ว่าง = ยังไม่มีข้อมูล) */
  topicAverages: Record<RatingPart, number[]>;
  /** จำนวนงานตามดาว (ปัดเฉลี่ยต่องาน) index 0 = 1 ดาว … 4 = 5 ดาว */
  distribution: number[];
  /** งานที่ปิดแล้วแต่ยังประเมินไม่ครบ 2 ส่วน */
  waiting: { count: number; codes: string[] };
  items: ScoreItem[];
  total: number;
  page: number;
  pageSize: number;
}

export type ScoreFilter = 'all' | 'high' | 'low';
