import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type LineNotifyStatus = 'pending' | 'sending' | 'sent' | 'failed';

/**
 * ตาราง dbo.Line_Notify — คิวแจ้งเตือน LINE 1 แถว ต่อ 1 คนรับ (ต้องรัน docs/sql/16)
 * backend ใส่แถวไว้ก่อน แล้วตัวส่งเบื้องหลัง (LineNotifyService) ส่งผ่าน Messaging API ทีหลัง
 * LINE ล่ม/token ผิด จึงไม่ทำให้การรับงาน/ส่งงานพัง และส่งซ้ำได้
 */
@Entity({ name: 'Line_Notify' })
export class LineNotify {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  /** ชนิดการ์ด (ดู NotifyKind) */
  @Column({ type: 'varchar', length: 30 })
  kind!: string;

  @Column({ name: 'job_id', type: 'bigint', nullable: true })
  jobId!: string | null;

  /** Jobs_Logs.id ที่ทำให้เกิดข้อความนี้ */
  @Column({ name: 'log_id', type: 'bigint', nullable: true })
  logId!: string | null;

  @Column({ name: 'user_id', type: 'bigint', nullable: true })
  userId!: string | null;

  @Column({ name: 'line_user_id', type: 'varchar', length: 100 })
  lineUserId!: string;

  @Column({ name: 'alt_text', type: 'nvarchar', length: 400 })
  altText!: string;

  /** JSON ของ messages ที่ส่งให้ LINE */
  @Column({ type: 'nvarchar', length: 'max' })
  payload!: string;

  @Column({ type: 'varchar', length: 10, default: 'pending' })
  status!: LineNotifyStatus;

  @Column({ type: 'int', default: 0 })
  attempts!: number;

  @Column({
    name: 'last_error',
    type: 'nvarchar',
    length: 1000,
    nullable: true,
  })
  lastError!: string | null;

  /** X-Line-Retry-Key (UUID) — LINE ไม่ส่งซ้ำถ้าลองใหม่ด้วย key เดิม */
  @Column({ name: 'retry_key', type: 'varchar', length: 36 })
  retryKey!: string;

  @Column({
    name: 'created_at',
    type: 'datetime2',
    precision: 0,
    insert: false,
    update: false,
  })
  createdAt!: Date;
}
