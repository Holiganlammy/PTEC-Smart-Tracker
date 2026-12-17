/** ชนิดไฟล์แนบ (ตรงกับ Jobs_Attatch.kind) ผูกกับขั้นตอนของงาน */
export type AttatchKind =
  | 'report' // รูปตอนแจ้งงาน (มาจาก OPS)
  | 'accepted' // ยืนยันรับงาน
  | 'progress' // กำลังดำเนินงาน
  | 'completed' // ส่งงาน
  | 'document';

export type UploadKind = 'accepted' | 'progress' | 'completed';

export interface JobAttatchItem {
  id: string;
  source: 'ops' | 'strack';
  kind: AttatchKind;
  originalName: string | null;
  mimeType: string | null;
  isImage: boolean;
  sizeBytes: number | null;
  uploadedByName: string | null;
  createdAt: string;
  canDelete: boolean;
}

export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}
