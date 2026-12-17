import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const isProduction = process.env.NODE_ENV === 'production';
  app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
  app.use(helmet());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  const origins = process.env.CORS_ORIGIN?.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (isProduction && !origins?.length) {
    throw new Error('ต้องตั้ง CORS_ORIGIN เมื่อรันแบบ production');
  }
  if (!origins?.length) {
    new Logger('Bootstrap').warn(
      'ไม่ได้ตั้ง CORS_ORIGIN — เปิดรับทุก origin (ใช้ได้เฉพาะตอนพัฒนา)',
    );
  }
  app.enableCors({ origin: origins?.length ? origins : true });

  await app.listen(process.env.PORT ?? 4000);
}
void bootstrap();
