import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { CreateJobDto } from '../dto/job-create.dto';
import { JwtAuthGuard } from '../guard/jwt-auth.guard';
import { Roles, RolesGuard } from '../guard/roles.guard';
import { RoleId } from '../model/role.model';
import { DispatchService } from '../service/dispatch.service';
import {
  MAX_FILE_BYTES,
  MAX_FILES_PER_REQUEST,
} from '../service/job-attatch.service';
import type { AuthedRequest } from '../type/auth.type';
import type { UploadedFileLike } from '../type/job-attatch.type';

/** แอดมินจ่ายงาน / สร้างงานซ่อมเอง — /dispatch/... */
@Controller('dispatch')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleId.ADMIN)
export class DispatchController {
  constructor(private readonly dispatchService: DispatchService) {}

  /** GET /dispatch/venders — บริษัทที่จ่ายงานให้ได้ พร้อมจำนวนคนที่ลงทะเบียนแล้ว */
  @Get('venders')
  venders() {
    return this.dispatchService.listVenders();
  }

  /** GET /dispatch/options — สาขาและประเภทงานซ่อมของ OPS */
  @Get('options')
  options() {
    return this.dispatchService.getOptions();
  }

  /** GET /dispatch/branches/:id — ที่อยู่ + ผู้จัดการสาขา */
  @Get('branches/:id')
  branch(@Param('id', ParseIntPipe) id: number) {
    return this.dispatchService.getBranch(id);
  }

  /** GET /dispatch/job-types/:id/priorities — ระดับความเร่งด่วน + SLA */
  @Get('job-types/:id/priorities')
  priorities(@Param('id', ParseIntPipe) id: number) {
    return this.dispatchService.listPriorities(id);
  }

  /** POST /dispatch/jobs (multipart) — สร้างงานซ่อมและจ่ายให้ผู้รับเหมา */
  @Post('jobs')
  @UseInterceptors(
    FilesInterceptor('files', MAX_FILES_PER_REQUEST, {
      limits: { fileSize: MAX_FILE_BYTES },
    }),
  )
  create(
    @Body() dto: CreateJobDto,
    @UploadedFiles() files: UploadedFileLike[] | undefined,
    @Req() req: AuthedRequest,
  ) {
    return this.dispatchService.createJob(req.currentUser!, dto, files ?? []);
  }
}
