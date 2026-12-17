import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** ชนิดเหตุการณ์ในประวัติงาน (ค่าที่เก็บใน Jobs_Logs.action) */
export enum JobLogAction {
  /** งานเข้าระบบ: จาก OPS (store Ops_Receive_Job, docs/sql/24) สาขาแจ้ง หรือแอดมินสร้าง */
  CREATED = 'created',
  /** แอดมินแก้ข้อมูลงาน */
  UPDATED = 'updated',
  APPROVED = 'approved',
  RETURNED = 'returned',
  /** ยกเลิกอัตโนมัติ เมื่อ OPS เปลี่ยน Supplier/ประเภทงานขณะงานยังไม่จ่าย (บันทึกโดย store Ops_Receive_Job) */
  CANCELLED = 'cancelled',
  /** มอบหมายงานให้ผู้รับเหมาช่วง */
  ASSIGNED = 'assigned',
  UNASSIGNED = 'unassigned',
  /** ผู้รับเหมาเปลี่ยนสถานะงาน */
  ACCEPTED = 'accepted',
  STARTED = 'started',
  WAITING_PARTS = 'waiting_parts',
  RESUMED = 'resumed',
  DELIVERED = 'delivered',
  /** แนบ/ลบไฟล์แนบ */
  ATTACHED = 'attached',
  DETACHED = 'detached',
  /** บริษัทปฏิเสธงาน (note = เหตุผล, from_status_id = ตอนนั้นยังแจ้งงานหรือรับงานแล้ว) */
  REJECTED = 'rejected',
  /** แอดมินย้ายงานไปให้บริษัทอื่น (changes = บริษัทเดิม → ใหม่) */
  REASSIGNED = 'reassigned',
  /** หัวหน้าของบริษัทผู้รับเหมาหลักตรวจรับงานย่อยที่ส่งมา (ส่งมอบ → ปิดงาน, note = หมายเหตุถ้ามี) */
  INSPECTED = 'inspected',
  /** หัวหน้าของบริษัทผู้รับเหมาหลักตีกลับงานย่อยให้แก้ไข (ส่งมอบ → กำลังดำเนินการ, note = สิ่งที่ต้องแก้) */
  REWORK = 'rework',
  /** กำหนด/แก้ประกันงานซ่อม (ครั้งแรก: ส่งมอบ → ปิดงาน, note = สรุปประกัน) */
  WARRANTY = 'warranty',
}

/**
 * ตาราง dbo.Jobs_Logs — ประวัติทุกการเปลี่ยนแปลงของงาน (เพิ่มอย่างเดียว ไม่แก้/ลบ)
 * ใช้ทำ timeline หน้าติดตามงาน และตรวจสอบย้อนหลังว่าใครทำอะไรเมื่อไหร่
 */
@Entity({ name: 'Jobs_Logs' })
@Index('IX_Jobs_Logs_job', ['jobId', 'id'])
export class JobLog {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column({ name: 'job_id', type: 'bigint' })
  jobId!: string;

  @Column({ type: 'varchar', length: 30 })
  action!: JobLogAction;

  /** สถานะก่อน/หลัง (null = ไม่ได้เปลี่ยนสถานะ) */
  @Column({ name: 'from_status_id', type: 'int', nullable: true })
  fromStatusId!: number | null;

  @Column({ name: 'to_status_id', type: 'int', nullable: true })
  toStatusId!: number | null;

  /** ผู้ทำรายการ (Users.id) — null = ระบบ/SP */
  @Column({ name: 'actor_id', type: 'bigint', nullable: true })
  actorId!: string | null;

  /** หมายเหตุ เช่น เหตุผลที่ตีกลับ */
  @Column({ type: 'nvarchar', length: 500, nullable: true })
  note!: string | null;

  /** JSON ของช่องที่เปลี่ยน { ช่อง: { from, to } } (เฉพาะการแก้ข้อมูล) */
  @Column({ type: 'nvarchar', length: 'max', nullable: true })
  changes!: string | null;

  @Column({
    name: 'created_at',
    type: 'datetime2',
    precision: 0,
    insert: false,
    update: false,
  })
  createdAt!: Date;
}
