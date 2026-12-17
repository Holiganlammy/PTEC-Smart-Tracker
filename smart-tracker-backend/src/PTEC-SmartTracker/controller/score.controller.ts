import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ScoreQuery } from '../dto/score-query.dto';
import { JwtAuthGuard } from '../guard/jwt-auth.guard';
import { Roles, RolesGuard } from '../guard/roles.guard';
import { RoleId } from '../model/role.model';
import { JobRatingService } from '../service/job-rating.service';
import type { AuthedRequest } from '../type/auth.type';

/** คะแนนการบริการของบริษัทผู้รับเหมา (หน้า "คะแนนของฉัน") — ผู้รับเหมาช่วงไม่ถูกประเมินจึงไม่มีหน้านี้ */
@Controller('scores')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleId.CONTRACTOR, RoleId.HEAD, RoleId.ADMIN)
export class ScoreController {
  constructor(private readonly ratingService: JobRatingService) {}

  /** GET /scores?filter=&page=&venderCode= — แอดมินเลือกบริษัทได้ ผู้ใช้อื่นเห็นเฉพาะบริษัทตัวเอง */
  @Get()
  get(@Req() req: AuthedRequest, @Query() query: ScoreQuery) {
    const user = req.currentUser!;
    const venderCode =
      Number(user.roleId) === Number(RoleId.ADMIN) && query.venderCode
        ? query.venderCode
        : user.venderCode;
    if (!venderCode) {
      throw new ForbiddenException('บัญชีนี้ยังไม่ผูกกับบริษัทผู้รับเหมา');
    }
    return this.ratingService.companyScore(
      venderCode,
      query.filter ?? 'all',
      query.page ?? 1,
    );
  }
}
