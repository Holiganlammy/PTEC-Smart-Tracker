import {
  Body,
  Controller,
  Get,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../guard/jwt-auth.guard';
import { Roles, RolesGuard } from '../guard/roles.guard';
import { RoleId } from '../model/role.model';
import { LineNotifyService } from '../service/line-notify.service';
import type { AuthedRequest } from '../type/auth.type';

class SendSamplesDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  jobId!: number;

  /** ชนิดการ์ดที่จะส่ง (ไม่ใส่ = ทุกแบบ) เช่น ["new_job", "sub:delivered", "reg_approved"] */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  kinds?: string[];
}

/** แจ้งเตือน LINE (แอดมิน) — ดูการ์ดตัวอย่าง / ส่งเข้า LINE ตัวเอง / ดูสถานะคิว */
@Controller('notify')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleId.ADMIN)
export class LineNotifyController {
  constructor(private readonly notify: LineNotifyService) {}

  /** GET /notify/samples?jobId=33 → การ์ดทุกแบบจากข้อมูลงานนี้ (message.contents วางใน Flex Simulator ได้) */
  @Get('samples')
  samples(
    @Query('jobId', ParseIntPipe) jobId: number,
    @Req() req: AuthedRequest,
  ) {
    return this.notify.samples(String(jobId), req.currentUser!);
  }

  /** POST /notify/samples/send { jobId, kinds? } → ใส่คิวส่งการ์ดตัวอย่างเข้า LINE ของแอดมินเอง */
  @Post('samples/send')
  sendSamples(@Body() dto: SendSamplesDto, @Req() req: AuthedRequest) {
    return this.notify.sendSamples(
      String(dto.jobId),
      req.currentUser!,
      dto.kinds,
    );
  }

  /** GET /notify/status → ตั้ง token แล้วไหม + จำนวนในคิวแต่ละสถานะ + รายการที่ส่งไม่ผ่านล่าสุด */
  @Get('status')
  status() {
    return this.notify.status();
  }
}
