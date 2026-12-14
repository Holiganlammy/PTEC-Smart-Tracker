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
import { CreateBranchJobDto } from '../dto/job-create.dto';
import { JwtAuthGuard } from '../guard/jwt-auth.guard';
import { Roles, RolesGuard } from '../guard/roles.guard';
import { RoleId } from '../model/role.model';
import { BranchService } from '../service/branch.service';
import { DispatchService } from '../service/dispatch.service';
import {
  MAX_FILE_BYTES,
  MAX_FILES_PER_REQUEST,
} from '../service/job-attatch.service';
import type { AuthedRequest } from '../type/auth.type';
import type { UploadedFileLike } from '../type/job-attatch.type';

/** ผู้ใช้สาขา: แจ้งซ่อมของสาขาตัวเอง — /branch/... */
@Controller('branch')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BranchController {
  constructor(
    private readonly branchService: BranchService,
    private readonly dispatchService: DispatchService,
  ) {}

  /** GET /branch/list — รายชื่อสาขาสำหรับหน้าลงทะเบียน/แก้ผู้ใช้ (ล็อกอินแล้ว ยังไม่ต้องลงทะเบียน) */
  @Get('list')
  list() {
    return this.branchService.listForStaff();
  }

  /** GET /branch/form — สาขาของฉัน + ค่าที่เติมให้ + ประเภทงานซ่อม */
  @Roles(RoleId.BRANCH)
  @Get('form')
  form(@Req() req: AuthedRequest) {
    return this.dispatchService.getBranchForm(req.currentUser!);
  }

  /** GET /branch/job-types/:id/priorities — ระดับความเร่งด่วน + SLA */
  @Roles(RoleId.BRANCH)
  @Get('job-types/:id/priorities')
  priorities(@Param('id', ParseIntPipe) id: number) {
    return this.dispatchService.listPriorities(id);
  }

  /** POST /branch/jobs (multipart) — แจ้งซ่อม เข้าคิวรอแอดมินเลือกผู้รับเหมา */
  @Roles(RoleId.BRANCH)
  @Post('jobs')
  @UseInterceptors(
    FilesInterceptor('files', MAX_FILES_PER_REQUEST, {
      limits: { fileSize: MAX_FILE_BYTES },
    }),
  )
  create(
    @Body() dto: CreateBranchJobDto,
    @UploadedFiles() files: UploadedFileLike[] | undefined,
    @Req() req: AuthedRequest,
  ) {
    return this.dispatchService.createByBranch(
      req.currentUser!,
      dto,
      files ?? [],
    );
  }
}
