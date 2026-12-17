import type { RatingPart } from "@/lib/api";

/** หัวข้อประเมิน 5 ข้อต่อส่วน (Figma Page 9 / Page 11) ลำดับต้องตรงกับ q1..q5 ในฐานข้อมูล */
export type RatingTopic = {
  title: string;
  /** คำอธิบายใต้หัวข้อในฟอร์ม */
  hint: string;
  /** ชื่อย่อในแถบสรุปคะแนน */
  short: string;
};

export type RatingPartMeta = {
  part: RatingPart;
  no: 1 | 2;
  /** ชื่อแท็บ */
  title: string;
  subtitle: string;
  /** หัวการ์ดสรุปในหน้าคะแนนของฉัน */
  scoreTitle: string;
  /** ผู้ประเมินส่วนนี้ (ข้อความรอประเมิน) */
  rater: string;
  topics: RatingTopic[];
};

export const RATING_PARTS: RatingPartMeta[] = [
  {
    part: "operation",
    no: 1,
    title: "Contact Center · Operation",
    subtitle: "ประเมินการประสานงาน SLA และเอกสาร",
    scoreTitle: "ส่วนที่ 1 · Contact Center / Operation",
    rater: "Contact Center / Operation",
    topics: [
      {
        title: "การตอบรับงานและการประสานงาน",
        hint: "ตอบรับงานภายในเวลา ติดต่อกลับเมื่อมีการสอบถาม และประสานงานกับทีมได้ชัดเจน",
        short: "ตอบรับ · ประสานงาน",
      },
      {
        title: "SLA เวลาในการทำงาน · ความเร่งด่วน",
        hint: "เสร็จตามเวลา SLA และตอบโจทย์ความเร่งด่วนของผู้ว่าจ้างได้",
        short: "SLA · ความเร่งด่วน",
      },
      {
        title: "การรายงานความคืบหน้าในระบบ",
        hint: "อัปเดตสถานะ หมายเหตุ และรูปตามขั้นตอน ตรงเวลาและครบถ้วน",
        short: "รายงานความคืบหน้า",
      },
      {
        title: "การคุมค่าใช้จ่ายของการทำงาน",
        hint: "ค่าอะไหล่และค่าแรงเหมาะสม ตรงตามประมาณการ ไม่เกินงบที่ตกลงไว้",
        short: "คุมค่าใช้จ่าย",
      },
      {
        title: "ความครบถ้วนของเอกสารส่งงาน",
        hint: "รูปก่อน-หลังซ่อม รายละเอียดการซ่อม และรายการอะไหล่ถูกต้องครบถ้วน",
        short: "เอกสารส่งงาน",
      },
    ],
  },
  {
    part: "branch",
    no: 2,
    title: "ผู้จัดการสาขา",
    subtitle: "ประเมินผลงานหน้างาน",
    scoreTitle: "ส่วนที่ 2 · ผู้จัดการสาขา (หน้างาน)",
    rater: "ผู้จัดการสาขา",
    // หัวข้อตามหน้าคะแนนของฉันใน Figma — คำอธิบายใต้หัวข้อ Figma ยังไม่ได้วาดของส่วนนี้ เขียนให้สอดคล้องกับชื่อหัวข้อ
    topics: [
      {
        title: "ความพึงพอใจต่อผลงานโดยรวม",
        hint: "พึงพอใจกับผลลัพธ์ของงานซ่อมโดยรวม",
        short: "พึงพอใจโดยรวม",
      },
      {
        title: "การแต่งกายและอุปกรณ์ป้องกัน (PPE)",
        hint: "แต่งกายสุภาพ และใช้อุปกรณ์ป้องกันครบตามมาตรฐานความปลอดภัย",
        short: "แต่งกาย · PPE",
      },
      {
        title: "มารยาทและการสื่อสารกับพนักงานสาขา",
        hint: "สุภาพ อธิบายงานชัดเจน และประสานงานกับพนักงานสาขาได้ดี",
        short: "มารยาท · การสื่อสาร",
      },
      {
        title: "ความสะอาดเรียบร้อยและความปลอดภัยหน้างาน",
        hint: "เก็บงานสะอาด ไม่ทิ้งเศษวัสดุ และดูแลความปลอดภัยระหว่างทำงาน",
        short: "ความสะอาด · ปลอดภัย",
      },
      {
        title: "การส่งมอบงานและแนะนำการใช้งาน",
        hint: "ส่งมอบงานเรียบร้อย ตรวจรับร่วมกัน และแนะนำการใช้งานหลังซ่อม",
        short: "ส่งมอบ · แนะนำการใช้งาน",
      },
    ],
  },
];

export const partMeta = (part: RatingPart): RatingPartMeta => RATING_PARTS.find((p) => p.part === part)!;

export const MAX_SCORE = 5;

const LEVEL_LABEL = ["", "ปรับปรุง", "พอใช้", "ปานกลาง", "ดี", "ดีเยี่ยม"];

/** ป้ายระดับใต้ดาว เช่น "3/5 · ปานกลาง" (ยังไม่เลือก = ข้อความชวนให้ให้คะแนน) */
export function levelText(score: number): string {
  return score >= 1 ? `${score}/${MAX_SCORE} · ${LEVEL_LABEL[score]}` : "แตะดาวเพื่อให้คะแนน";
}

/** คะแนนแสดงทศนิยม 1 ตำแหน่ง เช่น "4.3" */
export const formatScore = (n: number): string => n.toFixed(1);

/** จำนวนดาวที่เต็มของค่าเฉลี่ย (Figma: 4.3 → 4, 4.5 → 4, 4.7 → 5 ปัดครึ่งลง) */
export const filledStars = (average: number): number =>
  Math.min(MAX_SCORE, Math.max(0, Math.ceil(average - 0.5)));

/** ค่าเฉลี่ยของรายการที่มีค่า (0 = ยังไม่ให้คะแนน ไม่นับ) — ไม่มีเลย = null */
export function averageOf(values: number[]): number | null {
  const given = values.filter((v) => v > 0);
  return given.length === 0 ? null : given.reduce((s, v) => s + v, 0) / given.length;
}
