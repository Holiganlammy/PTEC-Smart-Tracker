import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  NotEquals,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const trimUpper = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const trimToUndefined = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || undefined : value;

/** POST /branch/jobs (multipart/form-data) — สาขาแจ้งซ่อม (สาขามาจากบัญชีผู้ใช้) รูปส่งใน files[] */
export class CreateBranchJobDto {
  /** ตัวย่อของเลข Ref (ระบบต่อเลขรันให้) STK เป็นเลขงานหลัก จึงใช้ไม่ได้ */
  @Transform(trimUpper)
  @Matches(/^[A-Z]{3}$/, {
    message: 'รหัสอ้างอิงต้องเป็นตัวอักษรอังกฤษ 3 ตัว',
  })
  @NotEquals('STK', { message: 'ใช้ STK ไม่ได้ เพราะเป็นเลขงานหลัก' })
  refPrefix!: string;

  @Type(() => Number)
  @IsInt({ message: 'กรุณาเลือกประเภทงาน' })
  jobTypeId!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'ความเร่งด่วนไม่ถูกต้อง' })
  policyId?: number;

  @Transform(trim)
  @IsString({ message: 'กรุณากรอกรายละเอียดปัญหา' })
  @IsNotEmpty({ message: 'กรุณากรอกรายละเอียดปัญหา' })
  @MaxLength(2000)
  details!: string;

  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  brand?: string;

  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  model?: string;

  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reporterName?: string;

  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(30)
  reporterPhone?: string;

  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;
}

/** POST /dispatch/jobs — แอดมินสร้างแทนสาขา: เลือกสาขาเอง และจ่ายให้ผู้รับเหมาทันที */
export class CreateJobDto extends CreateBranchJobDto {
  @Type(() => Number)
  @IsInt({ message: 'กรุณาเลือกสาขา' })
  branchId!: number;

  @Transform(trim)
  @IsString({ message: 'กรุณาเลือกผู้รับเหมา' })
  @IsNotEmpty({ message: 'กรุณาเลือกผู้รับเหมา' })
  @MaxLength(30)
  venderCode!: string;
}
