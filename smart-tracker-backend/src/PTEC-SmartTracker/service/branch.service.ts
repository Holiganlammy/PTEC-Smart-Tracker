import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { OPS_CONNECTION } from '../../database/database.module';
import { UserBranch } from '../model/user-branch.model';
import type { BranchOption } from '../type/dispatch.type';

const SELECT_BRANCH = `SELECT BranchID AS branchId, LTRIM(RTRIM(Code)) AS code,
       LTRIM(RTRIM(Name)) AS name, EssoName AS essoName,
       NULLIF(LTRIM(RTRIM(District)), '') AS district,
       NULLIF(LTRIM(RTRIM(Province)), '') AS province
  FROM PTEC_USERSRIGHT.dbo.Branch
 WHERE NULLIF(LTRIM(RTRIM(Name)), '') IS NOT NULL`;

type BranchRow = Omit<BranchOption, 'station'> & { essoName: string | null };

/** สาขาใน OPS ชื่อเป็นเลข (สาขา 2) ชื่อปั๊มอยู่ใน EssoName เช่น "(002) เพียว-ระยอง" */
function toOption({ essoName, ...branch }: BranchRow): BranchOption {
  const station = essoName
    ?.replace(/\s+/g, ' ')
    .trim()
    .replace(/^\(\d+\)\s*/, '');
  return {
    ...branch,
    station: branch.name.startsWith('สาขา') ? station || null : null,
  };
}

/**
 * สาขาที่พนักงานสาขาเลือกได้: สาขาปั๊ม (BR…) + CJ + CHD
 * ตาราง Branch ของ OPS มีลูกค้า/บริษัทภายนอกและหน่วยงานอื่นปนอยู่
 */
function isStaffBranch(b: BranchOption): boolean {
  return (
    (/^BR\d/.test(b.code) && b.name.startsWith('สาขา')) ||
    /^(CJ|CHD)\d/.test(b.code)
  );
}

/** ชื่อที่แสดงบนหน้าจอ/การ์ด LINE เช่น "สาขา 2 · เพียว-ระยอง" */
export function branchDisplayName(b: BranchOption): string {
  return b.station ? `${b.name} · ${b.station}` : b.name;
}

/** สาขา (อ่านจาก OPS) และสาขาของผู้ใช้ (ตาราง Users_Branch ของเรา) */
@Injectable()
export class BranchService {
  constructor(
    @InjectRepository(UserBranch)
    private readonly userBranches: Repository<UserBranch>,
    @InjectDataSource(OPS_CONNECTION) private readonly ops: DataSource,
  ) {}

  /** ทุกรายการ (หน้าสร้างงานของแอดมิน) */
  async list(): Promise<BranchOption[]> {
    const rows = await this.ops.query<BranchRow[]>(
      `${SELECT_BRANCH} ORDER BY Code`,
    );
    return rows.map(toOption);
  }

  /** รายการให้เลือกตอนลงทะเบียน/ผูกสาขาให้ผู้ใช้ */
  async listForStaff(): Promise<BranchOption[]> {
    return (await this.list()).filter(isStaffBranch);
  }

  /** หาได้ทุกรหัส (บัญชีที่ผูกไว้นอกรายการยังใช้งานได้) */
  async findByCode(code: string): Promise<BranchOption | null> {
    const [row] = await this.ops.query<BranchRow[]>(
      `${SELECT_BRANCH} AND LTRIM(RTRIM(Code)) = @0`,
      [code],
    );
    return row ? toOption(row) : null;
  }

  /** รหัสนี้ผูกให้ผู้ใช้ใหม่ได้ไหม */
  async canAssign(code: string): Promise<boolean> {
    const branch = await this.findByCode(code);
    return branch !== null && isStaffBranch(branch);
  }

  /** ชื่อที่แสดงของสาขาตามรหัส (รหัสที่ไม่พบจะไม่อยู่ในผลลัพธ์) */
  async names(codes: string[]): Promise<Map<string, string>> {
    if (codes.length === 0) return new Map();
    const wanted = new Set(codes);
    const all = await this.list();
    return new Map(
      all
        .filter((b) => wanted.has(b.code))
        .map((b) => [b.code, branchDisplayName(b)]),
    );
  }

  /** รหัสสาขาของผู้ใช้หลายคน — เรียกเฉพาะผู้ใช้ role สาขา (ตารางมีหลังรัน SQL 22) */
  async codesOfUsers(userIds: string[]): Promise<Map<string, string>> {
    if (userIds.length === 0) return new Map();
    const rows = await this.userBranches.find({
      where: { userId: In(userIds) },
    });
    return new Map(rows.map((r) => [String(r.userId), r.branchCode]));
  }

  async codeOfUser(userId: string): Promise<string | null> {
    return (await this.codesOfUsers([userId])).get(String(userId)) ?? null;
  }

  /** สาขาของผู้ใช้ role สาขา — ยังไม่ผูกสาขา = ใช้งานไม่ได้ */
  async requireCodeOfUser(userId: string): Promise<string> {
    const code = await this.codeOfUser(userId);
    if (!code) {
      throw new ForbiddenException(
        'บัญชีนี้ยังไม่ผูกกับสาขา กรุณาติดต่อผู้ดูแลระบบ',
      );
    }
    return code;
  }
}
