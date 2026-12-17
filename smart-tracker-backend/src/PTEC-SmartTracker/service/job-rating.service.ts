import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { RateJobDto } from '../dto/job-rating.dto';
import { Job } from '../model/job.model';
import { JobStatusId } from '../model/job-status.model';
import type { User } from '../model/user.model';
import {
  RATING_PART_NO,
  RATING_PARTS,
  RATING_TOPICS,
} from '../type/job-rating.type';
import type {
  CompanyScore,
  JobRating,
  JobRatingBrief,
  JobRatingPart,
  RatingPart,
  ScoreFilter,
  ScoreItem,
} from '../type/job-rating.type';
import { VenderService } from './vender.service';

interface RatingRow {
  jobId: string;
  part: number;
  q1: number;
  q2: number;
  q3: number;
  q4: number;
  q5: number;
  comment: string | null;
  at: Date;
  byName: string | null;
}

type ScoreRow = RatingRow & {
  jobCode: string;
  opsJobCode: string | null;
  refCode: string | null;
  jobType: string | null;
  branchName: string | null;
};

const PART_OF_NO = new Map<number, RatingPart>(
  RATING_PARTS.map((p) => [RATING_PART_NO[p], p]),
);

const SCORE_COLUMNS = `r.job_id AS jobId, r.part, r.q1, r.q2, r.q3, r.q4, r.q5, r.comment,
       r.rated_at AS at,
       NULLIF(LTRIM(RTRIM(ISNULL(u.first_name, N'') + N' ' + ISNULL(u.last_name, N''))), N'') AS byName`;

const round2 = (n: number): number => Math.round(n * 100) / 100;

const mean = (values: number[]): number | null =>
  values.length === 0
    ? null
    : round2(values.reduce((s, v) => s + v, 0) / values.length);

const scoresOf = (r: RatingRow): number[] => [
  Number(r.q1),
  Number(r.q2),
  Number(r.q3),
  Number(r.q4),
  Number(r.q5),
];

const toPart = (r: RatingRow): JobRatingPart => {
  const scores = scoresOf(r);
  return {
    part: PART_OF_NO.get(Number(r.part))!,
    scores,
    average: mean(scores)!,
    comment: r.comment,
    byName: r.byName,
    at: new Date(r.at).toISOString(),
  };
};

/** สรุปจากส่วนที่ประเมินแล้ว (canRate ให้ JobService ใส่ตามสิทธิ์ผู้ใช้) */
const summarize = (parts: JobRatingPart[]): Omit<JobRating, 'canRate'> => ({
  parts,
  average: mean(parts.flatMap((p) => p.scores)),
  complete: parts.length === RATING_PARTS.length,
});

const PAGE_SIZE = 6;

/** ผลประเมินงาน (ตาราง Jobs_Ratings, docs/sql/27) — สิทธิ์ตรวจที่ JobService ก่อนเรียก */
@Injectable()
export class JobRatingService {
  constructor(
    @InjectRepository(Job) private readonly jobs: Repository<Job>,
    private readonly venderService: VenderService,
  ) {}

  async get(jobId: string): Promise<Omit<JobRating, 'canRate'>> {
    const rows = await this.jobs.query<RatingRow[]>(
      `SELECT ${SCORE_COLUMNS}
         FROM dbo.Jobs_Ratings r
         LEFT JOIN dbo.Users u ON u.id = r.rated_by
        WHERE r.job_id = @0
        ORDER BY r.part`,
      [jobId],
    );
    return summarize(rows.map(toPart));
  }

  /** ดาวของหลายงานในคิวรีเดียว (การ์ดในรายการงาน) — งานที่ไม่มีผลประเมินจะไม่อยู่ในผลลัพธ์ */
  async briefs(
    jobIds: string[],
  ): Promise<Map<string, Pick<JobRatingBrief, 'average' | 'parts'>>> {
    const out = new Map<string, Pick<JobRatingBrief, 'average' | 'parts'>>();
    if (jobIds.length === 0) return out;
    const rows = await this.jobs.query<
      { jobId: string; part: number; total: number }[]
    >(
      `SELECT job_id AS jobId, part, q1 + q2 + q3 + q4 + q5 AS total
         FROM dbo.Jobs_Ratings
        WHERE job_id IN (${jobIds.map((_, i) => `@${i}`).join(', ')})`,
      jobIds,
    );
    const byJob = new Map<string, { part: RatingPart; total: number }[]>();
    for (const r of rows) {
      const list = byJob.get(String(r.jobId)) ?? [];
      list.push({ part: PART_OF_NO.get(Number(r.part))!, total: r.total });
      byJob.set(String(r.jobId), list);
    }
    for (const [id, list] of byJob) {
      out.set(id, {
        average: round2(
          list.reduce((s, p) => s + Number(p.total), 0) /
            (list.length * RATING_TOPICS),
        ),
        parts: RATING_PARTS.filter((p) => list.some((x) => x.part === p)),
      });
    }
    return out;
  }

  /** บันทึกผลประเมินของส่วนหนึ่ง ส่วนละครั้งต่องาน (ส่งแล้วแก้ไม่ได้) */
  async save(
    user: User,
    jobId: string,
    part: RatingPart,
    dto: RateJobDto,
  ): Promise<void> {
    await this.jobs.manager.transaction(async (em) => {
      // ล็อกแถวงานก่อน กันสองคนกดพร้อมกัน
      const [job] = await em.query<{ statusId: number }[]>(
        `SELECT j.status_id AS statusId FROM dbo.Jobs j WITH (UPDLOCK, HOLDLOCK) WHERE j.id = @0`,
        [jobId],
      );
      if (Number(job?.statusId) !== Number(JobStatusId.COMPLETED)) {
        throw new ConflictException(
          'สถานะงานเปลี่ยนไปแล้ว กรุณารีเฟรชหน้าแล้วลองใหม่',
        );
      }
      const [done] = await em.query<{ x: number }[]>(
        `SELECT 1 AS x FROM dbo.Jobs_Ratings WHERE job_id = @0 AND part = @1`,
        [jobId, RATING_PART_NO[part]],
      );
      if (done) {
        throw new ConflictException('ส่วนนี้ถูกประเมินไปแล้ว แก้ไขไม่ได้');
      }
      const [q1, q2, q3, q4, q5] = dto.scores;
      await em.query(
        `INSERT INTO dbo.Jobs_Ratings (job_id, part, q1, q2, q3, q4, q5, comment, rated_by)
         VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8)`,
        [
          jobId,
          RATING_PART_NO[part],
          q1,
          q2,
          q3,
          q4,
          q5,
          dto.comment ?? null,
          user.id,
        ],
      );
    });
  }

  /**
   * หน้า "คะแนนของฉัน" ของบริษัท: นับเฉพาะงานหลักที่ประเมินครบ 2 ส่วน
   * คำนวณในหน่วยความจำจากผลประเมินของบริษัทเดียว (ปริมาณหลักร้อยถึงพันแถว) ไม่ต้องมี view/SP เพิ่ม
   */
  async companyScore(
    venderCode: string,
    filter: ScoreFilter,
    page: number,
  ): Promise<CompanyScore> {
    const [rows, waitingRows, names] = await Promise.all([
      this.jobs.query<ScoreRow[]>(
        `SELECT ${SCORE_COLUMNS},
                j.job_code AS jobCode, j.ops_job_code AS opsJobCode, j.ref_code AS refCode,
                j.job_type AS jobType, j.branch_name AS branchName
           FROM dbo.Jobs_Ratings r
           JOIN dbo.Jobs j ON j.id = r.job_id
           LEFT JOIN dbo.Users u ON u.id = r.rated_by
          WHERE j.vender_code = @0 AND j.parent_job_id IS NULL`,
        [venderCode],
      ),
      this.jobs.query<
        { jobCode: string; opsJobCode: string | null; refCode: string | null }[]
      >(
        `SELECT TOP 500 j.job_code AS jobCode, j.ops_job_code AS opsJobCode, j.ref_code AS refCode
           FROM dbo.Jobs j
          WHERE j.vender_code = @0 AND j.parent_job_id IS NULL AND j.status_id = @1
            AND (SELECT COUNT(*) FROM dbo.Jobs_Ratings r WHERE r.job_id = j.id) < @2
          ORDER BY j.requested_at DESC, j.id DESC`,
        [venderCode, JobStatusId.COMPLETED, RATING_PARTS.length],
      ),
      this.venderService.getNames([venderCode]),
    ]);

    // รวมแถวเป็นงานละก้อน เก็บเฉพาะงานที่ครบทั้ง 2 ส่วน
    const byJob = new Map<string, Map<RatingPart, ScoreRow>>();
    for (const r of rows) {
      const parts =
        byJob.get(String(r.jobId)) ?? new Map<RatingPart, ScoreRow>();
      parts.set(PART_OF_NO.get(Number(r.part))!, r);
      byJob.set(String(r.jobId), parts);
    }
    const all: ScoreItem[] = [];
    for (const [jobId, parts] of byJob) {
      const op = parts.get('operation');
      const br = parts.get('branch');
      if (!op || !br) continue;
      const operation = scoresOf(op);
      const branch = scoresOf(br);
      all.push({
        jobId,
        jobCode: op.jobCode,
        refCode: op.opsJobCode ?? op.refCode,
        jobType: op.jobType,
        branchName: op.branchName,
        average: mean([...operation, ...branch])!,
        operation,
        branch,
        branchByName: br.byName,
        operationComment: op.comment,
        branchComment: br.comment,
        at: new Date(
          Math.max(new Date(op.at).getTime(), new Date(br.at).getTime()),
        ).toISOString(),
      });
    }
    all.sort((a, b) => b.at.localeCompare(a.at));

    const topics = (pick: (i: ScoreItem) => number[]): number[] =>
      all.length === 0
        ? []
        : Array.from({ length: RATING_TOPICS }, (_, t) =>
            mean(all.map((i) => pick(i)[t]))!,
          );
    const distribution = [0, 0, 0, 0, 0];
    for (const i of all) {
      distribution[Math.min(5, Math.max(1, Math.round(i.average))) - 1] += 1;
    }

    const matched = all.filter((i) =>
      filter === 'high'
        ? i.average >= 4.5
        : filter === 'low'
          ? i.average < 4
          : true,
    );
    return {
      venderCode,
      venderName: names.get(venderCode) ?? null,
      jobs: all.length,
      average: mean(all.map((i) => i.average)),
      partAverages: {
        operation: mean(all.map((i) => mean(i.operation)!)),
        branch: mean(all.map((i) => mean(i.branch)!)),
      },
      topicAverages: {
        operation: topics((i) => i.operation),
        branch: topics((i) => i.branch),
      },
      distribution,
      waiting: {
        count: waitingRows.length,
        codes: waitingRows
          .slice(0, 3)
          .map((w) => w.opsJobCode ?? w.refCode ?? w.jobCode),
      },
      items: matched.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      total: matched.length,
      page,
      pageSize: PAGE_SIZE,
    };
  }
}
