import { Column, Entity, PrimaryColumn } from 'typeorm';

/** ตาราง dbo.Users_Branch — สาขาของผู้ใช้ role "สาขา" (ต้องรัน docs/sql/22) */
@Entity({ name: 'Users_Branch' })
export class UserBranch {
  @PrimaryColumn({ name: 'user_id', type: 'bigint' })
  userId!: string;

  /** รหัสสาขาของ OPS (เดียวกับ Jobs.branch_code) */
  @Column({ name: 'branch_code', type: 'varchar', length: 20 })
  branchCode!: string;

  @Column({
    name: 'updated_at',
    type: 'datetime2',
    precision: 0,
    insert: false,
  })
  updatedAt!: Date;
}
