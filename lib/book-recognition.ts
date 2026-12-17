export type Match = {
  title: string;
  authors: string[];
  subjects: string[];
  isbn?: string;
  pages?: number;
  coverId?: number;
  googleId?: string;
  readingLevel?: string;
  category?: string;
  language?: string;
  wordCount?: number;
  enjoyment?: number;
  difficulty?: string;
  frontPhoto?: boolean;
};
export async function lookupBook(
  title: string,
  isbn: string,
): Promise<Match | null> {
  if (!title.trim() && !isbn) return null;
  try {
    const r = await fetch("/api/books/recognize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, isbn }),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return null;
    return (await r.json()).match || null;
  } catch {
    return null;
  }
}
export function validISBN(s: string) {
  return (
    /^97[89]\d{10}$/.test(s) &&
    [...s].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0
  );
}
// Decode only ISBN-compatible EAN-13, including reverse scanlines and angled images.
export async function scanPhoto(
  photo: Blob,
): Promise<{ isbn: string; title: string }> {
  const url = URL.createObjectURL(photo);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const { BrowserMultiFormatOneDReader } = await import("@zxing/browser");
    const reader = new BrowserMultiFormatOneDReader();
    const Native = (
      window as unknown as {
        BarcodeDetector?: new (options: { formats: string[] }) => {
          detect(source: HTMLCanvasElement): Promise<{ rawValue: string }[]>;
        };
      }
    ).BarcodeDetector;
    let native: InstanceType<NonNullable<typeof Native>> | undefined;
    try {
      if (Native) native = new Native({ formats: ["ean_13"] });
    } catch {}
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return { isbn: "", title: "" };
    // Start with inexpensive full-frame and center scans; preserve detail in crop retries.
    const attempts = [
      [0, 0, 1, 1, 0, 1600],
      [0.12, 0.22, 0.76, 0.56, 0, 2200],
      [0, 0, 1, 1, 90, 1600],
      [0.22, 0.12, 0.56, 0.76, 90, 2200],
      [0, 0, 1, 1, 180, 1800],
      [0, 0, 1, 1, 270, 1800],
      [0.1, 0.1, 0.8, 0.8, 15, 2000],
      [0.1, 0.1, 0.8, 0.8, -15, 2000],
      [0.1, 0.1, 0.8, 0.8, 45, 2000],
      [0.1, 0.1, 0.8, 0.8, -45, 2000],
      [0, 0, 1, 1, 0, 2600],
    ];
    const started = performance.now();
    for (const [x, y, cw, ch, angle, max] of attempts) {
      if (performance.now() - started > 4500) break;
      const sw = im.naturalWidth * cw,
        sh = im.naturalHeight * ch,
        scale = Math.min(1, max / Math.max(sw, sh));
      const w = Math.max(1, Math.round(sw * scale)),
        h = Math.max(1, Math.round(sh * scale)),
        rad = (angle * Math.PI) / 180;
      canvas.width = Math.ceil(
        Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad)),
      );
      canvas.height = Math.ceil(
        Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad)),
      );
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(rad);
      ctx.drawImage(
        im,
        im.naturalWidth * x,
        im.naturalHeight * y,
        sw,
        sh,
        -w / 2,
        -h / 2,
        w,
        h,
      );
      ctx.restore();
      if (native) {
        try {
          const hits = await native.detect(canvas);
          const hit = hits.find((v) => validISBN(v.rawValue));
          if (hit) return { isbn: hit.rawValue, title: "" };
        } catch {}
      }
      try {
        const code = reader.decodeFromCanvas(canvas).getText();
        if (validISBN(code)) return { isbn: code, title: "" };
      } catch {}
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    return { isbn: "", title: "" };
  } catch {
    return { isbn: "", title: "" };
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function coverUrls(isbn?: string | null, m?: Match | null) {
  return [
    ...(m?.coverId
      ? [
          "https://covers.openlibrary.org/b/id/" +
            m.coverId +
            "-L.jpg?default=false",
        ]
      : []),
    ...(isbn
      ? [
          "https://covers.openlibrary.org/b/isbn/" +
            encodeURIComponent(isbn) +
            "-L.jpg?default=false",
        ]
      : []),
    ...(m?.googleId
      ? [
          "https://books.google.com/books/content?id=" +
            encodeURIComponent(m.googleId) +
            "&printsec=frontcover&img=1&zoom=1",
        ]
      : []),
  ];
}
export const categories = [
  "Children's fiction",
  "Children's nonfiction",
  "Comics & graphic novels",
  "Fiction",
  "Nonfiction",
  "Poetry",
  "Other",
];
export function categoryFor(s: string[]) {
  const t = s.join(" ").toLowerCase();
  if (/graphic novel|comic|manga/.test(t)) return categories[2];
  if (/poetry|juvenile verse/.test(t)) return categories[5];
  if (/juvenile nonfiction|children.s nonfiction/.test(t)) return categories[1];
  if (
    /juvenile fiction|children.s fiction|picture book|children.s stor/.test(t)
  )
    return categories[0];
  if (/nonfiction|non-fiction/.test(t)) return categories[4];
  if (/fiction/.test(t)) return categories[3];
  return "";
}
