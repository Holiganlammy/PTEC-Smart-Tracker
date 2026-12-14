import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import { wallClock } from '../../common/utils/wall-clock';
import { AddUserDto } from '../dto/add-user.dto';
import { ListUsersQuery, UpdateUserDto } from '../dto/admin-user.dto';
import { Role, RoleId } from '../model/role.model';
import { User } from '../model/user.model';
import { UserBranch } from '../model/user-branch.model';
import type { SubContractorItem } from '../type/user.type';
import { BranchService } from './branch.service';
import { LineAuthService } from './line-auth.service';
import { LineNotifyService } from './line-notify.service';
import { VenderService } from './vender.service';

/** จัดการผู้ใช้ทั้งหมด (ตาราง users) */
@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    private readonly lineAuth: LineAuthService,
    private readonly venderService: VenderService,
    private readonly notify: LineNotifyService,
    private readonly branchService: BranchService,
  ) {}

  /** ลงทะเบียนผู้ใช้ใหม่ (สถานะ "รอ OPS ตรวจสอบ") */
  async addUser(dto: AddUserDto) {
    // userId มาจาก ID Token ที่ verify แล้วเท่านั้น
    const profile = await this.lineAuth.verifyIdToken(dto.idToken);

    const existing = await this.users.findOne({
      where: { lineUserId: profile.userId },
    });
    if (existing) {
      throw new ConflictException({
        message: 'บัญชี LINE นี้ลงทะเบียนแล้ว',
        status: existing.status,
      });
    }

    const isBranch = dto.userType === 'branch';
    if (isBranch) {
      await this.assertBranchUsable(dto.branchCode!);
    } else if (!(await this.venderService.exists(dto.venderCode!))) {
      throw new BadRequestException('ไม่พบบริษัทผู้รับเหมานี้');
    }

    const [firstName, ...rest] = dto.fullName.trim().split(/\s+/);
    const lastName = rest.join(' ') || null;

    const user = await this.users.manager.transaction(async (em) => {
      const saved = await em.save(
        this.users.create({
          lineUserId: profile.userId,
          lineDisplayName: profile.displayName,
          linePictureUrl: profile.pictureUrl,
          firstName,
          lastName,
          phoneNumber: dto.phoneNumber,
          email: dto.email ?? null,
          venderCode: isBranch ? null : dto.venderCode,
          roleId: isBranch ? RoleId.BRANCH : RoleId.CONTRACTOR,
          status: 'pending',
        }),
      );
      if (isBranch) {
        await em.insert(UserBranch, {
          userId: saved.id,
          branchCode: dto.branchCode!,
        });
      }
      return saved;
    });

    // LINE: ผู้สมัคร "ส่งคำขอแล้ว" + แอดมิน "มีผู้ลงทะเบียนใหม่" (ล้มเหลวไม่ขวางการลงทะเบียน)
    await this.notify.notifyRegistration('submitted', user.id);
    return { id: user.id, status: user.status };
  }

  /** สาขาต้องมีจริงใน OPS และระบบต้องเปิดสิทธิ์ "สาขา" แล้ว (docs/sql/22) */
  private async assertBranchUsable(branchCode: string): Promise<void> {
    if (!(await this.roles.existsBy({ id: RoleId.BRANCH, active: true }))) {
      throw new BadRequestException('ระบบยังไม่เปิดให้สาขาใช้งาน');
    }
    if (!(await this.branchService.canAssign(branchCode))) {
      throw new BadRequestException('ไม่พบสาขานี้');
    }
  }

  /** รหัส + ชื่อสาขาของผู้ใช้ role สาขา (คนอื่นไม่มีใน Map) */
  private async branchesOf(
    users: User[],
  ): Promise<Map<string, { branchCode: string; branchName: string | null }>> {
    const ids = users
      .filter((u) => Number(u.roleId) === Number(RoleId.BRANCH))
      .map((u) => u.id);
    const codes = await this.branchService.codesOfUsers(ids);
    const names = await this.branchService.names([...codes.values()]);
    return new Map(
      [...codes].map(([id, branchCode]) => [
        id,
        { branchCode, branchName: names.get(branchCode) ?? null },
      ]),
    );
  }

  /** ข้อมูลของผู้ใช้ที่ล็อกอินอยู่ (user = null แปลว่ายังไม่ได้ลงทะเบียน) */
  async getMe(user: User | null) {
    if (!user) return { registered: false };

    const line = {
      displayName: user.lineDisplayName,
      pictureUrl: user.linePictureUrl,
    };

    const names = await this.venderService.getNames([user.venderCode ?? '']);
    const branch = (await this.branchesOf([user])).get(String(user.id));

    return {
      registered: true,
      id: user.id,
      status: user.status,
      active: user.active,
      roleId: user.roleId,
      roleName: user.role.nameTh,
      rejectReason: user.rejectReason,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      email: user.email,
      venderCode: user.venderCode,
      venderName: user.venderCode ? (names.get(user.venderCode) ?? null) : null,
      branchCode: branch?.branchCode ?? null,
      branchName: branch?.branchName ?? null,
      createdAt: user.createdAt,
      approvedAt: user.approvedAt,
      line,
    };
  }

  // ───────── ส่วนของแอดมิน (ใช้คู่กับ JwtAuthGuard + RolesGuard) ─────────

  /** รายชื่อผู้ใช้ กรองตามสถานะ/คำค้น (ชื่อ เบอร์ อีเมล ชื่อ LINE รหัสบริษัท) ล่าสุดก่อน สูงสุด 200 แถว */
  async listUsers({ status, q, active }: ListUsersQuery) {
    const keyword = q?.trim();
    const base = {
      ...(status ? { status } : {}),
      ...(active ? { active: active === 'true' } : {}),
    };
    const where = keyword
      ? (
          [
            'firstName',
            'lastName',
            'phoneNumber',
            'email',
            'lineDisplayName',
            'venderCode',
          ] as const
        ).map((field) => ({ ...base, [field]: Like(`%${keyword}%`) }))
      : base;

    const users = await this.users.find({
      where,
      order: { createdAt: 'DESC' },
      take: 200,
    });
    const names = await this.venderService.getNames(
      users.map((u) => u.venderCode ?? ''),
    );
    const branches = await this.branchesOf(users);

    return users.map((u) => ({
      branchCode: branches.get(String(u.id))?.branchCode ?? null,
      branchName: branches.get(String(u.id))?.branchName ?? null,
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      phoneNumber: u.phoneNumber,
      email: u.email,
      lineDisplayName: u.lineDisplayName,
      linePictureUrl: u.linePictureUrl,
      venderCode: u.venderCode,
      venderName: u.venderCode ? (names.get(u.venderCode) ?? null) : null,
      roleId: u.roleId,
      role: u.role.code,
      roleName: u.role.nameTh,
      status: u.status,
      active: u.active,
      rejectReason: u.rejectReason,
      approvedAt: u.approvedAt,
      createdAt: u.createdAt,
    }));
  }

  /** ผู้รับเหมาช่วงที่ใช้งานได้ในบริษัทเดียวกับผู้ใช้ (ให้หัวหน้า/ผู้รับเหมาเลือกมอบหมายงาน) */
  async listSubContractors(user: User): Promise<SubContractorItem[]> {
    if (!user.venderCode) return [];
    const subs = await this.users.find({
      where: {
        venderCode: user.venderCode,
        roleId: RoleId.SUB_CONTRACTOR,
        status: 'approved',
        active: true,
      },
      order: { firstName: 'ASC' },
    });
    return subs.map((u) => ({
      id: u.id,
      name: [u.firstName, u.lastName].filter(Boolean).join(' '),
    }));
  }

  /** นับจำนวนผู้ใช้ตามสถานะ (โชว์ตัวเลขบนแท็บ) */
  async countByStatus() {
    const rows = await this.users
      .createQueryBuilder('u')
      .select('u.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('u.status')
      .getRawMany<{ status: string; count: string }>();
    return Object.fromEntries(rows.map((r) => [r.status, Number(r.count)]));
  }

  /** อนุมัติผู้สมัคร (ล้างเหตุผลที่เคยตีกลับ) */
  async approve(id: string, adminId: string) {
    const user = await this.findOrFail(id);
    user.status = 'approved';
    user.approvedBy = adminId;
    user.approvedAt = wallClock();
    user.rejectReason = null;
    user.updatedAt = wallClock();
    await this.users.save(user);
    await this.notify.notifyRegistration('approved', user.id);
    return { id: user.id, status: user.status };
  }

  /** ตีกลับ/ไม่อนุมัติ พร้อมเหตุผล (ผู้สมัครเห็นในหน้าสถานะ) */
  async reject(id: string, adminId: string, reason: string) {
    const user = await this.findOrFail(id);
    user.status = 'rejected';
    user.approvedBy = adminId;
    user.approvedAt = wallClock();
    user.rejectReason = reason.trim();
    user.updatedAt = wallClock();
    await this.users.save(user);
    await this.notify.notifyRegistration('rejected', user.id);
    return { id: user.id, status: user.status };
  }

  /** รายการสิทธิ์ที่เลือกได้ (ใช้กับ dropdown หน้าจัดการผู้ใช้) */
  async listRoles() {
    const roles = await this.roles.find({
      where: { active: true },
      order: { sortOrder: 'ASC', id: 'ASC' },
    });
    return roles.map((r) => ({ id: r.id, code: r.code, nameTh: r.nameTh }));
  }

  /** แอดมินแก้ข้อมูลผู้ใช้ (ชื่อ เบอร์ อีเมล บริษัท สิทธิ์) — เปลี่ยนสิทธิ์ตัวเองไม่ได้ */
  async updateUser(id: string, dto: UpdateUserDto, adminId: string) {
    const user = await this.findOrFail(id);

    if (
      dto.roleId !== undefined &&
      dto.roleId !== user.roleId &&
      user.id === adminId
    ) {
      throw new BadRequestException('ไม่สามารถเปลี่ยนสิทธิ์ของตัวเองได้');
    }
    if (dto.venderCode !== undefined && dto.venderCode !== user.venderCode) {
      if (!(await this.venderService.exists(dto.venderCode))) {
        throw new BadRequestException('ไม่พบบริษัทผู้รับเหมานี้');
      }
    }
    if (
      dto.roleId !== undefined &&
      !(await this.roles.existsBy({ id: dto.roleId, active: true }))
    ) {
      throw new BadRequestException('ไม่พบสิทธิ์นี้');
    }

    // สาขากับบริษัทผู้รับเหมาใช้อย่างใดอย่างหนึ่งตาม role
    const wasBranch = Number(user.roleId) === Number(RoleId.BRANCH);
    const isBranch =
      Number(dto.roleId ?? user.roleId) === Number(RoleId.BRANCH);
    let branchCode: string | undefined;
    if (isBranch) {
      branchCode = dto.branchCode;
      const current = wasBranch
        ? await this.branchService.codeOfUser(user.id)
        : null;
      if (!branchCode && !current) {
        throw new BadRequestException('กรุณาเลือกสาขา');
      }
      if (branchCode && branchCode !== current) {
        await this.assertBranchUsable(branchCode);
      }
    } else if (
      wasBranch &&
      !dto.venderCode &&
      Number(dto.roleId) !== Number(RoleId.ADMIN)
    ) {
      throw new BadRequestException('กรุณาเลือกบริษัทผู้รับเหมา');
    }

    await this.users.manager.transaction(async (em) => {
      await em.update(
        User,
        { id: user.id },
        {
          ...(dto.firstName !== undefined && {
            firstName: dto.firstName.trim(),
          }),
          ...(dto.lastName !== undefined && {
            lastName: dto.lastName.trim() || null,
          }),
          ...(dto.phoneNumber !== undefined && {
            phoneNumber: dto.phoneNumber,
          }),
          ...(dto.email !== undefined && { email: dto.email.trim() || null }),
          ...(dto.venderCode !== undefined && { venderCode: dto.venderCode }),
          ...(isBranch && { venderCode: null }),
          ...(dto.roleId !== undefined && { roleId: dto.roleId }),
          updatedAt: wallClock(),
        },
      );
      if (isBranch && branchCode) {
        await em.delete(UserBranch, { userId: user.id });
        await em.insert(UserBranch, { userId: user.id, branchCode });
      } else if (!isBranch && wasBranch) {
        await em.delete(UserBranch, { userId: user.id });
      }
    });
    return { id: user.id };
  }

  /** เปิด/ปิดการใช้งานผู้ใช้ (active 1/0) — ปิดบัญชีตัวเองไม่ได้ */
  async setActive(id: string, active: boolean, adminId: string) {
    if (!active && id === adminId) {
      throw new BadRequestException('ไม่สามารถปิดการใช้งานบัญชีของตัวเองได้');
    }
    const user = await this.findOrFail(id);
    user.active = active;
    user.updatedAt = wallClock();
    await this.users.save(user);
    return { id: user.id, active: user.active };
  }

  private async findOrFail(id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('ไม่พบผู้ใช้');
    return user;
  }
}
