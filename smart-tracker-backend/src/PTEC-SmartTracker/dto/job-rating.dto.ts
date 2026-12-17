import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { RATING_PARTS, RATING_TOPICS } from '../type/job-rating.type';
import type { RatingPart } from '../type/job-rating.type';

const trimToUndefined = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || undefined : value;

/** POST /jobs/:id/rating — ส่วนที่ประเมินดูจากบทบาทผู้ใช้ แต่ให้หน้าเว็บส่งมายืนยันกันกดผิดแท็บ */
export class RateJobDto {
  @IsIn(RATING_PARTS, { message: 'ส่วนการประเมินไม่ถูกต้อง' })
  part!: RatingPart;

  @IsArray()
  @ArrayMinSize(RATING_TOPICS, { message: 'กรุณาให้คะแนนให้ครบทุกหัวข้อ' })
  @ArrayMaxSize(RATING_TOPICS, { message: 'กรุณาให้คะแนนให้ครบทุกหัวข้อ' })
  @IsInt({ each: true, message: 'คะแนนต้องเป็นจำนวนเต็ม 1-5' })
  @Min(1, { each: true, message: 'คะแนนต้องเป็นจำนวนเต็ม 1-5' })
  @Max(5, { each: true, message: 'คะแนนต้องเป็นจำนวนเต็ม 1-5' })
  scores!: number[];

  @Transform(trimToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}
