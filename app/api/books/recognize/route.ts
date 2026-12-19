import { sameOrigin } from "@/lib/request";
import { NextResponse } from "next/server";
import { familyUser } from "@/lib/supabase/server";
export const runtime = "nodejs";
const norm = (s: string) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
async function json(url: string) {
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "SchoolCompanionReading/1.0" },
    });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}
function synopsis(value: unknown) {
  if (typeof value !== "string") return;
  const text = value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text || /[<>]|https?:|www\./i.test(text)) return;
  if (text.length <= 240) return text;
  return text.slice(0, 240).replace(/\s*\S+$/, "") + "…";
}

function isbn10(isbn: string) {
  if (!isbn.startsWith("978")) return "";
  const base = isbn.slice(3, 12);
  const check =
    (11 - ([...base].reduce((n, d, i) => n + Number(d) * (10 - i), 0) % 11)) %
    11;
  return base + (check === 10 ? "X" : String(check));
}
const pages = (n: unknown) =>
  typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 10000
    ? n
    : undefined;
export async function POST(req: Request) {
  if (!sameOrigin(req))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await familyUser()))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const body = await req.json();
    const title =
      typeof body.title === "string" ? body.title.slice(0, 300).trim() : "";
    const raw = typeof body.isbn === "string" ? body.isbn : "";
    const isbn =
      /^97[89]\d{10}$/.test(raw) &&
      [...raw].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10 ===
        0
        ? raw
        : "";
    if (!title && !isbn) return NextResponse.json({ match: null });
    const q = new URLSearchParams({
      fields: "title,author_name,isbn,subject,cover_i,language",
      limit: "8",
    });
    q.set(isbn ? "isbn" : "title", isbn || title);
    const short = isbn10(isbn);
    const ids = [isbn, short].filter(Boolean);
    const same = (v: unknown) =>
      typeof v === "string" &&
      ids.includes(v.replace(/[^0-9X]/gi, "").toUpperCase());
    const [ol, edition, g, bookData] = await Promise.all([
      json("https://openlibrary.org/search.json?" + q),
      isbn
        ? json("https://openlibrary.org/isbn/" + isbn + ".json")
        : Promise.resolve(null),
      json(
        "https://www.googleapis.com/books/v1/volumes?" +
          new URLSearchParams({
            q: isbn ? "isbn:" + isbn : "intitle:" + title,
            maxResults: "20",
          }),
      ),
      isbn
        ? json(
            "https://openlibrary.org/api/books?" +
              new URLSearchParams({
                bibkeys: "ISBN:" + isbn,
                jscmd: "data",
                format: "json",
              }),
          )
        : Promise.resolve(null),
    ]);
    const exact = bookData?.["ISBN:" + isbn];
    const oh = (ol?.docs || []).filter((d: any) =>
      isbn ? d.isbn?.some(same) : norm(d.title || "") === norm(title),
    );
    const d = oh.length === 1 ? oh[0] : null;
    let gh = (g?.items || []).filter((x: any) =>
      isbn
        ? x.volumeInfo?.industryIdentifiers?.some((i: any) =>
            same(i.identifier),
          )
        : norm(x.volumeInfo?.title || "") === norm(title),
    );
    if (isbn && short && !gh.length && !edition?.title && !exact?.title && !d) {
      const alt = await json(
        "https://www.googleapis.com/books/v1/volumes?" +
          new URLSearchParams({ q: "isbn:" + short, maxResults: "20" }),
      );
      gh = (alt?.items || []).filter((x: any) =>
        x.volumeInfo?.industryIdentifiers?.some((i: any) => same(i.identifier)),
      );
    }
    const titles = new Set(gh.map((x: any) => norm(x.volumeInfo?.title || "")));
    const counts = new Set(
      gh.map((x: any) => pages(x.volumeInfo?.pageCount)).filter(Boolean),
    );
    const item =
      gh.length === 1
        ? gh[0]
        : isbn && gh.length > 1 && titles.size === 1 && counts.size <= 1
          ? [...gh].sort(
              (a: any, b: any) =>
                Number(!!b.volumeInfo?.imageLinks) +
                Number(!!b.volumeInfo?.pageCount) +
                Number(!!b.volumeInfo?.authors?.length) -
                Number(!!a.volumeInfo?.imageLinks) -
                Number(!!a.volumeInfo?.pageCount) -
                Number(!!a.volumeInfo?.authors?.length),
            )[0]
          : null;
    const v = item?.volumeInfo;
    if (!d && !v && !edition?.title && !exact?.title)
      return NextResponse.json({ match: null });
    let authors = exact?.authors?.length
      ? exact.authors.map((a: any) => a.name).filter(Boolean)
      : d?.author_name?.length
        ? d.author_name
        : v?.authors || [];
    if (!authors.length && edition?.authors?.length) {
      const rows = await Promise.all(
        edition.authors
          .slice(0, 3)
          .map((x: any) =>
            typeof x.key === "string" && /^\/authors\/OL\d+A$/.test(x.key)
              ? json("https://openlibrary.org" + x.key + ".json")
              : null,
          ),
      );
      authors = rows.map((x: any) => x?.name).filter(Boolean);
    }
    return NextResponse.json({
      match: {
        title: edition?.title || exact?.title || v?.title || d?.title,
        // Only reuse the description of an ISBN match from the existing lookup.
        // Return plain text and reject links or markup that cannot be displayed.
        description: isbn ? synopsis(v?.description) : undefined,
        authors,
        subjects: [
          ...new Set([
            ...(v?.categories || []),
            ...(exact?.subjects || []).map((s: any) => s.name).filter(Boolean),
            ...(d?.subject || []),
          ]),
        ].slice(0, 5),
        isbn: isbn || undefined,
        pages: isbn
          ? pages(edition?.number_of_pages) ||
            pages(exact?.number_of_pages) ||
            pages(v?.pageCount)
          : undefined,
        coverId: edition?.covers?.find((n: number) => n > 0) || d?.cover_i,
        googleId: v?.imageLinks ? item.id : undefined,
        language:
          edition?.languages?.[0]?.key?.split("/").pop() ||
          v?.language ||
          (d?.language?.length === 1 ? d.language[0] : undefined),
      },
    });
  } catch {
    return NextResponse.json({ match: null }, { status: 400 });
  }
}
