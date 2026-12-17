import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { SaveWarrantyDto } from '../dto/job-warranty.dto';
import { Job } from '../model/job.model';
import { JobLog, JobLogAction } from '../model/job-log.model';
import { JobStatusId } from '../model/job-status.model';
import { RoleId } from '../model/role.model';
import type { User } from '../model/user.model';
import type { JobLogChanges } from '../type/job-log.type';
import type { JobWarranty } from '../type/job.type';

const MAX_YEARS = 10;

/** 'YYYY-MM-DD' → "1 ก.ค. 2570" */
const thaiDate = (d: string): string =>
  new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${d}T00:00:00Z`));

/** ประกันงานซ่อม (ตาราง Jobs_Warranty, docs/sql/26) — สิทธิ์ตรวจที่ JobService ก่อนเรียก */
@Injectable()
export class JobWarrantyService {
  constructor(@InjectRepository(Job) private readonly jobs: Repository<Job>) {}

  async get(jobId: string): Promise<JobWarranty | null> {
    const [row] = await this.jobs.query<
      (Omit<JobWarranty, 'hasWarranty' | 'at'> & {
        hasWarranty: boolean | number;
        at: Date;
      })[]
    >(
      `SELECT w.has_warranty AS hasWarranty,
              CONVERT(varchar(10), w.start_date, 23) AS startDate,
              CONVERT(varchar(10), w.end_date, 23) AS endDate,
              w.note,
              NULLIF(LTRIM(RTRIM(ISNULL(u.first_name, N'') + N' ' + ISNULL(u.last_name, N''))), N'') AS byName,
              ISNULL(w.updated_at, w.created_at) AS at
         FROM dbo.Jobs_Warranty w
         LEFT JOIN dbo.Users u ON u.id = ISNULL(w.updated_by, w.created_by)
        WHERE w.job_id = @0`,
      [jobId],
    );
    if (!row) return null;
    return {
      ...row,
      hasWarranty: Boolean(row.hasWarranty),
      at: new Date(row.at).toISOString(),
    };
  }

  /** บันทึกประกัน + ปิดงาน (ส่งมอบ → ปิดงาน) ในทรานแซกชันเดียว งานที่ปิดแล้วแก้ได้เฉพาะแอดมิน */
  async save(user: User, jobId: string, dto: SaveWarrantyDto): Promise<void> {
    await this.jobs.manager.transaction(async (em) => {
      // ล็อกแถวงานก่อน กันสองคนกดพร้อมกัน
      const [job] = await em.query<{ statusId: number; startDate: string }[]>(
        `SELECT j.status_id AS statusId,
                CONVERT(varchar(10), COALESCE(
                  (SELECT MAX(l.created_at) FROM dbo.Jobs_Logs l WHERE l.job_id = j.id AND l.action = 'delivered'),
                  j.repaired_at, SYSDATETIME()), 23) AS startDate
           FROM dbo.Jobs j WITH (UPDLOCK, HOLDLOCK) WHERE j.id = @0`,
        [jobId],
      );
      const statusId = Number(job?.statusId);
      const closing = statusId === Number(JobStatusId.DELIVERED);
      const editing =
        statusId === Number(JobStatusId.COMPLETED) &&
        Number(user.roleId) === Number(RoleId.ADMIN);
      if (!closing && !editing) {
        throw new ConflictException(
          'สถานะงานเปลี่ยนไปแล้ว กรุณารีเฟรชหน้าแล้วลองใหม่',
        );
      }

      const endDate = dto.hasWarranty ? dto.endDate! : null;
      if (endDate) this.assertEndDate(job.startDate, endDate);
      const note = dto.note ?? null;

      const [old] = await em.query<
        { hasWarranty: boolean; endDate: string | null }[]
      >(
        `SELECT has_warranty AS hasWarranty, CONVERT(varchar(10), end_date, 23) AS endDate
           FROM dbo.Jobs_Warranty WHERE job_id = @0`,
        [jobId],
      );
      await em.query(
        old
          ? `UPDATE dbo.Jobs_Warranty
                SET has_warranty = @1, start_date = @2, end_date = @3, note = @4,
                    updated_by = @5, updated_at = SYSDATETIME()
              WHERE job_id = @0`
          : `INSERT INTO dbo.Jobs_Warranty (job_id, has_warranty, start_date, end_date, note, created_by)
             VALUES (@0, @1, @2, @3, @4, @5)`,
        [jobId, dto.hasWarranty, job.startDate, endDate, note, user.id],
      );

      if (closing) {
        await em.update(
          Job,
          { id: jobId },
          {
            statusId: JobStatusId.COMPLETED,
            updatedAt: () => 'SYSDATETIME()',
          },
        );
      }
      // ข้อความสรุปใน note ใช้แสดงในประวัติงานและการ์ด LINE
      await em.insert(JobLog, {
        jobId,
        action: JobLogAction.WARRANTY,
        fromStatusId: closing ? statusId : null,
        toStatusId: closing ? JobStatusId.COMPLETED : null,
        actorId: user.id,
        note: endDate ? `มีประกันถึง ${thaiDate(endDate)}` : 'ไม่มีประกัน',
        changes: JSON.stringify({
          warrantyEnd: { from: old?.endDate ?? null, to: endDate },
          warrantyNote: { from: null, to: note },
        } satisfies JobLogChanges),
      });
    });
  }

  private assertEndDate(startDate: string, endDate: string): void {
    const end = new Date(`${endDate}T00:00:00Z`);
    const limit = new Date(`${startDate}T00:00:00Z`);
    limit.setUTCFullYear(limit.getUTCFullYear() + MAX_YEARS);
    // วันที่ต้องมีจริง เช่น 31 ก.พ. ไม่ผ่าน
    if (
      Number.isNaN(end.getTime()) ||
      end.toISOString().slice(0, 10) !== endDate
    ) {
      throw new BadRequestException('วันสิ้นสุดประกันไม่ถูกต้อง');
    }
    if (endDate <= startDate || end > limit) {
      throw new BadRequestException(
        `วันสิ้นสุดประกันต้องอยู่หลังวันส่งงาน และไม่เกิน ${MAX_YEARS} ปี`,
      );
    }
  }
}
