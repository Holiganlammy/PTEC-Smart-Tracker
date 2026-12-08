/**
 * โครง Flex Message ของระบบ (ตาม Figma) — ทุกการ์ดสร้างผ่าน buildCard() ที่เดียว แก้ดีไซน์ที่นี่แล้วเปลี่ยนทุกใบ
 *
 *   header สีตามสถานะ : "PTEC · ระบบแจ้งซ่อม" + ป้ายสีขาว / หัวข้อ / เลขงาน · ความเร่งด่วน
 *   body             : แถบ 4 ขั้น (มอบหมาย/รับงาน/ดำเนินการ/ส่งงาน) → หัวข้องาน → แถวข้อมูล
 *                      → กล่องสีอ่อน (เหตุผล/SLA/สิ่งที่ต้องแก้) → กล่องหมายเหตุสีเทา
 *   footer           : ปุ่มเปิดหน้างานใน LINE MINI App
 *
 * LINE ใช้ฟอนต์ของเครื่องผู้ใช้ (ใช้ Kanit ไม่ได้) และข้อความว่างทำให้ทั้งข้อความถูกปฏิเสธ — กรองค่าว่างทิ้งเสมอ
 */

/** สีหลักของการ์ดแต่ละแบบ (ตรงกับ design token) */
export const TONE = {
  new: '#1D5C8A', // งานใหม่ / มอบหมาย
  taken: '#4F6F66', // มีผู้รับแล้ว (เทาเขียว)
  accepted: '#0F6E56', // รับงาน / ผ่าน / อนุมัติ
  progress: '#B45309', // กำลังดำเนินการ / รออะไหล่
  delivered: '#7C3FC4', // ส่งงาน
  danger: '#B3261E', // ปฏิเสธ / ยกเลิก / ตีกลับ / ย้ายงาน
  muted: '#6B7280', // ถอนการมอบหมาย
} as const;
export type Tone = keyof typeof TONE;

const BRAND = 'PTEC · ระบบแจ้งซ่อม';
const TEXT = '#1F2937';
const LABEL = '#6B7280';
const TRACK = '#E5E7EB';
const NOTE_BG = '#F3F4F6';
const HEADER_SUB = '#FFFFFFCC';

/** แถบ 4 ขั้นตาม Figma */
export const STEPS = ['มอบหมาย', 'รับงาน', 'ดำเนินการ', 'ส่งงาน'] as const;

export interface CardRow {
  label: string;
  value: string | null | undefined;
}

export interface CardSpec {
  tone: Tone;
  /** ป้ายสีขาวมุมขวาบน เช่น "งานใหม่" */
  badge: string;
  title: string;
  /** บรรทัดรองใน header เช่น "STK261100152 · ความเร่งด่วน: ปกติ" */
  subtitle?: string | null;
  /** ขั้นปัจจุบันในแถบ 4 ขั้น (0–3) — ไม่ใส่ = ไม่แสดงแถบ */
  step?: number | null;
  /** หัวข้องานตัวหนา (อาการ/ขอบเขตงาน) */
  headline?: string | null;
  rows: CardRow[];
  /** กล่องสีอ่อนตามโทน เช่น เหตุผลที่ปฏิเสธ / ส่งงานทัน SLA */
  highlight?: { label?: string; text: string | null | undefined } | null;
  /** กล่องหมายเหตุสีเทาท้ายการ์ด */
  note?: string | null;
  button?: { label: string; uri: string } | null;
  /** ข้อความที่เด้งใน notification / รายการแชท */
  altText: string;
}

type FlexNode = Record<string, unknown>;

export interface FlexMessage {
  type: 'flex';
  altText: string;
  contents: FlexNode;
}

/** ตัดช่องว่าง/ค่าว่าง และจำกัดความยาว (Flex ไม่รับข้อความว่าง) */
export function clean(v: string | null | undefined, max = 300): string | null {
  const s = (v ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function text(t: string, props: FlexNode = {}): FlexNode {
  return { type: 'text', text: t, ...props };
}

function header(spec: CardSpec): FlexNode {
  const color = TONE[spec.tone];
  const subtitle = clean(spec.subtitle, 120);
  return {
    type: 'box',
    layout: 'vertical',
    backgroundColor: color,
    paddingAll: '16px',
    contents: [
      {
        type: 'box',
        layout: 'horizontal',
        contents: [
          text(BRAND, {
            size: 'xs',
            color: HEADER_SUB,
            flex: 1,
            gravity: 'center',
          }),
          {
            type: 'box',
            layout: 'vertical',
            flex: 0,
            backgroundColor: '#FFFFFF',
            cornerRadius: '12px',
            paddingStart: '10px',
            paddingEnd: '10px',
            paddingTop: '2px',
            paddingBottom: '2px',
            contents: [
              text(spec.badge, { size: 'xxs', color, weight: 'bold' }),
            ],
          },
        ],
      },
      text(spec.title, {
        size: 'lg',
        weight: 'bold',
        color: '#FFFFFF',
        wrap: true,
        margin: 'md',
      }),
      ...(subtitle
        ? [
            text(subtitle, {
              size: 'xs',
              color: HEADER_SUB,
              wrap: true,
              margin: 'xs',
            }),
          ]
        : []),
    ],
  };
}

function stepper(tone: Tone, step: number): FlexNode {
  const color = TONE[tone];
  return {
    type: 'box',
    layout: 'horizontal',
    spacing: 'xs',
    contents: STEPS.map((label, i) => ({
      type: 'box',
      layout: 'vertical',
      flex: 1,
      spacing: 'xs',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          height: '4px',
          cornerRadius: '2px',
          backgroundColor: i <= step ? color : TRACK,
          contents: [],
        },
        text(label, {
          size: 'xxs',
          align: 'center',
          color: i === step ? color : i < step ? TEXT : LABEL,
          weight: i === step ? 'bold' : 'regular',
        }),
      ],
    })),
  };
}

function row(label: string, value: string): FlexNode {
  return {
    type: 'box',
    layout: 'baseline',
    spacing: 'sm',
    contents: [
      text(label, { size: 'sm', color: LABEL, flex: 3 }),
      text(value, { size: 'sm', color: TEXT, flex: 7, wrap: true }),
    ],
  };
}

function softBox(contents: FlexNode[], backgroundColor: string): FlexNode {
  return {
    type: 'box',
    layout: 'vertical',
    backgroundColor,
    cornerRadius: '8px',
    paddingAll: '12px',
    spacing: 'xs',
    contents,
  };
}

/** สร้าง Flex Message 1 ใบตามโครงของระบบ */
export function buildCard(spec: CardSpec): FlexMessage {
  const color = TONE[spec.tone];
  const body: FlexNode[] = [];

  if (spec.step !== null && spec.step !== undefined) {
    body.push(stepper(spec.tone, Math.max(0, Math.min(3, spec.step))));
  }
  const headline = clean(spec.headline, 160);
  if (headline) {
    body.push(
      text(headline, {
        size: 'md',
        weight: 'bold',
        color: TEXT,
        wrap: true,
        maxLines: 2,
      }),
    );
  }
  const rows = spec.rows
    .map((r) => ({ label: r.label, value: clean(r.value) }))
    .filter((r): r is { label: string; value: string } => r.value !== null)
    .map((r) => row(r.label, r.value));
  if (rows.length) {
    body.push({
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: rows,
    });
  }
  const highlight = clean(spec.highlight?.text, 500);
  if (highlight) {
    body.push(
      softBox(
        [
          ...(spec.highlight?.label
            ? [
                text(spec.highlight.label, {
                  size: 'xs',
                  weight: 'bold',
                  color,
                }),
              ]
            : []),
          text(highlight, { size: 'sm', color: TEXT, wrap: true }),
        ],
        `${color}14`, // สีโทนเดียวกัน โปร่ง ~8%
      ),
    );
  }
  const note = clean(spec.note, 300);
  if (note) {
    body.push(
      softBox([text(note, { size: 'xs', color: LABEL, wrap: true })], NOTE_BG),
    );
  }

  const bubble: FlexNode = {
    type: 'bubble',
    size: 'mega',
    header: header(spec),
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'md',
      paddingAll: '16px',
      // body ต้องมีอย่างน้อย 1 ชิ้น
      contents: body.length
        ? body
        : [text(spec.title, { size: 'sm', color: TEXT, wrap: true })],
    },
  };
  if (spec.button) {
    bubble.footer = {
      type: 'box',
      layout: 'vertical',
      paddingAll: '12px',
      paddingTop: '0px',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color,
          height: 'sm',
          action: {
            type: 'uri',
            label: spec.button.label.slice(0, 40),
            uri: spec.button.uri,
          },
        },
      ],
    };
  }

  return {
    type: 'flex',
    altText: clean(spec.altText, 400) ?? spec.title,
    contents: bubble,
  };
}

// ───────── จัดรูปแบบข้อความ ─────────

const TH_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

/**
 * เวลาบนนาฬิกาจาก SQL ('YYYY-MM-DD HH:mm' ของ CONVERT(varchar(16), x, 120)) → "26 พ.ย. 2569 10:57"
 * รับเป็นข้อความตรง ๆ ไม่ผ่าน Date เพราะ driver เลื่อนเวลาตาม timezone ของเครื่อง
 */
export function thaiDateTime(wall: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(wall ?? '');
  if (!m) return null;
  const [, y, mo, d, hh, mm] = m;
  return `${Number(d)} ${TH_MONTHS[Number(mo) - 1]} ${Number(y) + 543} ${hh}:${mm}`;
}

/** จำนวนนาที → "1 วัน 3 ชม." / "2 ชม. 15 นาที" / "40 นาที" */
export function duration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const d = Math.floor(total / 1440);
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  if (d > 0) return h > 0 ? `${d} วัน ${h} ชม.` : `${d} วัน`;
  if (h > 0) return m > 0 ? `${h} ชม. ${m} นาที` : `${h} ชม.`;
  return `${m} นาที`;
}
