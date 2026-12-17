import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trimToUndefined = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || undefined : value;

/** PATCH /jobs/:id/warranty — วันเริ่มนับประกัน server กำหนดเอง (วันส่งงาน) */
export class SaveWarrantyDto {
  @IsBoolean({ message: 'กรุณาเลือกว่ามีประกันหรือไม่' })
  hasWarranty!: boolean;

  /** วันสิ้นสุดประกัน YYYY-MM-DD (เฉพาะเมื่อมีประกัน) */
  @ValidateIf((o: SaveWarrantyDto) => o.hasWarranty)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'กรุณาระบุระยะเวลาประกัน' })
  endDate?: string;

  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
