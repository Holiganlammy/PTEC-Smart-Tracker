import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './controller/auth.controller';
import { BranchController } from './controller/branch.controller';
import { DispatchController } from './controller/dispatch.controller';
import { UserBranch } from './model/user-branch.model';
import { BranchService } from './service/branch.service';
import { DispatchService } from './service/dispatch.service';
import { JwtAuthGuard } from './guard/jwt-auth.guard';
import { RolesGuard } from './guard/roles.guard';
import { AuthSession } from './model/auth-session.model';
import { AuthService } from './service/auth.service';
import { JobAttatchController } from './controller/job-attatch.controller';
import { JobController } from './controller/job.controller';
import { JobMessageController } from './controller/job-message.controller';
import { LineNotifyController } from './controller/line-notify.controller';
import { ScoreController } from './controller/score.controller';
import { UserController } from './controller/user.controller';
import { VenderController } from './controller/vender.controller';
import { Job } from './model/job.model';
import { JobAttatch } from './model/job-attatch.model';
import { JobLog } from './model/job-log.model';
import { JobMessage } from './model/job-message.model';
import { JobPart } from './model/job-part.model';
import { JobStatus } from './model/job-status.model';
import { LineNotify } from './model/line-notify.model';
import { Role } from './model/role.model';
import { User } from './model/user.model';
import { JobAttatchService } from './service/job-attatch.service';
import { JobMessageService } from './service/job-message.service';
import { JobService } from './service/job.service';
import { JobSubService } from './service/job-sub.service';
import { JobRatingService } from './service/job-rating.service';
import { JobWarrantyService } from './service/job-warranty.service';
import { LineAuthService } from './service/line-auth.service';
import { LineMessagingService } from './service/line-messaging.service';
import { LineNotifyService } from './service/line-notify.service';
import { UserService } from './service/user.service';
import { VenderService } from './service/vender.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Role,
      AuthSession,
      Job,
      JobStatus,
      JobLog,
      JobAttatch,
      JobMessage,
      JobPart,
      LineNotify,
      UserBranch,
    ]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [
    AuthController,
    UserController,
    VenderController,
    JobController,
    JobAttatchController,
    JobMessageController,
    LineNotifyController,
    DispatchController,
    BranchController,
    ScoreController,
  ],
  providers: [
    BranchService,
    DispatchService,
    AuthService,
    JwtAuthGuard,
    RolesGuard,
    LineAuthService,
    UserService,
    VenderService,
    JobService,
    JobSubService,
    JobWarrantyService,
    JobRatingService,
    JobAttatchService,
    JobMessageService,
    LineMessagingService,
    LineNotifyService,
  ],
})
export class SmartTrackerModule {}
