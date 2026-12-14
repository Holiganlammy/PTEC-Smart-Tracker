import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { EntityManager, Repository } from 'typeorm';
import { JobLogAction } from '../model/job-log.model';
import { JobStatusId } from '../model/job-status.model';
import { LineNotify } from '../model/line-notify.model';
import { RoleId } from '../model/role.model';
import type { User } from '../model/user.model';
import type { JobLogChanges } from '../type/job-log.type';
import type { FlexMessage } from './line-flex';
import {
  buildJobCard,
  buildUserCard,
  JOB_CARD_KINDS,
  USER_CARD_KINDS,
  type JobCardKind,
  type LinkFn,
  type NotifyEvent,
  type NotifyJob,
  type NotifyUser,
} from './line-notify-cards';
import { BranchService, branchDisplayName } from './branch.service';
import { LineMessagingService } from './line-messaging.service';
import { VenderService } from './vender.service';

/** แถวประวัติงานที่ตัวสร้างแจ้งเตือนอ่าน (เวลาเป็นข้อความบนนาฬิกา) */
interface LogRow {
  id: string;
  jobId: string;
  action: string;
  fromStatusId: number | null;
  toStatusId: number | null;
  actorId: string | null;
  actorName: string | null;
  note: string | null;
  changes: string | null;
  at: string | null;
  elapsedMin: number | null;
  ageMin: number;
}

interface JobRow extends NotifyJob {
  repairedAtRaw?: Date | null;
  parentVenderCode: string | null;
  assignedTo: string | null;
  /** นาทีตั้งแต่แจ้งงานถึงตอนนี้ (ใช้กับการ์ดตัวอย่าง) */
  ageMin: number | null;
  now: string;
}

interface Recipient {
  id: string;
  lineUserId: string;
}

/** แผนการส่ง: การ์ดชนิดนี้ ส่งถึงใครบ้าง (เรียงตามความสำคัญ คนเดียวได้การ์ดเดียวต่อเหตุการณ์) */
interface Plan {
  kind: JobCardKind;
  to: Recipient[];
  /** ส่งถึงคนที่ทำรายการเองด้วย (ปกติไม่ส่ง) — ใช้กับการ์ดเตือนความจำของคนรับงาน */
  includeActor?: boolean;
}

interface ClaimRow {
  id: string;
  lineUserId: string;
  payload: string;
  retryKey: string;
  attempts: number;
}

export interface NotifySample {
  kind: string;
  altText: string;
  message: FlexMessage;
}

const TICK_MS = 5_000;
const SCAN_BATCH = 50;
const SEND_BATCH = 20;
const MAX_ATTEMPTS = 5;
/** ลองส่งใหม่หลัง 1 นาที, 5 นาที, 15 นาที, 1 ชั่วโมง */
const BACKOFF_SECONDS = [60, 300, 900, 3600];
/** ข้ามเหตุการณ์ที่เก่ากว่านี้ (เช่น backend ปิดไปนาน) ไม่ส่งแจ้งเตือนย้อนหลังเป็นชุด */
const DEFAULT_MAX_AGE_MIN = 24 * 60;

const USER_COLS = 'u.id AS id, u.line_user_id AS lineUserId';
const ACTIVE_USER =
  "u.status = 'approved' AND u.active = 1 AND u.line_user_id <> ''";

/**
 * แจ้งเตือน LINE (Flex Message ผ่าน Messaging API)
 *
 * 1) ตัวสร้าง: อ่าน Jobs_Logs ต่อจากตำแหน่งล่าสุด (Line_Notify_State) → เลือกการ์ด + คนรับ → ใส่คิว Line_Notify
 *    ใช้ประวัติเป็นต้นทางเดียว จึงครอบทุกเหตุการณ์ รวมงานที่ SP ของ OPS สร้าง/ยกเลิก โดยไม่ต้องแก้ service เดิม
 *    คิว + ตำแหน่งบันทึกในทรานแซกชันเดียวกัน (ไม่ส่งซ้ำ ไม่ตกหล่น) — ลงทะเบียนผู้ใช้ใส่คิวตรงจาก UserService
 * 2) ตัวส่ง: หยิบคิวทีละชุด ส่ง push หา 1 คนต่อแถว ล้มเหลวลองใหม่ตาม BACKOFF_SECONDS
 *
 * ต้องรัน docs/sql/16 ก่อน / ตั้ง LINE_CHANNEL_ACCESS_TOKEN แล้วถึงจะส่งจริง (ก่อนนั้นข้อความรอในคิว)
 */
@Injectable()
export class LineNotifyService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LineNotifyService.name);
  private timer: NodeJS.Timeout | null = null;
  private stopped = false;
  private pausedUntil = 0;
  private readonly lastLogged = new Map<string, number>();

  constructor(
    @InjectRepository(LineNotify)
    private readonly notifies: Repository<LineNotify>,
    private readonly config: ConfigService,
    private readonly line: LineMessagingService,
    private readonly venderService: VenderService,
    private readonly branchService: BranchService,
  ) {}

  // ───────── วงรอบทำงานเบื้องหลัง ─────────

  onModuleInit() {
    if (this.config.get<string>('LINE_NOTIFY_WORKER') === 'false') {
      this.logger.log('ปิดตัวส่งแจ้งเตือน LINE (LINE_NOTIFY_WORKER=false)');
      return;
    }
    if (!this.line.token) {
      this.logger.warn(
        'ยังไม่ได้ตั้ง LINE_CHANNEL_ACCESS_TOKEN — แจ้งเตือนจะรอในคิวจนกว่าจะตั้ง',
      );
    }
    this.schedule(TICK_MS);
  }

  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private schedule(ms: number) {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick(), ms);
  }

  private async tick() {
    try {
      await this.scanLogs();
    } catch (e) {
      this.logThrottled('scan', 'สร้างแจ้งเตือนจากประวัติงานไม่สำเร็จ', e);
    }
    try {
      await this.sendPending();
    } catch (e) {
      this.logThrottled('send', 'ส่งแจ้งเตือน LINE ไม่สำเร็จ', e);
    }
    this.schedule(TICK_MS);
  }

  /** error เดิมซ้ำทุก 5 วินาที (เช่น ยังไม่ได้รัน SQL) — log ไม่เกิน 1 ครั้ง / 10 นาที */
  private logThrottled(key: string, message: string, e: unknown) {
    const detail = e instanceof Error ? e.message : String(e);
    const k = `${key}:${detail}`;
    const last = this.lastLogged.get(k) ?? 0;
    if (Date.now() - last < 10 * 60_000) return;
    this.lastLogged.set(k, Date.now());
    this.logger.error(`${message}: ${detail}`);
  }

  private get manager(): EntityManager {
    return this.notifies.manager;
  }

  /** path ในแอป → ลิงก์เปิดใน LINE MINI App เช่น https://liff.line.me/{liffId}/jobs/33 */
  private readonly link: LinkFn = (path) => {
    const base = (this.config.get<string>('LINE_APP_URL') ?? '')
      .trim()
      .replace(/\/+$/, '');
    return `${base || 'https://line.me'}${path}`;
  };

  // ───────── 1) ตัวสร้าง: Jobs_Logs → คิว ─────────

  private async scanLogs(): Promise<void> {
    const maxAge = Number(
      this.config.get('LINE_NOTIFY_MAX_AGE_MIN') ?? DEFAULT_MAX_AGE_MIN,
    );

    await this.manager.transaction(async (em) => {
      // ล็อกแถวตำแหน่ง: backend หลายตัวที่ใช้ฐานเดียวกันจะไม่สร้างแจ้งเตือนซ้ำ
      const [state] = await em.query<{ lastId: string }[]>(
        `SELECT last_log_id AS lastId FROM dbo.Line_Notify_State WITH (UPDLOCK, HOLDLOCK)
         WHERE name = 'jobs_logs'`,
      );
      if (!state) {
        await em.query(
          `INSERT INTO dbo.Line_Notify_State (name, last_log_id)
           SELECT 'jobs_logs', ISNULL(MAX(id), 0) FROM dbo.Jobs_Logs`,
        );
        return;
      }

      const logs = await em.query<LogRow[]>(
        `SELECT TOP (${SCAN_BATCH})
           l.id, l.job_id AS jobId, l.action,
           l.from_status_id AS fromStatusId, l.to_status_id AS toStatusId,
           l.actor_id AS actorId,
           LTRIM(RTRIM(CONCAT(u.first_name, ' ', u.last_name))) AS actorName,
           l.note, l.changes,
           CONVERT(varchar(16), l.created_at, 120) AS at,
           DATEDIFF(minute, COALESCE(j.ops_requested_at, j.requested_at), l.created_at) AS elapsedMin,
           DATEDIFF(minute, l.created_at, SYSDATETIME()) AS ageMin
         FROM dbo.Jobs_Logs l
         LEFT JOIN dbo.Users u ON u.id = l.actor_id
         LEFT JOIN dbo.Jobs j ON j.id = l.job_id
         WHERE l.id > @0
         ORDER BY l.id`,
        [state.lastId],
      );
      if (logs.length === 0) return;

      const rows: Partial<LineNotify>[] = [];
      for (const log of logs) {
        if (Number(log.ageMin) > maxAge) continue;
        try {
          rows.push(...(await this.rowsForLog(em, log)));
        } catch (e) {
          // เหตุการณ์เดียวพังไม่ให้ขวางคิวทั้งหมด
          this.logger.error(
            `สร้างแจ้งเตือนของประวัติ #${log.id} (${log.action}) ไม่สำเร็จ: ${(e as Error).message}`,
          );
        }
      }
      await this.insertRows(em, rows);
      await em.query(
        `UPDATE dbo.Line_Notify_State SET last_log_id = @0, updated_at = SYSDATETIME()
         WHERE name = 'jobs_logs'`,
        [logs[logs.length - 1].id],
      );
    });
  }

  private async rowsForLog(
    em: EntityManager,
    log: LogRow,
  ): Promise<Partial<LineNotify>[]> {
    const job = await this.loadJob(em, log.jobId);
    if (!job) return [];
    const plans = await this.planForLog(em, log, job);
    if (plans.length === 0) return [];

    const event: NotifyEvent = {
      actorName: log.actorName || null,
      at: log.at,
      note: log.note,
      fromStatusId: log.fromStatusId,
      elapsedMin: log.elapsedMin === null ? null : Number(log.elapsedMin),
    };

    // คนเดียวได้การ์ดเดียวต่อเหตุการณ์ และไม่แจ้งคนที่ทำรายการเอง (ยกเว้นแผนที่ระบุ includeActor)
    const seen = new Set<string>(log.actorId ? [String(log.actorId)] : []);
    const rows: Partial<LineNotify>[] = [];
    for (const plan of plans) {
      const to = plan.to.filter((r) => {
        if (plan.includeActor) return true;
        if (seen.has(String(r.id))) return false;
        seen.add(String(r.id));
        return true;
      });
      if (to.length === 0) continue;
      const message = buildJobCard(plan.kind, job, event, this.link);
      rows.push(
        ...to.map((r) =>
          this.row(plan.kind, message, r, { jobId: job.id, logId: log.id }),
        ),
      );
    }
    return rows;
  }

  /** เหตุการณ์ → การ์ดอะไร ส่งถึงใคร */
  private async planForLog(
    em: EntityManager,
    log: LogRow,
    job: JobRow,
  ): Promise<Plan[]> {
    const sub = job.parentJobId !== null;
    const from = log.fromStatusId === null ? null : Number(log.fromStatusId);
    const changes = parseChanges(log.changes);
    const members = () => this.companyMembers(em, job.venderCode);
    // ฝั่งที่ติดตามงาน: งานหลัก = แอดมิน (แทนผู้ว่าจ้างไปก่อน) / งานย่อย = ผู้รับเหมาหลัก
    const ownerSide = () => (sub ? this.parentSide(em, job) : this.admins(em));

    switch (log.action as JobLogAction) {
      case JobLogAction.CREATED:
        if (sub) return [{ kind: 'new_job', to: await members() }];
        if (Number(log.toStatusId) === Number(JobStatusId.PENDING_REVIEW)) {
          return [{ kind: 'ops_review', to: await this.admins(em) }];
        }
        return [{ kind: 'new_job', to: await members() }];

      case JobLogAction.APPROVED:
        return [{ kind: 'new_job', to: await members() }];

      case JobLogAction.REASSIGNED: {
        const oldVender = str(changes?.venderCode?.from);
        const newVender = str(changes?.venderCode?.to) ?? job.venderCode;
        const plans: Plan[] = [
          { kind: 'new_job', to: await this.companyMembers(em, newVender) },
        ];
        // บริษัทเดิมที่ปฏิเสธเองรู้อยู่แล้ว ไม่ต้องแจ้ง
        if (oldVender && from !== Number(JobStatusId.REJECTED)) {
          const old =
            from === Number(JobStatusId.NEW)
              ? await this.companyMembers(em, oldVender)
              : [
                  ...(await this.usersByIds(em, [
                    await this.ownerAt(em, job.id, log.id),
                    str(changes?.assignedTo?.from),
                  ])),
                  ...(await this.heads(em, oldVender)),
                ];
          plans.push({ kind: 'moved_away', to: old });
        }
        return plans;
      }

      case JobLogAction.ACCEPTED:
        return [
          { kind: 'accepted', to: await ownerSide() },
          { kind: 'taken', to: await members() },
          // เตือนความจำคนกดรับเอง จะได้ไม่ลืมว่าตัวเองรับงานนี้ไว้
          {
            kind: 'accepted_self',
            to: await this.usersByIds(em, [log.actorId]),
            includeActor: true,
          },
        ];

      case JobLogAction.STARTED:
        return [{ kind: 'started', to: await ownerSide() }];
      case JobLogAction.WAITING_PARTS:
        return [{ kind: 'waiting_parts', to: await ownerSide() }];
      case JobLogAction.RESUMED:
        return [{ kind: 'resumed', to: await ownerSide() }];
      case JobLogAction.DELIVERED:
        return [{ kind: 'delivered', to: await ownerSide() }];
      case JobLogAction.REJECTED:
        return [{ kind: 'rejected', to: await ownerSide() }];

      case JobLogAction.ASSIGNED:
        return [
          {
            kind: 'assigned',
            to: await this.usersByIds(em, [str(changes?.assignedTo?.to)]),
          },
        ];
      case JobLogAction.UNASSIGNED:
        return [
          {
            kind: 'unassigned',
            to: await this.usersByIds(em, [str(changes?.assignedTo?.from)]),
          },
        ];

      case JobLogAction.CANCELLED:
        // งานที่ยังรอแอดมินตรวจ บริษัทยังไม่เคยเห็น
        if (!sub && from === Number(JobStatusId.PENDING_REVIEW)) return [];
        return [{ kind: 'cancelled', to: await members() }];

      case JobLogAction.INSPECTED:
      case JobLogAction.REWORK:
        if (!sub) return [];
        return [
          {
            kind:
              log.action === String(JobLogAction.INSPECTED)
                ? 'inspected'
                : 'rework',
            to: await this.usersByIds(em, [
              await this.ownerAt(em, job.id, log.id),
              job.assignedTo,
            ]),
          },
        ];

      default:
        // returned / updated / attached / detached — ไม่แจ้ง
        return [];
    }
  }

  // ───────── คนรับ ─────────

  /** คนในบริษัทที่เห็นงานทั้งบริษัท (ผู้รับเหมา/หัวหน้า และแอดมินที่ผูกบริษัทนี้) — ผู้รับเหมาช่วงเห็นเฉพาะงานที่มอบหมาย */
  private companyMembers(
    em: EntityManager,
    venderCode: string,
  ): Promise<Recipient[]> {
    return em.query<Recipient[]>(
      `SELECT ${USER_COLS} FROM dbo.Users u
       WHERE ${ACTIVE_USER} AND u.vender_code = @0 AND u.role_id IN (@1, @2, @3)`,
      [venderCode, RoleId.CONTRACTOR, RoleId.HEAD, RoleId.ADMIN],
    );
  }

  private heads(
    em: EntityManager,
    venderCode: string | null,
  ): Promise<Recipient[]> {
    if (!venderCode) return Promise.resolve([]);
    return em.query<Recipient[]>(
      `SELECT ${USER_COLS} FROM dbo.Users u
       WHERE ${ACTIVE_USER} AND u.vender_code = @0 AND u.role_id = @1`,
      [venderCode, RoleId.HEAD],
    );
  }

  private admins(em: EntityManager): Promise<Recipient[]> {
    return em.query<Recipient[]>(
      `SELECT ${USER_COLS} FROM dbo.Users u WHERE ${ACTIVE_USER} AND u.role_id = @0`,
      [RoleId.ADMIN],
    );
  }

  private usersByIds(
    em: EntityManager,
    ids: (string | null | undefined)[],
  ): Promise<Recipient[]> {
    const list = [...new Set(ids.filter((v): v is string => !!v).map(String))];
    if (list.length === 0) return Promise.resolve([]);
    return em.query<Recipient[]>(
      `SELECT ${USER_COLS} FROM dbo.Users u
       WHERE ${ACTIVE_USER} AND u.id IN (${list.map((_, i) => `@${i}`).join(',')})`,
      list,
    );
  }

  /**
   * คนที่รับงานอยู่ ณ ก่อนประวัติ beforeLogId (null = ตอนนี้)
   * = คนกดรับงานล่าสุด หลังการย้ายบริษัทครั้งล่าสุด (ตรงกับ JobService.getOwnership)
   */
  private async ownerAt(
    em: EntityManager,
    jobId: string,
    beforeLogId: string | null,
  ): Promise<string | null> {
    const before = beforeLogId ? 'AND a.id < @1' : '';
    const beforeMove = beforeLogId ? 'AND r.id < @1' : '';
    const [row] = await em.query<{ actorId: string | null }[]>(
      `SELECT TOP 1 a.actor_id AS actorId FROM dbo.Jobs_Logs a
       WHERE a.job_id = @0 AND a.action = 'accepted' ${before}
         AND a.id > ISNULL((SELECT MAX(r.id) FROM dbo.Jobs_Logs r
                            WHERE r.job_id = @0 AND r.action = 'reassigned' ${beforeMove}), 0)
       ORDER BY a.id DESC`,
      beforeLogId ? [jobId, beforeLogId] : [jobId],
    );
    return row?.actorId ?? null;
  }

  /** ฝั่งผู้รับเหมาหลักของงานย่อย: คนที่จ่ายงานย่อยนี้ + คนที่รับงานหลัก + หัวหน้าของบริษัทหลัก */
  private async parentSide(
    em: EntityManager,
    sub: JobRow,
  ): Promise<Recipient[]> {
    if (!sub.parentJobId) return [];
    const [created] = await em.query<{ actorId: string | null }[]>(
      `SELECT TOP 1 actor_id AS actorId FROM dbo.Jobs_Logs
       WHERE job_id = @0 AND action = 'created' ORDER BY id`,
      [sub.id],
    );
    const owner = await this.ownerAt(em, sub.parentJobId, null);
    return [
      ...(await this.usersByIds(em, [created?.actorId, owner])),
      ...(await this.heads(em, sub.parentVenderCode)),
    ];
  }

  // ───────── ข้อมูลงาน ─────────

  private async loadJob(
    em: EntityManager,
    jobId: string,
  ): Promise<JobRow | null> {
    const [row] = await em.query<JobRow[]>(
      `SELECT
         j.id, j.job_code AS jobCode, j.vender_code AS venderCode, j.status_id AS statusId,
         j.parent_job_id AS parentJobId, p.job_code AS parentCode, p.vender_code AS parentVenderCode,
         CASE WHEN j.ops_job_code IS NULL THEN 0 ELSE 1 END AS fromOps,
         COALESCE(j.ops_job_code, j.ref_code) AS refCode,
         j.branch_name AS branchName, j.address, j.job_type AS jobType, j.brand, j.model, j.details,
         j.reporter_name AS reporterName, j.priority_name AS priorityName, j.sla_hours AS slaHours,
         j.keyed_by_name AS keyedByName, j.assigned_to AS assignedTo, j.repair_details AS repairDetails,
         CONVERT(varchar(16), COALESCE(j.ops_requested_at, j.requested_at), 120) AS reportedAt,
         CASE WHEN j.sla_hours IS NULL THEN NULL
              ELSE CONVERT(varchar(16), DATEADD(hour, j.sla_hours, COALESCE(j.ops_requested_at, j.requested_at)), 120)
         END AS slaDueAt,
         CONVERT(varchar(16), j.due_at, 120) AS dueAt,
         j.repaired_at AS repairedAtRaw,
         (SELECT COUNT(*) FROM dbo.Jobs c
           WHERE c.parent_job_id = j.id AND c.status_id NOT IN (@1, @2)) AS subTotal,
         (SELECT COUNT(*) FROM dbo.Jobs c
           WHERE c.parent_job_id = j.id AND c.status_id = @3) AS subDone,
         (SELECT COUNT(*) FROM dbo.Jobs_Attatch a
           WHERE a.job_id = j.id AND a.kind = 'completed' AND a.deleted_at IS NULL) AS photoCount,
         DATEDIFF(minute, COALESCE(j.ops_requested_at, j.requested_at), SYSDATETIME()) AS ageMin,
         CONVERT(varchar(16), SYSDATETIME(), 120) AS now
       FROM dbo.Jobs j
       LEFT JOIN dbo.Jobs p ON p.id = j.parent_job_id
       WHERE j.id = @0`,
      [
        jobId,
        JobStatusId.CANCELLED,
        JobStatusId.REJECTED,
        JobStatusId.COMPLETED,
      ],
    );
    if (!row) return null;
    const names = await this.venderService
      .getNames([row.venderCode, row.parentVenderCode ?? ''])
      .catch(() => new Map<string, string>()); // OPS ล่ม: การ์ดยังส่งได้ แค่ไม่มีชื่อบริษัท
    return {
      ...row,
      id: String(row.id),
      parentJobId: row.parentJobId === null ? null : String(row.parentJobId),
      assignedTo: row.assignedTo === null ? null : String(row.assignedTo),
      statusId: Number(row.statusId),
      slaHours: row.slaHours === null ? null : Number(row.slaHours),
      subTotal: Number(row.subTotal),
      subDone: Number(row.subDone),
      photoCount: Number(row.photoCount),
      fromOps: Boolean(Number(row.fromOps)),
      // อ่านผ่าน driver แบบเดียวกับหน้าแอป (useUTC: true → ตัวเลข ISO ตรงกับเวลาที่เก็บ)
      repairedAt: row.repairedAtRaw
        ? new Date(row.repairedAtRaw)
            .toISOString()
            .slice(0, 16)
            .replace('T', ' ')
        : null,
      venderName: names.get(row.venderCode) || row.venderCode,
      parentVenderName: row.parentVenderCode
        ? names.get(row.parentVenderCode) || row.parentVenderCode
        : null,
    };
  }

  // ───────── ลงทะเบียนผู้ใช้ (เรียกจาก UserService) ─────────

  /** ใส่คิวแจ้งผลการลงทะเบียน — ล้มเหลวก็ไม่ขวางการลงทะเบียน/อนุมัติ */
  async notifyRegistration(
    event: 'submitted' | 'approved' | 'rejected',
    userId: string,
  ) {
    try {
      const user = await this.loadUser(this.manager, userId);
      if (!user) return;
      const self: Recipient = { id: user.id, lineUserId: user.lineUserId };
      const rows: Partial<LineNotify>[] = [];
      const add = (kind: (typeof USER_CARD_KINDS)[number], to: Recipient[]) => {
        const message = buildUserCard(kind, user, this.link);
        rows.push(...to.map((r) => this.row(kind, message, r, {})));
      };
      if (event === 'submitted') {
        add('reg_submitted', [self]);
        add('reg_admin', await this.admins(this.manager));
      } else {
        add(event === 'approved' ? 'reg_approved' : 'reg_rejected', [self]);
      }
      await this.insertRows(this.manager, rows);
    } catch (e) {
      this.logger.error(
        `ใส่คิวแจ้งเตือนการลงทะเบียน (${event}) ไม่สำเร็จ: ${(e as Error).message}`,
      );
    }
  }

  private async loadUser(
    em: EntityManager,
    userId: string,
  ): Promise<(NotifyUser & Recipient) | null> {
    const [u] = await em.query<
      {
        id: string;
        lineUserId: string;
        name: string;
        phone: string | null;
        venderCode: string | null;
        roleId: number;
        reason: string | null;
        roleName: string | null;
        registeredAt: string | null;
      }[]
    >(
      `SELECT u.id, u.line_user_id AS lineUserId,
              LTRIM(RTRIM(CONCAT(u.first_name, ' ', u.last_name))) AS name,
              u.phone_number AS phone, u.vender_code AS venderCode, u.role_id AS roleId,
              u.reject_reason AS reason,
              r.name_th AS roleName, CONVERT(varchar(16), u.created_at, 120) AS registeredAt
       FROM dbo.Users u LEFT JOIN dbo.Roles r ON r.id = u.role_id
       WHERE u.id = @0`,
      [userId],
    );
    if (!u || !u.lineUserId) return null;
    const names = u.venderCode
      ? await this.venderService
          .getNames([u.venderCode])
          .catch(() => new Map<string, string>())
      : new Map<string, string>();
    return {
      ...u,
      id: String(u.id),
      venderName: u.venderCode ? names.get(u.venderCode) || u.venderCode : null,
      branchName:
        Number(u.roleId) === Number(RoleId.BRANCH)
          ? await this.branchNameOf(String(u.id))
          : null,
    };
  }

  private async branchNameOf(userId: string): Promise<string | null> {
    const code = await this.branchService.codeOfUser(userId);
    if (!code) return null;
    const branch = await this.branchService.findByCode(code).catch(() => null);
    return branch ? branchDisplayName(branch) : code; // OPS ล่ม: แสดงรหัสสาขาแทน
  }

  // ───────── การ์ดตัวอย่าง (แอดมิน) ─────────

  /** การ์ดทุกแบบจากข้อมูลงานจริง 1 งาน — ใช้ตรวจหน้าตา (คัดลอก JSON ไปเปิดใน Flex Simulator) */
  async samples(jobId: string, me: User): Promise<NotifySample[]> {
    const job = await this.loadJob(this.manager, jobId);
    if (!job) throw new NotFoundException('ไม่พบงาน');
    const myName = [me.firstName, me.lastName].filter(Boolean).join(' ');
    const event: NotifyEvent = {
      actorName: myName,
      at: job.now,
      note: 'ข้อความตัวอย่าง (หมายเหตุ / เหตุผลที่ผู้ใช้กรอก)',
      fromStatusId: JobStatusId.ACCEPTED,
      elapsedMin: job.ageMin === null ? null : Number(job.ageMin),
    };

    // งานหลักและงานย่อยใช้การ์ดชุดเดียวกัน — จำลองงานย่อยจากงานนี้ให้เห็นทั้งสองแบบ
    const main: NotifyJob = {
      ...job,
      parentJobId: null,
      parentCode: null,
      parentVenderName: null,
    };
    const sub: NotifyJob = {
      ...job,
      parentJobId: job.parentJobId ?? job.id,
      parentCode: job.parentCode ?? job.jobCode,
      parentVenderName: job.parentVenderName ?? job.venderName,
      jobCode: job.parentJobId ? job.jobCode : `${job.jobCode}-S1`,
      dueAt: job.dueAt ?? job.slaDueAt ?? job.now,
    };
    const SUB_KINDS: JobCardKind[] = [
      'new_job',
      'taken',
      'accepted',
      'accepted_self',
      'started',
      'delivered',
      'rejected',
      'cancelled',
      'inspected',
      'rework',
    ];

    const out: NotifySample[] = [];
    const push = (kind: string, message: FlexMessage) =>
      out.push({ kind, altText: message.altText, message });
    for (const kind of JOB_CARD_KINDS) {
      if (kind === 'inspected' || kind === 'rework') continue; // มีเฉพาะงานย่อย
      push(kind, buildJobCard(kind, main, event, this.link));
    }
    for (const kind of SUB_KINDS)
      push(`sub:${kind}`, buildJobCard(kind, sub, event, this.link));

    const meUser: NotifyUser = {
      name: myName,
      venderName: job.venderName,
      phone: me.phoneNumber,
      roleName: me.role?.nameTh ?? null,
      reason: 'ข้อความตัวอย่าง: ชื่อบริษัทไม่ตรงกับเอกสาร',
      registeredAt: job.now,
    };
    for (const kind of USER_CARD_KINDS)
      push(kind, buildUserCard(kind, meUser, this.link));
    return out;
  }

  /** ส่งการ์ดตัวอย่างเข้า LINE ของแอดมินเอง (ทุกแบบ หรือเฉพาะที่เลือก) */
  async sendSamples(jobId: string, me: User, kinds?: string[]) {
    const all = await this.samples(jobId, me);
    const picked = kinds?.length
      ? all.filter((s) => kinds.includes(s.kind))
      : all;
    const self: Recipient = { id: me.id, lineUserId: me.lineUserId };
    await this.insertRows(
      this.manager,
      picked.map((s) =>
        this.row(`sample:${s.kind}`, s.message, self, { jobId }),
      ),
    );
    return { queued: picked.length, tokenSet: !!this.line.token };
  }

  /** สถานะคิว (แอดมิน) — ดูว่าตั้ง token แล้วไหม ค้าง/ล้มเหลวกี่รายการ */
  async status() {
    const counts = await this.manager.query<{ status: string; n: number }[]>(
      `SELECT status, COUNT(*) AS n FROM dbo.Line_Notify GROUP BY status`,
    );
    const failed = await this.manager.query<unknown[]>(
      `SELECT TOP 10 id, kind, job_id AS jobId, user_id AS userId, attempts, last_error AS lastError,
              CONVERT(varchar(16), created_at, 120) AS createdAt
       FROM dbo.Line_Notify WHERE status = 'failed' ORDER BY id DESC`,
    );
    return {
      tokenSet: !!this.line.token,
      appUrl: this.link(''),
      counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])),
      recentFailed: failed,
    };
  }

  // ───────── คิว ─────────

  private row(
    kind: string,
    message: FlexMessage,
    to: Recipient,
    ref: { jobId?: string; logId?: string },
  ): Partial<LineNotify> {
    return {
      kind: kind.slice(0, 30),
      jobId: ref.jobId ?? null,
      logId: ref.logId ?? null,
      userId: String(to.id),
      lineUserId: to.lineUserId,
      altText: message.altText.slice(0, 400),
      payload: JSON.stringify([message]),
      retryKey: randomUUID(),
    };
  }

  private async insertRows(em: EntityManager, rows: Partial<LineNotify>[]) {
    // SQL Server รับพารามิเตอร์ได้ ~2,100 ตัวต่อคำสั่ง — แบ่งใส่ทีละชุด
    for (let i = 0; i < rows.length; i += 50) {
      await em.insert(LineNotify, rows.slice(i, i + 50));
    }
  }

  // ───────── 2) ตัวส่ง: คิว → LINE ─────────

  private async sendPending(): Promise<void> {
    if (!this.line.token || Date.now() < this.pausedUntil) return;
    const em = this.manager;

    // แถวที่ค้างสถานะ "กำลังส่ง" (backend ดับกลางทาง) คืนเข้าคิว — retry key เดิมกันส่งซ้ำ
    await em.query(
      `UPDATE dbo.Line_Notify SET status = 'pending', updated_at = SYSDATETIME()
       WHERE status = 'sending' AND updated_at < DATEADD(minute, -5, SYSDATETIME())`,
    );
    // จองแถวทีละชุด (READPAST: backend หลายตัวไม่หยิบแถวเดียวกัน)
    const batch = await em.query<ClaimRow[]>(
      `WITH c AS (
         SELECT TOP (${SEND_BATCH}) * FROM dbo.Line_Notify WITH (ROWLOCK, UPDLOCK, READPAST)
         WHERE status = 'pending' AND next_attempt_at <= SYSDATETIME()
         ORDER BY id
       )
       UPDATE c SET status = 'sending', attempts = attempts + 1, updated_at = SYSDATETIME()
       OUTPUT inserted.id, inserted.line_user_id AS lineUserId, inserted.payload,
              inserted.retry_key AS retryKey, inserted.attempts`,
    );

    for (let i = 0; i < batch.length; i++) {
      const row = batch[i];
      let messages: unknown[];
      try {
        messages = JSON.parse(row.payload) as unknown[];
      } catch {
        await this.markFailed(em, row.id, 'payload ไม่ใช่ JSON');
        continue;
      }
      const res = await this.line.push(row.lineUserId, messages, row.retryKey);
      if (res.ok) {
        await em.query(
          `UPDATE dbo.Line_Notify
           SET status = 'sent', sent_at = SYSDATETIME(), last_error = NULL, updated_at = SYSDATETIME()
           WHERE id = @0`,
          [row.id],
        );
        continue;
      }
      if (res.pause) {
        // token ใช้ไม่ได้: คืนแถวที่เหลือเข้าคิวโดยไม่นับครั้ง แล้วหยุดส่ง 1 นาที
        const ids = batch.slice(i).map((r) => r.id);
        await em.query(
          `UPDATE dbo.Line_Notify
           SET status = 'pending', attempts = attempts - 1, last_error = @${ids.length},
               updated_at = SYSDATETIME()
           WHERE id IN (${ids.map((_, k) => `@${k}`).join(',')})`,
          [...ids, res.error.slice(0, 1000)],
        );
        this.pausedUntil = Date.now() + 60_000;
        this.logThrottled(
          'token',
          'LINE ไม่รับ token (ตรวจ LINE_CHANNEL_ACCESS_TOKEN)',
          res.error,
        );
        return;
      }
      const attempts = Number(row.attempts);
      if (!res.retry || attempts >= MAX_ATTEMPTS) {
        await this.markFailed(em, row.id, res.error);
      } else {
        const wait =
          BACKOFF_SECONDS[Math.min(attempts - 1, BACKOFF_SECONDS.length - 1)];
        await em.query(
          `UPDATE dbo.Line_Notify
           SET status = 'pending', last_error = @1, updated_at = SYSDATETIME(),
               next_attempt_at = DATEADD(second, @2, SYSDATETIME())
           WHERE id = @0`,
          [row.id, res.error.slice(0, 1000), wait],
        );
      }
    }
  }

  private markFailed(em: EntityManager, id: string, error: string) {
    return em.query(
      `UPDATE dbo.Line_Notify SET status = 'failed', last_error = @1, updated_at = SYSDATETIME()
       WHERE id = @0`,
      [id, error.slice(0, 1000)],
    );
  }
}

function parseChanges(raw: string | null): JobLogChanges | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as JobLogChanges;
  } catch {
    return null;
  }
}

function str(v: string | number | null | undefined): string | null {
  return v === null || v === undefined || v === '' ? null : String(v);
}
