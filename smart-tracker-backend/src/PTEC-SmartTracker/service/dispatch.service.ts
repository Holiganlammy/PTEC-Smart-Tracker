import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { OPS_CONNECTION } from '../../database/database.module';
import type { CreateBranchJobDto, CreateJobDto } from '../dto/job-create.dto';
import { Job } from '../model/job.model';
import { JobLog, JobLogAction } from '../model/job-log.model';
import { JobStatusId } from '../model/job-status.model';
import { RoleId } from '../model/role.model';
import { User } from '../model/user.model';
import type {
  BranchForm,
  BranchInfo,
  BranchOption,
  CreatedJob,
  CreateJobOptions,
  DispatchVender,
  PriorityOption,
} from '../type/dispatch.type';
import type { UploadedFileLike } from '../type/job-attatch.type';
import type { JobLogChanges } from '../type/job-log.type';
import { BranchService } from './branch.service';
import { DISPATCH_VENDER_CODE, REPAIR_JOB_TYPE_WHERE } from './dispatch-rules';
import { JobAttatchService, type StagedFile } from './job-attatch.service';
import { VenderService } from './vender.service';

interface BranchRow {
  code: string | null;
  name: string | null;
  address: string | null;
  reporterName: string | null;
  reporterPhone: string | null;
}

/** ตัดขึ้นบรรทัด/แท็บที่ติดมากับข้อมูล OPS ว่าง = null */
const clean = (v: string | null | undefined): string | null =>
  v?.replace(/\s+/g, ' ').trim() || null;

const fullName = (u: User): string | null =>
  [u.firstName, u.lastName].filter(Boolean).join(' ') || null;

/** สร้างงานซ่อมจากเว็บ (สาขาแจ้งเอง / แอดมินสร้างแทน) และข้อมูลที่ใช้ในฟอร์ม (อ่านจาก OPS) */
@Injectable()
export class DispatchService {
  /** true = ออกเลข STK จริงจาก OPS (ตั้ง STK_SOURCE=ops ตอนใช้งานจริง) */
  private readonly useOpsStk: boolean;

  constructor(
    @InjectRepository(Job) private readonly jobs: Repository<Job>,
    @InjectDataSource(OPS_CONNECTION) private readonly ops: DataSource,
    private readonly venderService: VenderService,
    private readonly attatchService: JobAttatchService,
    private readonly branchService: BranchService,
    config: ConfigService,
  ) {
    this.useOpsStk =
      config.get<string>('STK_SOURCE')?.trim().toLowerCase() === 'ops';
    if (!this.useOpsStk) {
      new Logger(DispatchService.name).warn(
        'งานที่สร้างจากเว็บใช้เลขทดสอบ STKT (ใช้งานจริงให้ตั้ง STK_SOURCE=ops)',
      );
    }
  }

  /** บริษัทที่จ่ายงานให้ได้ (ไม่รวม SCT ซึ่งเป็นแค่ทางเข้าของงาน) บริษัทที่มีคนลงทะเบียนแล้วขึ้นก่อน */
  async listVenders(): Promise<DispatchVender[]> {
    const [venders, counts] = await Promise.all([
      this.venderService.getVenders(),
      // นับเฉพาะคนที่จะได้รับการ์ด "งานใหม่" (ดู LineNotifyService.companyMembers)
      this.jobs.query<{ venderCode: string; members: number }[]>(
        `SELECT vender_code AS venderCode, COUNT(*) AS members
           FROM dbo.Users
          WHERE status = 'approved' AND active = 1 AND vender_code IS NOT NULL
            AND role_id IN (@0, @1)
          GROUP BY vender_code`,
        [RoleId.CONTRACTOR, RoleId.HEAD],
      ),
    ]);
    const membersOf = new Map(
      counts.map((c) => [c.venderCode, Number(c.members)]),
    );
    return venders
      .filter((v) => v.venderCode !== DISPATCH_VENDER_CODE)
      .map((v) => ({ ...v, members: membersOf.get(v.venderCode) ?? 0 }))
      .sort((a, b) => Number(b.members > 0) - Number(a.members > 0));
  }

  async getOptions(): Promise<CreateJobOptions> {
    const [branches, jobTypes] = await Promise.all([
      this.branchService.list(),
      this.listRepairTypes(),
    ]);
    return { branches, jobTypes };
  }

  private listRepairTypes(): Promise<CreateJobOptions['jobTypes']> {
    return this.ops.query<CreateJobOptions['jobTypes']>(
      `SELECT JobTypeID AS jobTypeId, LTRIM(RTRIM(Name)) AS name
         FROM dbo.JobType
        WHERE ${REPAIR_JOB_TYPE_WHERE} AND Name IS NOT NULL
        ORDER BY JobTypeID`,
    );
  }

  /** สาขาของผู้ใช้ role สาขา (ไม่รับรหัสสาขาจากหน้าเว็บ) */
  private async ownBranch(user: User): Promise<BranchOption> {
    const code = await this.branchService.requireCodeOfUser(user.id);
    const branch = await this.branchService.findByCode(code);
    if (!branch) {
      throw new BadRequestException(
        'ไม่พบสาขาของบัญชีนี้ใน OPS กรุณาติดต่อผู้ดูแลระบบ',
      );
    }
    return branch;
  }

  /** ฟอร์มแจ้งซ่อมของสาขา: ผู้แจ้ง = คนที่ล็อกอินอยู่ ที่อยู่ = ของสาขา (แก้ได้) */
  async getBranchForm(user: User): Promise<BranchForm> {
    const branch = await this.ownBranch(user);
    const [info, jobTypes] = await Promise.all([
      this.getBranch(branch.branchId),
      this.listRepairTypes(),
    ]);
    return {
      branch,
      info: {
        address: info.address,
        reporterName: fullName(user),
        reporterPhone: user.phoneNumber,
      },
      jobTypes,
    };
  }

  async getBranch(branchId: number): Promise<BranchInfo> {
    const row = await this.findBranch(branchId);
    return {
      address: clean(row.address),
      reporterName: clean(row.reporterName),
      reporterPhone: clean(row.reporterPhone),
    };
  }

  /** ที่อยู่ + ผู้จัดการสาขา (แบบเดียวกับที่ SP ส่งงานของ OPS คัดลอกมา) */
  private async findBranch(branchId: number): Promise<BranchRow> {
    const [row] = await this.ops.query<BranchRow[]>(
      `SELECT LTRIM(RTRIM(br.Code)) AS code, LTRIM(RTRIM(br.Name)) AS name,
              LEFT(CAST(PTEC_USERSRIGHT.dbo.ufn_branch_address(br.BranchID) AS nvarchar(max)), 500) AS address,
              bm.manager AS reporterName, bm.mobile AS reporterPhone
         FROM PTEC_USERSRIGHT.dbo.Branch br
        OUTER APPLY (SELECT TOP 1 manager, mobile FROM PTEC_USERSRIGHT.dbo.Branch_Manager
                      WHERE BranchID = br.BranchID AND active = 1 ORDER BY Managerid) bm
        WHERE br.BranchID = @0`,
      [branchId],
    );
    if (!row) throw new BadRequestException('ไม่พบสาขานี้');
    return row;
  }

  /** ระดับความเร่งด่วนของประเภทงาน (PolicyLevel) ประเภทที่ไม่มีของตัวเองใช้ระดับกลาง (JobTypeID = 0) */
  async listPriorities(jobTypeId: number): Promise<PriorityOption[]> {
    const rows = await this.ops.query<
      {
        policyId: number;
        policy: string | null;
        effect: string | null;
        within: number | null;
        unit: string | null;
        jobTypeId: number;
      }[]
    >(
      `SELECT PolicyID AS policyId, Policy AS policy, Effect AS effect,
              Within AS [within], UnitTime AS unit, JobTypeID AS jobTypeId
         FROM dbo.PolicyLevel
        WHERE Actived = 1 AND JobTypeID IN (0, @0)
        ORDER BY PolicyID`,
      [jobTypeId],
    );
    const own = rows.filter((r) => Number(r.jobTypeId) === jobTypeId);
    const options = (own.length ? own : rows).map((r) => {
      const effect = clean(r.effect);
      const unit = clean(r.unit);
      const within = r.within === null ? null : Number(r.within);
      return {
        policyId: Number(r.policyId),
        name: [clean(r.policy), effect === 'SYSTEM' ? null : effect]
          .filter(Boolean)
          .join(' · ')
          .slice(0, 100),
        slaHours:
          within === null
            ? null
            : unit === 'ชั่วโมง'
              ? within
              : unit === 'วัน'
                ? within * 24
                : null,
      };
    });
    // ด่วนสุดขึ้นก่อน (เรียงจากชั่วโมงที่แปลงแล้ว เพราะใน OPS ปนหน่วยวัน/ชั่วโมง)
    return options.sort(
      (a, b) => (a.slaHours ?? Infinity) - (b.slaHours ?? Infinity),
    );
  }

  /** แอดมินสร้างแทนสาขาและจ่ายให้ผู้รับเหมาทันที (สถานะ "แจ้งงาน") */
  async createJob(
    admin: User,
    dto: CreateJobDto,
    files: UploadedFileLike[],
  ): Promise<CreatedJob> {
    if (
      dto.venderCode === DISPATCH_VENDER_CODE ||
      !(await this.venderService.exists(dto.venderCode))
    ) {
      throw new BadRequestException('เลือกผู้รับเหมาไม่ถูกต้อง');
    }
    return this.insertJob(admin, dto, files, {
      branchId: dto.branchId,
      venderCode: dto.venderCode,
      statusId: JobStatusId.NEW,
    });
  }

  /** สาขาแจ้งซ่อม: เข้าคิว "รอจ่ายงาน" (ถือรหัส SCT เหมือนงานจาก OPS) ให้แอดมินเลือกผู้รับเหมา */
  async createByBranch(
    user: User,
    dto: CreateBranchJobDto,
    files: UploadedFileLike[],
  ): Promise<CreatedJob> {
    const branch = await this.ownBranch(user);
    return this.insertJob(user, dto, files, {
      branchId: branch.branchId,
      venderCode: DISPATCH_VENDER_CODE,
      statusId: JobStatusId.PENDING_REVIEW,
    });
  }

  /** เลขงานหลักของงานจากเว็บ: เลขจริงเมื่อ STK_SOURCE=ops นอกนั้นเป็นเลขทดสอบ */
  private async nextStk(em: EntityManager): Promise<string> {
    // ให้งานจากเว็บออกเลขทีละงาน (ล็อกจนบันทึกเสร็จ) RunningNo ของ OPS อ่านเลขแล้วค่อยบวกโดยไม่ล็อกเอง
    await em.query(
      `DECLARE @r int;
       EXEC @r = sp_getapplock @Resource = 'job_code_stk', @LockMode = 'Exclusive',
                               @LockOwner = 'Transaction', @LockTimeout = 10000;
       IF @r < 0 THROW 50000, 'job_code_stk lock timeout', 1;`,
    );
    return this.useOpsStk ? this.nextOpsStk(em) : this.nextTestStk(em);
  }

  /** เลขทดสอบ STKT + ปีเดือน + 5 หลัก นับจากงานในระบบเรา ไม่แตะตัวนับของ OPS */
  private async nextTestStk(em: EntityManager): Promise<string> {
    const [{ prefix }] = await em.query<{ prefix: string }[]>(
      `SELECT 'STKT' + CONVERT(varchar(4), SYSDATETIME(), 12) AS prefix`,
    );
    const [{ last }] = await em.query<{ last: string | null }[]>(
      `SELECT MAX(job_code) AS last FROM dbo.Jobs
        WHERE job_code LIKE @0 AND parent_job_id IS NULL`,
      [`${prefix}%`],
    );
    const next = last ? Number(last.slice(prefix.length)) + 1 : 1;
    return `${prefix}${String(next).padStart(5, '0')}`;
  }

  /**
   * เลข STK จริง ใช้ตัวนับเดียวกับ OPS (store RunningNo) เลขจะได้ไม่ชนกับงานที่ OPS ออกเอง
   * เป็นจุดเดียวที่เขียนลงฐาน OPS: ตัวนับเลขขยับ 1
   */
  private async nextOpsStk(em: EntityManager): Promise<string> {
    // เลขที่มีในระบบเราแล้ว → ขอเลขถัดไป
    for (let i = 0; i < 5; i++) {
      const [row] = await this.ops.query<{ docno: string | null }[]>(
        `DECLARE @docno varchar(30), @now datetime = GETDATE();
         EXEC dbo.RunningNo 'STK', @now, @docno OUTPUT;
         SELECT @docno AS docno;`,
      );
      const code = row?.docno?.trim();
      if (!code) break;
      if (!(await em.existsBy(Job, { jobCode: code }))) return code;
    }
    throw new InternalServerErrorException(
      'ออกเลขงาน STK ไม่สำเร็จ กรุณาลองใหม่',
    );
  }

  /** เลข Ref ของงานจากเว็บ: ตัวย่อ + เลขรันของเราเอง (docs/sql/25) อยู่ใน transaction เดียวกับการสร้างงาน */
  private async nextRef(em: EntityManager, prefix: string): Promise<string> {
    const [row] = await em.query<{ docno: string }[]>(
      `DECLARE @docno varchar(30);
       EXEC dbo.Ref_RunningNo @0, @docno OUTPUT;
       SELECT @docno AS docno;`,
      [prefix],
    );
    return row.docno;
  }

  /**
   * บันทึกงานซ่อมลงตารางของเรา ไม่ส่งงานกลับ OPS
   * ข้อมูลสาขา/ประเภทงาน/SLA อ่านจาก OPS ตามรหัส ไม่รับชื่อจากหน้าเว็บ
   */
  private async insertJob(
    actor: User,
    dto: CreateBranchJobDto,
    files: UploadedFileLike[],
    target: { branchId: number; venderCode: string; statusId: JobStatusId },
  ): Promise<CreatedJob> {
    const dispatched = target.statusId === JobStatusId.NEW;
    const [branch, [jobType], priorities] = await Promise.all([
      this.findBranch(target.branchId),
      this.ops.query<{ name: string }[]>(
        `SELECT LTRIM(RTRIM(Name)) AS name FROM dbo.JobType
          WHERE ${REPAIR_JOB_TYPE_WHERE} AND JobTypeID = @0`,
        [dto.jobTypeId],
      ),
      this.listPriorities(dto.jobTypeId),
    ]);
    if (!jobType) throw new BadRequestException('ประเภทงานนี้ไม่ใช่งานซ่อม');
    const priority = priorities.find((p) => p.policyId === dto.policyId);
    if (!priority && priorities.length > 0) {
      throw new BadRequestException('กรุณาเลือกความเร่งด่วน');
    }

    let staged: StagedFile[] = [];
    try {
      return await this.jobs.manager.transaction(async (em) => {
        // ออกเลข Ref ก่อน (ถ้างานบันทึกไม่สำเร็จ เลข Ref ย้อนกลับได้ ส่วน STK จะข้ามไป 1 เลข)
        const refCode = await this.nextRef(em, dto.refPrefix);
        const jobCode = await this.nextStk(em);

        const inserted = await em.insert(Job, {
          jobCode,
          refCode,
          venderCode: target.venderCode,
          branchCode: branch.code,
          branchName: branch.name,
          jobType: jobType.name,
          statusId: target.statusId,
          details: dto.details,
          brand: dto.brand ?? null,
          model: dto.model ?? null,
          requestedAt: () => 'SYSDATETIME()',
          reporterName: dto.reporterName ?? null,
          reporterPhone: dto.reporterPhone ?? null,
          address: dto.address ?? null,
          priorityName: priority?.name || null,
          slaHours: priority?.slaHours ?? null,
          keyedByName: fullName(actor),
          ...(dispatched
            ? { reviewedBy: actor.id, reviewedAt: () => 'SYSDATETIME()' }
            : {}),
        });
        const id = String((inserted.identifiers[0] as { id: string }).id);

        staged = await this.attatchService.stage(id, files);
        await this.attatchService.insertStaged(em, actor, id, 'report', staged);
        // ตัวแจ้งเตือนดูสถานะ: แจ้งงาน → การ์ด "งานใหม่" ให้บริษัท, รอตรวจ → การ์ด "รอจ่ายงาน" ให้แอดมิน
        await em.insert(JobLog, {
          jobId: id,
          action: JobLogAction.CREATED,
          toStatusId: target.statusId,
          actorId: actor.id,
          changes: dispatched
            ? JSON.stringify({
                venderCode: { from: null, to: target.venderCode },
              } satisfies JobLogChanges)
            : null,
        });
        return { id, jobCode, refCode };
      });
    } catch (err) {
      await this.attatchService.discard(staged);
      throw err;
    }
  }
}
