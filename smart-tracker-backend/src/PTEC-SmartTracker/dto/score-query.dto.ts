import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const SCORE_FILTERS = ['all', 'high', 'low'] as const;

/** GET /scores */
export class ScoreQuery {
  /** high = เฉลี่ย 4.5 ขึ้นไป, low = ต่ำกว่า 4 */
  @IsOptional()
  @IsIn(SCORE_FILTERS)
  filter?: (typeof SCORE_FILTERS)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  /** เฉพาะแอดมิน: ดูคะแนนของบริษัทอื่น (ผู้ใช้ทั่วไปถูกบังคับเป็นบริษัทตัวเอง) */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  venderCode?: string;
}
