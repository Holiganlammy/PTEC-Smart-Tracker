/** กติกาจ่ายงาน — งานจาก OPS ที่จะรับเข้าระบบกำหนดในตาราง Ops_Receive_Rules (docs/sql/24) */

/** Supplier ที่ OPS เลือกเพื่อส่งงานเข้าระบบ (บจก.เอสซีที สหภัณฑ์) แอดมินเลือกผู้รับเหมาจริงอีกที */
export const DISPATCH_VENDER_CODE = 'V000000351';

/** ประเภทงานซ่อมของ OPS = ของฝ่ายซ่อมบำรุง ยกเว้นขอใช้งบลงทุน (31) และขอเบิกอุปกรณ์ (36) */
export const REPAIR_JOB_TYPE_WHERE =
  'actived = 1 AND OwnerID = 3 AND JobTypeID NOT IN (31, 36)';
