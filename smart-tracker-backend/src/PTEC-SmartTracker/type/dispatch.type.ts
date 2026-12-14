/** บริษัทผู้รับเหมาที่จ่ายงานให้ได้ members = คนในบริษัทที่จะได้รับแจ้งเตือน */
export interface DispatchVender {
  venderCode: string;
  venderName: string;
  members: number;
}

export interface BranchOption {
  branchId: number;
  code: string;
  name: string;
  /** ชื่อปั๊มของสาขาที่ชื่อเป็นเลข เช่น "เพียว-ระยอง" */
  station: string | null;
  district: string | null;
  province: string | null;
}

export interface CreateJobOptions {
  branches: BranchOption[];
  jobTypes: { jobTypeId: number; name: string }[];
}

/** ฟอร์มแจ้งซ่อมของผู้ใช้สาขา: สาขาของตัวเอง + ค่าที่เติมให้ + ประเภทงานซ่อม */
export interface BranchForm {
  branch: BranchOption;
  info: BranchInfo;
  jobTypes: CreateJobOptions['jobTypes'];
}

/** ข้อมูลสาขาที่เติมให้ในฟอร์ม (แก้ได้ก่อนบันทึก) */
export interface BranchInfo {
  address: string | null;
  reporterName: string | null;
  reporterPhone: string | null;
}

export interface PriorityOption {
  policyId: number;
  name: string;
  slaHours: number | null;
}

/** ผลการสร้างงานจากเว็บ */
export interface CreatedJob {
  id: string;
  /** เลขงานหลัก (STK) */
  jobCode: string;
  refCode: string;
}
