import { plainToInstance, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { JOB_ACTIONS, type JobAction } from '../type/job.type';

const trimToUndefined = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || undefined : value;

/** อะไหล่ 1 รายการที่ใช้ซ่อม (เพดานตัวเลขต้องตรงกับหน้าเว็บ components/jobs/parts-format.ts) */
export class JobPartDto {
  // ยุบช่องว่างซ้ำด้วย ให้ชื่อเดียวกันรวมเป็นรายการเดียวใน Auto Complete
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value,
  )
  @IsString({ message: 'กรุณากรอกชื่ออะไหล่' })
  @IsNotEmpty({ message: 'กรุณากรอกชื่ออะไหล่' })
  @MaxLength(200, { message: 'ชื่ออะไหล่ยาวเกิน 200 ตัวอักษร' })
  name!: string;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'จำนวนอะไหล่ต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง' },
  )
  @Min(0.01, { message: 'จำนวนอะไหล่ต้องมากกว่า 0' })
  @Max(9999, { message: 'จำนวนอะไหล่ต้องไม่เกิน 9,999' })
  quantity!: number;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'ราคาต่อหน่วยต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง' },
  )
  @Min(0, { message: 'ราคาต่อหน่วยต้องไม่ติดลบ' })
  @Max(9_999_999.99, { message: 'ราคาต่อหน่วยต้องไม่เกิน 9,999,999.99' })
  unitPrice!: number;
}

/** multipart ส่งได้แต่สตริง → parts เป็น JSON ของ array (แปลงไม่ได้ปล่อยค่าเดิมให้ IsArray ฟ้อง) */
const parseParts = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;
  try {
    const raw: unknown = JSON.parse(value);
    // สมาชิกต้องเป็น object ทุกตัว — array ซ้อนอย่าง [[]] หลุดผ่าน ValidateNested ได้
    return Array.isArray(raw) &&
      raw.every((p) => p !== null && typeof p === 'object' && !Array.isArray(p))
      ? plainToInstance(JobPartDto, raw as object[])
      : value;
  } catch {
    return value;
  }
};

/**
 * POST /jobs/:id/status (multipart/form-data)
 *   action      accept | start | wait_parts | resume | deliver
 *   note        หมายเหตุ (ไม่บังคับ)
 *   repairedAt  วันเวลาที่ซ่อมเสร็จ "YYYY-MM-DDTHH:mm" เวลาท้องถิ่นไม่มี timezone — บังคับเมื่อ deliver
 *   details     รายละเอียดการซ่อม — บังคับเมื่อ deliver
 *   parts       อะไหล่ที่ใช้ (เฉพาะ deliver ไม่บังคับ) JSON: [{ name, quantity, unitPrice }]
 *               ส่งมา = แทนรายการเดิมทั้งชุด ([] = ไม่ใช้อะไหล่), ไม่ส่ง = ไม่แตะรายการเดิม
 *   files[]       รูปของขั้นตอนนี้ (accept → ยืนยันรับงาน, start/wait_parts/resume → กำลังดำเนินงาน, deliver → หลังซ่อมเสร็จ)
 *   beforeFiles[] รูปก่อนซ่อม (เฉพาะ deliver เก็บเป็นรูปขั้นกำลังดำเนินงาน)
 */
export class ChangeJobStatusDto {
  @IsIn(JOB_ACTIONS)
  action!: JobAction;

  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  /** เวลาท้องถิ่นแบบไม่มี timezone เช่น 2026-11-19T10:30 (เหมือนเวลาอื่นในฐานข้อมูล) */
  @Transform(trimToUndefined)
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, {
    message: 'รูปแบบวันเวลาที่ซ่อมเสร็จไม่ถูกต้อง',
  })
  repairedAt?: string;

  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  details?: string;

  @Transform(parseParts)
  @IsOptional()
  @IsArray({ message: 'รายการอะไหล่ไม่ถูกต้อง' })
  @ArrayMaxSize(50, { message: 'ใส่อะไหล่ได้ไม่เกิน 50 รายการ' })
  @ValidateNested({ each: true, message: 'รายการอะไหล่ไม่ถูกต้อง' })
  parts?: JobPartDto[];
}
