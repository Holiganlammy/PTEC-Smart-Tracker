import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type PushResult =
  | { ok: true }
  /** retry = ลองใหม่ได้ (429/5xx/เครือข่าย), pause = token ใช้ไม่ได้ ให้หยุดส่งทั้งคิวชั่วคราว */
  | { ok: false; retry: boolean; pause: boolean; error: string };

/** ส่งข้อความผ่าน LINE Messaging API (บัญชี LINE OA) */
@Injectable()
export class LineMessagingService {
  constructor(private readonly config: ConfigService) {}

  /** Channel access token ของ Messaging API channel (ว่าง = ยังไม่ตั้ง ส่งไม่ได้) */
  get token(): string {
    return (this.config.get<string>('LINE_CHANNEL_ACCESS_TOKEN') ?? '').trim();
  }

  /**
   * ส่งหา 1 คน (push) — retryKey (UUID) เดิมทุกครั้งที่ลองใหม่ LINE จะไม่ส่งซ้ำ (ตอบ 409)
   * หมายเหตุ: ผู้ใช้ต้องเป็นเพื่อนกับ OA และไม่บล็อก ข้อความจึงจะไปถึง
   */
  async push(
    to: string,
    messages: unknown[],
    retryKey: string,
  ): Promise<PushResult> {
    let res: Response;
    try {
      res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
          'X-Line-Retry-Key': retryKey,
        },
        body: JSON.stringify({ to, messages }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      return {
        ok: false,
        retry: true,
        pause: false,
        error: `เชื่อมต่อ LINE ไม่ได้: ${(e as Error).message}`,
      };
    }

    // 409 = คำขอที่ใช้ retry key นี้ LINE รับไปแล้ว (ส่งสำเร็จตั้งแต่ครั้งก่อน)
    if (res.ok || res.status === 409) return { ok: true };

    const body = (await res.text().catch(() => '')).slice(0, 800);
    const error = `LINE ${res.status}: ${body}`;
    if (res.status === 401)
      return { ok: false, retry: true, pause: true, error };
    const retry = res.status === 429 || res.status >= 500;
    return { ok: false, retry, pause: false, error };
  }
}
