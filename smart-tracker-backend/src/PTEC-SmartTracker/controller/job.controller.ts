import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Post,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileFieldsInterceptor,
  FilesInterceptor,
} from '@nestjs/platform-express';
import { JwtAuthGuard } from '../guard/jwt-auth.guard';
import { Roles, RolesGuard } from '../guard/roles.guard';
import { AssignJobDto } from '../dto/job-assign.dto';
import { ReassignJobDto } from '../dto/job-reassign.dto';
import {
  ApproveJobDto,
  ReturnJobDto,
  UpdateJobDto,
} from '../dto/job-review.dto';
import { ListJobsQuery } from '../dto/job-query.dto';
import { ChangeJobStatusDto } from '../dto/job-status.dto';
import { CreateSubJobDto, InspectSubJobDto } from '../dto/job-sub.dto';
import { RateJobDto } from '../dto/job-rating.dto';
import { SaveWarrantyDto } from '../dto/job-warranty.dto';
import type { Response } from 'express';
import {
  fileResponseHeaders,
  MAX_FILE_BYTES,
  MAX_FILES_PER_REQUEST,
} from '../service/job-attatch.service';
import type { UploadedFileLike } from '../type/job-attatch.type';
import { RoleId } from '../model/role.model';
import { JobService } from '../service/job.service';
import { JobSubService } from '../service/job-sub.service';
import type { AuthedRequest } from '../type/auth.type';

/** ดูรายการ/รายละเอียดงานได้ — ผู้ใช้สาขาดูได้อย่างเดียว (endpoint อื่นใช้สิทธิ์ของ class ที่ไม่มีสาขา) */
const JOB_VIEWERS = [
  RoleId.CONTRACTOR,
  RoleId.HEAD,
  RoleId.SUB_CONTRACTOR,
  RoleId.ADMIN,
  RoleId.BRANCH,
];

/** endpoint ทั้งหมดที่เกี่ยวกับงาน — /jobs/... */
@Controller('jobs')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleId.CONTRACTOR, RoleId.HEAD, RoleId.SUB_CONTRACTOR, RoleId.ADMIN)
export class JobController {
  constructor(
    private readonly jobService: JobService,
    private readonly jobSubService: JobSubService,
  ) {}

  /** GET /jobs — งานของบริษัทผู้รับเหมาที่ผู้ใช้สังกัด (ผู้ใช้สาขา: งานของสาขา) */
  @Roles(...JOB_VIEWERS)
  @Get()
  list(@Req() req: AuthedRequest, @Query() query: ListJobsQuery) {
    return this.jobService.listForUser(req.currentUser!, query);
  }

  /** GET /jobs/filters → { statuses, branches } ตัวเลือกของตัวกรอง */
  @Roles(...JOB_VIEWERS)
  @Get('filters')
  filters(@Req() req: AuthedRequest, @Query('venderCode') venderCode?: string) {
    return this.jobService.getFilterOptions(req.currentUser!, venderCode);
  }

  /** PATCH /jobs/:id/assign  { assigneeId | null } — มอบหมายงานให้ผู้รับเหมาช่วง */
  @Roles(RoleId.CONTRACTOR, RoleId.HEAD)
  @Patch(':id/assign')
  assign(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignJobDto,
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.assign(
      req.currentUser!,
      String(id),
      dto.assigneeId ?? null,
    );
  }

  /**
   * POST /jobs/:id/status (multipart) — ผู้รับเหมาเปลี่ยนสถานะงาน พร้อมแนบรูป
   * action: accept | start | wait_parts | resume | deliver  (ดู ChangeJobStatusDto)
   * คืนรายละเอียดงานล่าสุด (รูปแบบเดียวกับ GET /jobs/:id)
   */
  @Roles(RoleId.CONTRACTOR, RoleId.HEAD, RoleId.SUB_CONTRACTOR)
  @Post(':id/status')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'files', maxCount: 10 },
        { name: 'beforeFiles', maxCount: 10 },
      ],
      { limits: { fileSize: MAX_FILE_BYTES } },
    ),
  )
  changeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeJobStatusDto,
    @UploadedFiles()
    upload: { files?: UploadedFileLike[]; beforeFiles?: UploadedFileLike[] },
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.changeStatus(
      req.currentUser!,
      String(id),
      dto,
      upload ?? {},
    );
  }

  // ───────── งานย่อย: ผู้รับเหมาหลักมอบหมายงานต่อให้บริษัทรายย่อย ─────────

  /**
   * POST /jobs/:id/subjobs (multipart) { venderCode, scope, dueDate, note?, files[] }
   * มอบหมายงานย่อยให้บริษัทอื่น — คืนรายละเอียดงานแม่ล่าสุด
   */
  @Roles(RoleId.CONTRACTOR, RoleId.HEAD, RoleId.ADMIN)
  @Post(':id/subjobs')
  @UseInterceptors(
    FilesInterceptor('files', MAX_FILES_PER_REQUEST, {
      limits: { fileSize: MAX_FILE_BYTES },
    }),
  )
  addSubJob(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateSubJobDto,
    @UploadedFiles() files: UploadedFileLike[],
    @Req() req: AuthedRequest,
  ) {
    return this.jobSubService.create(
      req.currentUser!,
      String(id),
      dto,
      files ?? [],
    );
  }

  /** GET /jobs/:id/subjobs/:subId — ประวัติงานย่อยโดยละเอียด (ขั้นตอน + รูป) ให้ฝั่งงานแม่ดู อ่านอย่างเดียว */
  @Get(':id/subjobs/:subId')
  getSubJobHistory(
    @Param('id', ParseIntPipe) id: number,
    @Param('subId', ParseIntPipe) subId: number,
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.getSubJobHistory(
      req.currentUser!,
      String(id),
      String(subId),
    );
  }

  /** GET /jobs/:id/subjobs/:subId/attachments/:attId/file — รูปของงานย่อย (ต้องแนบ Authorization) */
  @Get(':id/subjobs/:subId/attachments/:attId/file')
  async subJobFile(
    @Param('id', ParseIntPipe) id: number,
    @Param('subId', ParseIntPipe) subId: number,
    @Param('attId', ParseIntPipe) attId: number,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { file, mime } = await this.jobService.openSubJobFile(
      req.currentUser!,
      String(id),
      String(subId),
      String(attId),
    );
    res.set(fileResponseHeaders(mime));
    return file;
  }

  /** PATCH /jobs/:id/subjobs/:subId/cancel — ยกเลิกงานย่อยที่ยังไม่มีใครรับ */
  @Roles(RoleId.CONTRACTOR, RoleId.HEAD, RoleId.ADMIN)
  @Patch(':id/subjobs/:subId/cancel')
  cancelSubJob(
    @Param('id', ParseIntPipe) id: number,
    @Param('subId', ParseIntPipe) subId: number,
    @Req() req: AuthedRequest,
  ) {
    return this.jobSubService.cancel(
      req.currentUser!,
      String(id),
      String(subId),
    );
  }

  /**
   * PATCH /jobs/:id/subjobs/:subId/inspect { result: approve | rework, note? }
   * ผู้รับเหมาหลัก (เจ้าของงานแม่ / หัวหน้า) หรือแอดมิน ตรวจรับ/ตีกลับงานย่อยที่ส่งมอบแล้ว — คืนรายละเอียดงานแม่ล่าสุด
   */
  @Roles(RoleId.CONTRACTOR, RoleId.HEAD, RoleId.ADMIN)
  @Patch(':id/subjobs/:subId/inspect')
  inspectSubJob(
    @Param('id', ParseIntPipe) id: number,
    @Param('subId', ParseIntPipe) subId: number,
    @Body() dto: InspectSubJobDto,
    @Req() req: AuthedRequest,
  ) {
    return this.jobSubService.inspect(
      req.currentUser!,
      String(id),
      String(subId),
      dto,
    );
  }

  // ───────── แอดมิน: คิวตรวจงานจาก OPS (เฉพาะ role admin) ─────────

  /** GET /jobs/review?q=&page= — งานที่รอแอดมินตรวจ */
  @Roles(RoleId.ADMIN)
  @Get('review')
  reviewList(@Query() query: ListJobsQuery) {
    return this.jobService.listPendingReview(query);
  }

  /** GET /jobs/types → [{ jobTypeId, name }] ประเภทงานของ OPS ที่ยังใช้งาน */
  @Roles(RoleId.ADMIN)
  @Get('types')
  jobTypes() {
    return this.jobService.listJobTypes();
  }

  /** GET /jobs/review/count → { pending } */
  @Roles(RoleId.ADMIN)
  @Get('review/count')
  reviewCount() {
    return this.jobService.countPendingReview();
  }

  /** GET /jobs/rejected?q=&page= — งานที่บริษัทปฏิเสธ รอแอดมินจ่ายให้บริษัทอื่น */
  @Roles(RoleId.ADMIN)
  @Get('rejected')
  rejectedList(@Query() query: ListJobsQuery) {
    return this.jobService.listRejected(query);
  }

  /** PATCH /jobs/:id/reassign  { venderCode, note? } — แอดมินย้ายงานไปให้บริษัทอื่น (งานกลับเป็น "แจ้งงาน" ของบริษัทใหม่) */
  @Roles(RoleId.ADMIN)
  @Patch(':id/reassign')
  reassign(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReassignJobDto,
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.reassign(req.currentUser!.id, String(id), dto);
  }

  /** PATCH /jobs/:id  { jobType, branchName, details, brand, model } — แก้ข้อมูลงานที่รอตรวจ */
  @Roles(RoleId.ADMIN)
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateJobDto,
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.updateDetails(String(id), req.currentUser!.id, dto);
  }

  /** PATCH /jobs/:id/approve  { venderCode? } — จ่ายงานให้ผู้รับเหมา */
  @Roles(RoleId.ADMIN)
  @Patch(':id/approve')
  approve(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApproveJobDto,
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.approve(
      String(id),
      req.currentUser!.id,
      dto.venderCode,
    );
  }

  /** PATCH /jobs/:id/return  { note } — ตีกลับ */
  @Roles(RoleId.ADMIN)
  @Patch(':id/return')
  returnJob(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReturnJobDto,
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.returnJob(String(id), req.currentUser!.id, dto.note);
  }

  /**
   * PATCH /jobs/:id/warranty { hasWarranty, endDate?, note? } — ประกันงานซ่อมของงานที่ส่งมอบแล้ว
   * ครั้งแรกบันทึกแล้วงานเป็น "ปิดงาน" คืนรายละเอียดงานล่าสุด
   */
  @Roles(RoleId.HEAD, RoleId.ADMIN)
  @Patch(':id/warranty')
  saveWarranty(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SaveWarrantyDto,
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.saveWarranty(req.currentUser!, String(id), dto);
  }

  /**
   * POST /jobs/:id/rating { part, scores[5], comment? } — ประเมินผลงานผู้รับเหมาหลังปิดงาน ส่วนละครั้ง
   * แอดมินประเมินส่วน operation, ผู้ใช้สาขาของงานประเมินส่วน branch — คืนรายละเอียดงานล่าสุด
   */
  @Roles(RoleId.ADMIN, RoleId.BRANCH)
  @Post(':id/rating')
  rateJob(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RateJobDto,
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.rateJob(req.currentUser!, String(id), dto);
  }

  /** GET /jobs/:id/part-suggestions —ชื่ออะไหล่ที่บริษัทของงานเคยใช้ (Auto Complete หน้าส่งงานซ่อม) */
  @Roles(RoleId.CONTRACTOR, RoleId.HEAD, RoleId.SUB_CONTRACTOR)
  @Get(':id/part-suggestions')
  partSuggestions(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthedRequest,
  ) {
    return this.jobService.listPartSuggestions(req.currentUser!, String(id));
  }

  /** GET /jobs/:id — รายละเอียดงาน (ต้องประกาศท้ายสุด ไม่ให้ชนกับ /jobs/review, /jobs/types ฯลฯ) */
  @Roles(...JOB_VIEWERS)
  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number, @Req() req: AuthedRequest) {
    return this.jobService.getDetail(req.currentUser!, String(id));
  }
}
