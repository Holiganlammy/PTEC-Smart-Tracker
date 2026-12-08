import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** ตาราง dbo.Jobs_Parts — อะไหล่ที่ใช้ซ่อม บันทึกตอนส่งงาน (docs/sql/19_jobs_parts.sql) */
@Entity({ name: 'Jobs_Parts' })
@Index('IX_Jobs_Parts_job', ['jobId', 'id'])
export class JobPart {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column({ name: 'job_id', type: 'bigint' })
  jobId!: string;

  @Column({ name: 'part_name', type: 'nvarchar', length: 200 })
  name!: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  quantity!: number;

  /** บาทต่อ 1 หน่วย */
  @Column({ name: 'unit_price', type: 'decimal', precision: 12, scale: 2 })
  unitPrice!: number;

  @Column({ name: 'created_by', type: 'bigint' })
  createdBy!: string;
}
