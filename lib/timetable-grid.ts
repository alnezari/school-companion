import type { TimetableOutput } from "./parse-schema";
import type { ReaderDocument } from "./openai-reader";

const DAYS = ["sun", "mon", "tue", "wed", "thu"] as const;
const DAY_LABELS = ["Su", "Mo", "Tu", "We", "Th"];
const SUBJECT_KEYS = {
  "english fluency": "english_fluency", "reading comprehension": "reading_comp",
  "reading comp": "reading_comp", "writing mechanism": "writing_mech",
  "islamic studies": "islamic", "الدراسات الإسلامية": "islamic",
  english: "english", reading: "reading", vocabulary: "vocabulary", spelling: "spelling",
  grammar: "grammar", phonics: "phonics", writing: "writing", science: "science", sci: "science",
  math: "math", arabic: "arabic", ara: "arabic", "اللغة العربية": "arabic", anoos: "anoos",
  hero: "hero", pe: "pe", art: "art", ai: "ai", computer: "ai",
} as const;
const labels = Object.keys(SUBJECT_KEYS).sort((a, b) => b.length - a.length) as (keyof typeof SUBJECT_KEYS)[];
const clockRange = /^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/;
const near = (a: number, b: number) => Math.abs(a - b) < 3;
type Point = { x: number; y: number };
type Matrix = [number, number, number, number, number, number];
type Line = { a: Point; b: Point };
type Word = Point & { text: string };

function multiply([a,b,c,d,e,f]: Matrix, [g,h,i,j,k,l]: Matrix): Matrix {
  return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];
}

export async function extractTimetableGrid(doc: ReaderDocument, className: string | null): Promise<TimetableOutput | null> {
  if (doc.mediaType !== "application/pdf") return null;
  const { getDocument, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(Buffer.from(doc.base64, "base64")), useSystemFonts: false, isEvalSupported: false, verbosity: 0 });
  try {
    const pdf = await task.promise;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const words = (await page.getTextContent()).items.flatMap((item): Word[] => {
        if (!("str" in item) || !item.str.trim() || Math.abs(item.transform[1]) > 0.1) return [];
        return [{ text: item.str.trim(), x: item.transform[4] + item.width / 2, y: item.transform[5] }];
      });
      const result = readGrid(words, await page.getOperatorList(), OPS, className);
      if (result) return result;
    }
    return null;
  } finally {
    await task.destroy();
  }
}

function readGrid(
  words: Word[],
  operators: { fnArray: number[]; argsArray: unknown[][] },
  ops: { save: number; restore: number; transform: number; constructPath: number; stroke: number },
  className: string | null,
): TimetableOutput | null {
  const heading = words.filter((word) => /^\d\s*[A-E]$/i.test(word.text)).sort((a,b) => b.y - a.y)[0];
  const foundClass = heading?.text.replace(/\s/g, "").toUpperCase();
  if (!heading || !foundClass || (className && foundClass !== className.replace(/\s/g, "").toUpperCase())) return null;
  const headers = words.filter((word) => /^[1-8]$/.test(word.text) && word.y < heading.y)
    .filter((word, _, all) => all.filter((other) => near(word.y, other.y)).length === 8)
    .sort((a,b) => a.x-b.x);
  if (headers.length !== 8 || headers.some((word,i) => Number(word.text) !== i + 1)) return null;
  const dayLabels = DAY_LABELS.flatMap((label) => words.find((word) => word.text === label && word.x < headers[0].x) ?? []);
  if (dayLabels.length !== DAYS.length) return null;

  // Read the drawn grid boundaries. A merged cell has no interior vertical line.
  let matrix: Matrix = [1,0,0,1,0,0];
  const stack: Matrix[] = [];
  const lines: Line[] = [];
  const apply = (x: number, y: number): Point => ({
    x: matrix[0]*x + matrix[2]*y + matrix[4], y: matrix[1]*x + matrix[3]*y + matrix[5],
  });
  for (const [i, fn] of operators.fnArray.entries()) {
    const args = operators.argsArray[i];
    if (fn === ops.save) stack.push(matrix);
    if (fn === ops.restore) matrix = stack.pop() ?? matrix;
    if (fn === ops.transform) matrix = multiply(matrix, args as Matrix);
    if (fn !== ops.constructPath || args[0] !== ops.stroke) continue;
    for (const path of args[1] as Float32Array[]) {
      if (path.length !== 6 || path[0] !== 0 || path[3] !== 1) continue;
      lines.push({ a: apply(path[1],path[2]), b: apply(path[4],path[5]) });
    }
  }
  const periods: TimetableOutput["periods"] = [];
  for (const [day, label] of dayLabels.entries()) {
    const y = label.y;
    for (const [slot, header] of headers.entries()) {
      const time = words.find((word) => near(word.x, header.x) && word.y < header.y && word.y > y && clockRange.test(word.text));
      const times = time?.text.match(clockRange);
      const vertical = lines.filter(({a,b}) => near(a.x,b.x) && y > Math.min(a.y,b.y) && y < Math.max(a.y,b.y)).map(({a}) => a.x);
      const horizontal = lines.filter(({a,b}) => near(a.y,b.y) && header.x > Math.min(a.x,b.x) && header.x < Math.max(a.x,b.x)).map(({a}) => a.y);
      const left = Math.max(...vertical.filter(x => x < header.x));
      const right = Math.min(...vertical.filter(x => x > header.x));
      const bottom = Math.max(...horizontal.filter(v => v < y));
      const top = Math.min(...horizontal.filter(v => v > y));
      if (!times || ![left,right,bottom,top].every(Number.isFinite)) return null;
      const cell = words.filter((word) => word.x > left && word.x < right && word.y > bottom && word.y < top)
        .sort((a,b) => b.y-a.y || a.x-b.x).map((word) => word.text).join(" ");
      if (!cell) continue;
      const name = labels.find((key) => cell.toLowerCase() === key || cell.toLowerCase().startsWith(key + " "));
      if (!name) return null;
      periods.push({ day: DAYS[day], slot: slot + 1, start_time: times[1], end_time: times[2],
        subject_key: SUBJECT_KEYS[name], subject_text: cell.slice(0,name.length), teacher: cell.slice(name.length).trim() || null });
    }
  }
  return periods.length >= 20 ? { is_timetable: true, class_name: foundClass, what_i_saw: foundClass, periods, problems: [] } : null;
}
