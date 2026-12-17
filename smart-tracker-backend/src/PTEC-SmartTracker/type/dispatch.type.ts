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
  station: string | null;
  district: string | null;
  province: string | null;
}

export interface CreateJobOptions {
  branches: BranchOption[];
  jobTypes: { jobTypeId: number; name: string }[];
}

export interface BranchForm {
  branch: BranchOption;
  info: BranchInfo;
  jobTypes: CreateJobOptions['jobTypes'];
}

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

export interface CreatedJob {
  id: string;
  jobCode: string;
  refCode: string;
}
