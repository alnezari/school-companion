"use client";
import { Pilot, Celebration } from "@/components/Pilot";
import { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Mark, KidTop, kidBtn } from "@/components/KidTop";
import { useLang } from "@/lib/lang";
import { enter, TAP, QUICK } from "@/lib/motion";
import {
  scanPhoto,
  validISBN,
  lookupBook,
  categoryFor,
  type Match,
} from "@/lib/book-recognition";
import { BusyOverlay } from "@/components/BusyOverlay";
import { supabase } from "@/lib/supabase/client";
import { AdminLock, useAdmin } from "@/components/AdminMode";
import { saveCover } from "@/lib/private-cover";
import {
  type Book,
  firstShelves,
  isNewBook,
  shelf,
  photoLinks,
  forgetPhotos,
} from "@/lib/shelf";
const parentAction =
  "min-h-12 rounded-xl bg-paper px-3 py-2 text-sm font-semibold text-ink-2 disabled:opacity-50";
const primary =
  "min-h-14 rounded-2xl bg-green px-5 py-3 font-display text-xl font-extrabold text-white shadow-sm disabled:opacity-50";
const field =
  "mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-lg font-semibold text-ink";
async function compress(file: File): Promise<Blob> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 16 * 1024 * 1024
  )
    throw Error("Invalid photo");
  const url = URL.createObjectURL(file);
  try {
    const im = new Image();
    im.src = url;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Image timed out")), 10000);
      im.decode()
        .then(resolve, reject)
        .finally(() => clearTimeout(timer));
    });
    if (
      !im.naturalWidth ||
      im.naturalWidth * im.naturalHeight > 50000000 ||
      Math.max(im.naturalWidth, im.naturalHeight) > 12000
    )
      throw Error("Invalid size");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1100 / Math.max(im.width, im.height));
    canvas.width = Math.max(1, Math.round(im.width * scale));
    canvas.height = Math.max(1, Math.round(im.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Camera image unavailable");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Image could not be saved"))),
        "image/jpeg",
        0.82,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
// Display the matched catalog image directly. Never send titles, ISBNs or
// photo paths, including while a private photo is still being signed.
function catalogCover(match?: Match | null) {
  const id = match?.coverId;
  if (!id || !Number.isSafeInteger(id) || id < 1 || match?.frontPhoto)
    return undefined;
  return `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`;
}
function CoverImage({
  fallback,
  renew,
  title,
  cls,
  deferred,
}: {
  fallback?: string;
  renew?: () => void;
  title: string;
  cls: string;
  deferred?: boolean;
}) {
  const [i, setI] = useState(0);
  const src = i === 0 ? fallback : undefined;
  return src ? (
    <img
      key={src}
      src={src}
      decoding="async"
      referrerPolicy="no-referrer"
      loading={deferred ? "lazy" : "eager"}
      fetchPriority={deferred ? "low" : "auto"}
      onError={() => {
        setI(1);
        renew?.();
      }}
      alt={title}
      className={cls}
    />
  ) : (
    <span className="flex h-full min-h-24 w-full items-center justify-center p-3 text-green/50">
      <svg
        viewBox="0 0 48 48"
        className="w-1/2 max-w-14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      >
        <path d="M24 12C18 7 10 7 5 9v29c7-2 13-1 19 3 6-4 12-5 19-3V9c-5-2-13-2-19 3Zm0 0v29M11 17l7 1m-7 7 7 1m12-8 7-1m-7 9 7-1" />
      </svg>
    </span>
  );
}
function Heart({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-8 w-8"
      fill={filled ? "#E64B56" : "#FFF"}
      stroke={filled ? "#E64B56" : "#D9DFE7"}
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M12 21S3 15.5 3 8.9C3 3.8 9.2 2.2 12 6.5c2.8-4.3 9-2.7 9 2.4C21 15.5 12 21 12 21Z" />
    </svg>
  );
}
function Cover({
  b,
  deferred,
  renew,
}: {
  b: Book;
  deferred?: boolean;
  renew: (b: Book) => void;
}) {
  const src = b.cover_path
    ? b.cover
    : b.lookup_status === "matched"
      ? catalogCover(b.metadata)
      : undefined;
  return (
    <div className="relative aspect-[3/4] overflow-hidden rounded-e-xl rounded-s-sm bg-green-soft shadow-md">
      <CoverImage
        key={b.id + (src || "")}
        deferred={deferred}
        fallback={src}
        renew={b.cover_path ? () => renew(b) : undefined}
        title={b.title}
        cls="h-full w-full object-contain"
      />
      <span className="absolute inset-y-0 start-0 w-1.5 bg-black/15" />
      {b.lookup_status !== "matched" && (
        <span
          title="Book information not confirmed"
          className="absolute end-1 top-1 grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-red font-bold text-white"
        >
          !
        </span>
      )}
    </div>
  );
}
function ShelfPages({
  title,
  books,
  render,
  empty,
  active = false,
}: {
  title: string;
  books: Book[];
  render: (b: Book, deferred: boolean) => React.ReactNode;
  empty: string;
  active?: boolean;
}) {
  const [lang] = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [columns, setColumns] = useState(5);
  const size = active ? 1 : columns;
  const count = Math.ceil(books.length / size);
  function offset(el: HTMLDivElement, dot: number) {
    if (active) return dot * el.clientWidth;
    const end = el.scrollWidth - el.clientWidth;
    const steps = books.length - size;
    return steps > 0 ? end * Math.min(1, (dot * size) / steps) : 0;
  }
  const sync = useCallback(
    (el: HTMLDivElement) => {
      const end = el.scrollWidth - el.clientWidth;
      const fraction = end ? Math.min(1, Math.abs(el.scrollLeft) / end) : 0;
      const start = fraction * Math.max(0, books.length - size);
      const last = Math.max(0, count - 1);
      const next =
        start >= (size * (last - 1) + books.length - size) / 2
          ? last
          : Math.round(start / size);
      setIndex(next);
    },
    [books.length, count, size],
  );
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (!active)
        setColumns(
          Number(getComputedStyle(el).getPropertyValue("--columns")) || 5,
        );
      sync(el);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [active, sync]);
  return (
    <motion.section
      aria-label={title}
      {...enter(active ? 1 : 2)}
      className="pp-shelf"
    >
      <div className="pp-shelf-head">
        <h2 className="pp-section">
          {title} <span>{books.length}</span>
        </h2>
      </div>
      <div className={active && count ? "pp-reader" : undefined}>
        <div
          ref={ref}
          className={active || !count ? "pp-track" : "pp-track pp-finished"}
          onScroll={({ currentTarget }) => sync(currentTarget)}
        >
          {books.map((book, i) => (
            <div key={book.id} className={active ? "pp-reading" : undefined}>
              {render(book, active ? i !== index : i >= size)}
            </div>
          ))}
          {!count && (
            <p className="pp-card w-full p-4 text-center text-ink-2">{empty}</p>
          )}
        </div>
        {active && count > 0 && (
          <div className="pp-seat" aria-hidden="true">
            <Pilot pose="read" />
          </div>
        )}
      </div>
      {count > 1 && (
        <div className="pp-pips">
          {Array.from({ length: count }, (_, i) => (
            <button
              type="button"
              key={books[i * size].id}
              aria-label={
                lang === "ar"
                  ? "الصفحة " + (i + 1) + " من " + count
                  : "Page " + (i + 1) + " of " + count
              }
              aria-current={index === i ? "page" : undefined}
              onClick={() => {
                const el = ref.current;
                if (el)
                  el.scrollTo({
                    left: (lang === "ar" ? -1 : 1) * offset(el, i),
                  });
              }}
            />
          ))}
        </div>
      )}
    </motion.section>
  );
}

function DifficultyMark({
  value,
  label,
  selected = false,
}: {
  value: string;
  label: string;
  selected?: boolean;
}) {
  const tone =
    value === "easy"
      ? "bg-green-soft text-green"
      : value === "medium"
        ? "bg-orange-soft text-orange"
        : "bg-red-soft text-red";
  return (
    <span
      className={
        "inline-flex w-[5.5rem] max-w-full flex-col items-center gap-1 rounded-[0.85rem] px-1 py-2 " +
        (selected ? tone : "text-ink-2")
      }
    >
      <span className="flex h-5 items-end gap-1">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            style={{ height: n * 5 + 4 }}
            className={
              "w-2 rounded-sm " +
              (n <= (value === "easy" ? 1 : value === "medium" ? 2 : 3)
                ? "bg-current"
                : "bg-current opacity-15")
            }
          />
        ))}
      </span>
      <span className="text-sm font-bold">{label}</span>
    </span>
  );
}
export default function Books() {
  const [lang] = useLang();
  const tr = useCallback(
    (en: string, ar: string) => (lang === "ar" ? ar : en),
    [lang],
  );
  const { unlocked: parent, scope } = useAdmin();
  const [editBook, setEditBook] = useState<Book | null>(null),
    [editRating, setEditRating] = useState(false),
    [reopen, setReopen] = useState(false),
    [enteringPages, setEnteringPages] = useState(false),
    [spark, setSpark] = useState<string | null>(null);

  useEffect(() => {
    if (!spark) return;
    const t = setTimeout(() => setSpark(null), 1800);
    return () => clearTimeout(t);
  }, [spark]);
  const [books, setBooks] = useState<Book[]>([]),
    [loading, setLoading] = useState(true),
    [errorText, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"home" | "new" | "read">("home"),
    [selected, setSelected] = useState<Book | null>(null),
    [page, setPage] = useState(""),
    [title, setTitle] = useState(""),
    [total, setTotal] = useState(""),
    [photo, setPhoto] = useState<Blob | null>(null),
    [preview, setPreview] = useState(""),
    [celebrate, setCelebrate] = useState(false),
    [scanning, setScanning] = useState(false);
  const [addedBook, setAddedBook] = useState<string | null>(null);
  const [savePrompt, setSavePrompt] = useState(false);
  const [progressAward, setProgressAward] = useState<{
    title: string;
    pages: number;
  } | null>(null);
  const reducedMotion = useReducedMotion();
  const [direction, setDirection] = useState(0);
  const [modalReturn, setModalReturn] = useState<"home" | "new">("home");
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const frontInput = useRef<HTMLInputElement>(null);
  const [isbn, setIsbn] = useState(""),
    [match, setMatch] = useState<Match | null>(null),
    [retrying, setRetrying] = useState(false);
  const scanId = useRef(0);
  const [editing, setEditing] = useState(false),
    [duplicate, setDuplicate] = useState<Book | null>(null);
  const [category, setCategory] = useState(""),
    [subjects, setSubjects] = useState(""),
    [language, setLanguage] = useState(""),
    [words, setWords] = useState(""),
    [level, setLevel] = useState("");
  const [author, setAuthor] = useState(""),
    [confirmDelete, setConfirmDelete] = useState(false),
    [flipped, setFlipped] = useState(false),
    [hearts, setHearts] = useState(0),
    [difficulty, setDifficulty] = useState(""),
    [ratingBook, setRatingBook] = useState<Book | null>(null);
  const request = useRef(0);
  const renewed = useRef(new Set<string>());
  function renew(b: Book) {
    if (!scope || renewed.current.has(b.cover_path)) return;
    renewed.current.add(b.cover_path);
    forgetPhotos(scope);
    void load(false);
  }
  const draftId = useRef("");
  const saving = useRef(false);
  const loadError = "Could not load all books or covers. Please try again.";
  const error =
    errorText === loadError
      ? tr(loadError, "تعذر تحميل بعض الكتب أو الأغلفة، حاول مرة أخرى.")
      : errorText;
  const load = useCallback(
    async (refresh = true) => {
      if (!scope) return;
      const id = ++request.current;
      setError("");
      try {
        const rows = await shelf.read(scope, refresh);
        if (id !== request.current) return;
        setBooks((old) => {
          const signed = new Map(old.map((b) => [b.cover_path, b.cover]));
          return rows.map((b) => ({ ...b, cover: signed.get(b.cover_path) }));
        });
        setLoading(false);
        // Never wait for storage before showing reading progress.
        const links = await photoLinks(scope, rows);
        if (id !== request.current) return;
        function attach(b: Book) {
          const cover = links.get(b.cover_path);
          return cover ? { ...b, cover } : b;
        }
        setBooks(rows.map(attach));
        setSelected((b) => b && attach(b));
        setEditBook((b) => b && attach(b));
        if (rows.some((b) => b.cover_path && !links.has(b.cover_path)))
          throw Error("Missing photo");
      } catch {
        if (request.current === id) setError(loadError);
      } finally {
        if (request.current === id) setLoading(false);
      }
    },
    [scope],
  );
  useEffect(() => {
    setBooks([]);
    setLoading(true);
    void load(false);
    return () => {
      request.current++;
    };
  }, [load]);
  useEffect(() => {
    function refresh() {
      if (!document.hidden && mode === "home" && !busy) void load();
    }
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", resume);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", resume);
    };
  }, [load, mode, busy]);
  useEffect(() => {
    if (parent) return;
    setReopen(false);
    setConfirmDelete(false);
    if (editBook) {
      setEditBook(null);
      setMode("home");
    }
    if (editRating) {
      setEditRating(false);
      setRatingBook(null);
      setCelebrate(false);
    }
  }, [parent, editBook, editRating]);
  useEffect(() => {
    if (!photo) {
      setPreview("");
      return;
    }
    const u = URL.createObjectURL(photo);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);
  function fillMetadata(m: Match | null) {
    setCategory(m?.category || categoryFor(m?.subjects || []));
    setSubjects(m?.subjects?.join(", ") || "");
    setLanguage(m?.language || "");
    setWords(m?.wordCount ? String(m.wordCount) : "");
    setLevel(m?.readingLevel || "");
  }
  async function findISBN(code: string, id: number) {
    if (id !== scanId.current) return;
    const existing = books.find(
      (b) => b.isbn === code && b.id !== editBook?.id,
    );
    if (existing) {
      setError("");
      setDuplicate(existing);
      return;
    }
    const m = await lookupBook("", code);
    if (id !== scanId.current) return;
    if (!m) {
      if (!match) setIsbn(code);
      setError(tr("No book found for this ISBN.", "لا يوجد كتاب بهذا الرقم."));
      return;
    }
    setIsbn(code);
    setMatch(m);
    setEditing(false);
    fillMetadata(m);
    setTitle(m.title);
    setAuthor(m.authors.join(", "));
    setTotal(m.pages ? String(m.pages) : "");
  }
  async function capture(file?: File) {
    if (!file) return;
    const id = ++scanId.current;
    setError("");
    setScanning(true);
    try {
      const scanned = await scanPhoto(file);
      if (id !== scanId.current) return;
      if (!scanned.isbn) {
        setError(tr("Could not read the barcode.", "تعذرت قراءة الباركود."));
        return;
      }
      await findISBN(scanned.isbn, id);
    } catch {
      if (id === scanId.current)
        setError(
          tr(
            "Could not find the book. Enter it manually.",
            "تعذر العثور على الكتاب. أدخله يدوياً.",
          ),
        );
    } finally {
      if (id === scanId.current) setScanning(false);
    }
  }
  function enterISBN() {
    const code = window.prompt(tr("Enter ISBN (13 digits)", "أدخل رقم ISBN"));
    if (!code) return;
    const clean = code.replace(/[^0-9]/g, "");
    if (!validISBN(clean)) {
      setError(tr("Invalid ISBN.", "رقم ISBN غير صحيح."));
      return;
    }
    const id = ++scanId.current;
    setError("");
    setScanning(true);
    void findISBN(clean, id)
      .catch(() => {
        if (id === scanId.current)
          setError(tr("Could not find the book.", "تعذر العثور على الكتاب."));
      })
      .finally(() => {
        if (id === scanId.current) setScanning(false);
      });
  }
  function start() {
    draftId.current = crypto.randomUUID();
    setEditBook(null);
    fillMetadata(null);
    ++scanId.current;
    setScanning(false);
    setError("");
    setEditing(false);

    setPhoto(null);
    setTitle("");
    setTotal("");
    setIsbn("");
    setMatch(null);
    setAuthor("");
    setMode("new");
  }
  async function retry(b: Book) {
    if (retrying) return;
    setRetrying(true);
    try {
      const m = await lookupBook(b.title, b.isbn || "");
      if (!m) throw Error("Lookup unavailable");
      const patch = {
        lookup_status: m ? "matched" : "unmatched",
        metadata: m
          ? {
              ...b.metadata,
              title: m.title,
              description: m.description,
              authors: m.authors,
              subjects: m.subjects,
              category: categoryFor(m.subjects) || undefined,
              language: m.language,
              isbn: m.isbn,
              coverId: m.coverId,
              googleId: m.googleId,
            }
          : b.metadata,
      };
      const { data, error } = await supabase()
        .from("reading_books")
        .update(patch)
        .eq("id", b.id)
        .eq("revision", b.revision)
        .select("revision")
        .single();
      if (error || !data) throw Error("Update failed");
      setSelected({ ...b, ...patch, revision: data.revision });
      if (scope) shelf.invalidate(scope);
      await load();
    } catch {
      setError(
        tr(
          "Lookup unavailable. Reading is unaffected.",
          "البحث غير متاح. يمكنك متابعة القراءة.",
        ),
      );
    } finally {
      setRetrying(false);
    }
  }

  async function add() {
    if (saving.current || scanning) return;
    saving.current = true;
    try {
      await submitBook();
    } finally {
      saving.current = false;
    }
  }
  async function submitBook() {
    if (editBook) {
      await updateBook();
      return;
    }
    if (
      busy ||
      !title.trim() ||
      !Number.isInteger(Number(total)) ||
      Number(total) < 1 ||
      Number(total) > 10000
    )
      return;
    ++scanId.current;
    setScanning(false);
    setBusy(true);
    setError("");
    const sb = supabase();
    const id = (draftId.current ||= crypto.randomUUID());
    try {
      if (isbn) {
        const existing = books.find((b) => b.isbn === isbn);
        if (existing) {
          setDuplicate(existing);
          return;
        }
      }
      const path = photo ? await saveCover(photo) : "";
      const r = await sb.from("reading_books").insert({
        id,
        title: title.trim(),
        cover_path: path,
        total_pages: Number(total),
        isbn: isbn || null,
        metadata: {
          title: title.trim(),
          authors: author.trim() ? [author.trim()] : [],
          subjects: subjects
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          category: category.trim() || undefined,
          language: language.trim() || undefined,
          wordCount:
            words && Number.isInteger(Number(words)) && Number(words) > 0
              ? Number(words)
              : undefined,
          readingLevel: level.trim() || undefined,
          description: match?.isbn === isbn ? match?.description : undefined,
          coverId: match?.coverId,
          googleId: match?.googleId,
          frontPhoto: !!photo,
        },
        lookup_status: match ? "matched" : "unmatched",
      });
      if (r.error) {
        const { data: existing } = await sb
          .from("reading_books")
          .select("title,cover_path,isbn,total_pages")
          .eq("id", id)
          .maybeSingle();
        if (
          !existing ||
          existing.title !== title.trim() ||
          existing.cover_path !== path ||
          existing.isbn !== (isbn || null) ||
          existing.total_pages !== Number(total)
        )
          throw r.error;
      }
      setAddedBook(title.trim());
      setMode("home");
      if (scope) shelf.invalidate(scope);
      await load();
    } catch {
      setError(
        tr("Could not save. Please try again.", "تعذر الحفظ، حاول مرة أخرى."),
      );
    } finally {
      setBusy(false);
    }
  }
  function beginEdit(b: Book) {
    if (!parent || b.completed_at) return;
    ++scanId.current;
    setScanning(false);
    setError("");
    setEditBook(b);
    setTitle(b.title);
    setAuthor(b.metadata?.authors?.join(", ") || "");
    setTotal(String(b.total_pages));
    setIsbn(b.isbn || "");
    setMatch(b.lookup_status === "matched" ? b.metadata || null : null);
    fillMetadata(b.metadata || null);
    setEditing(true);

    setPhoto(null);
    setMode("new");
  }
  async function updateBook() {
    const b = editBook;
    if (
      !parent ||
      !b ||
      busy ||
      !title.trim() ||
      !Number.isInteger(Number(total)) ||
      Number(total) <= b.current_page ||
      Number(total) > 10000
    ) {
      setError(
        tr(
          "Total pages must be greater than pages already read.",
          "يجب أن يكون العدد أكبر من الصفحات المقروءة.",
        ),
      );
      return;
    }
    if (books.some((x) => isbn && x.isbn === isbn && x.id !== b.id)) {
      setError(tr("Already in your library", "الكتاب موجود في مكتبتك"));
      return;
    }
    setBusy(true);
    setError("");
    const sb = supabase();
    try {
      const path = photo ? await saveCover(photo) : b.cover_path;
      const metadata = {
        ...b.metadata,
        title: title.trim(),
        authors: author.trim() ? [author.trim()] : [],
        subjects: subjects
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        category: category.trim() || undefined,
        language: language.trim() || undefined,
        wordCount:
          words && Number.isInteger(Number(words)) && Number(words) > 0
            ? Number(words)
            : undefined,
        readingLevel: level.trim() || undefined,
        description:
          isbn && match?.isbn === isbn
            ? match.description
            : isbn === b.isbn
              ? b.metadata?.description
              : undefined,
        coverId: photo ? undefined : match?.coverId,
        googleId: photo ? undefined : match?.googleId,
        frontPhoto: !!photo || !!b.metadata?.frontPhoto,
      };
      const { data, error } = await sb
        .from("reading_books")
        .update({
          title: title.trim(),
          total_pages: Number(total),
          isbn: isbn || null,
          metadata,
          cover_path: path,
          lookup_status: match ? "matched" : "unmatched",
        })
        .eq("id", b.id)
        .eq("revision", b.revision)
        .eq("current_page", b.current_page)
        .is("completed_at", null)
        .select("id");
      if (error || !data?.length) {
        throw Error("Update failed");
      }
      if (scope && photo) forgetPhotos(scope);
      setEditBook(null);
      setMode("home");
      if (scope) shelf.invalidate(scope);
      await load();
    } catch {
      setError(
        tr("Could not save. Please try again.", "تعذر الحفظ، حاول مرة أخرى."),
      );
    } finally {
      setBusy(false);
    }
  }
  function beginRating(b: Book) {
    if (!parent || !b.completed_at) return;
    setRatingBook(b);
    setHearts(b.metadata?.enjoyment || 0);
    setDifficulty(
      b.metadata?.difficulty === "hard"
        ? "difficult"
        : b.metadata?.difficulty || "",
    );
    setEditRating(true);
    setError("");
    setCelebrate(true);
  }
  async function returnToNewBooks() {
    if (!parent || !selected?.completed_at || busy || retrying || !scope)
      return;
    setBusy(true);
    setError("");
    try {
      const b = selected;
      const { data, error } = await supabase()
        .from("reading_books")
        .update({
          current_page: 0,
          completed_at: null,
          metadata: {
            ...b.metadata,
            readingStarted: undefined,
            enjoyment: undefined,
            difficulty: undefined,
          },
        })
        .eq("id", b.id)
        .eq("revision", b.revision)
        .eq("current_page", b.current_page)
        .not("completed_at", "is", null)
        .select("id");
      if (error || !data?.length) throw Error("Update failed");
      setReopen(false);
      setSelected(null);
      setMode("home");
      shelf.invalidate(scope);
      await load();
      requestAnimationFrame(() => {
        const card = document.getElementById("new-" + b.id)?.closest("button");
        card?.focus({ preventScroll: true });
        card?.scrollIntoView({
          inline: "start",
          block: "nearest",
          behavior: reducedMotion ? "instant" : "smooth",
        });
      });
    } catch {
      setError(
        tr(
          "Could not return the book. Reopen the Library and try again.",
          "تعذّرت إعادة الكتاب. افتح المكتبة وحاول مجددًا.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  function open(b: Book) {
    setModalReturn(mode === "new" ? "new" : "home");
    setDirection(0);
    setFlipped(false);
    setEnteringPages(false);
    setReopen(false);
    setConfirmDelete(false);
    setSelected(b);
    setPage(String(b.current_page));
    setError("");
    setMode("read");
  }
  async function save() {
    if (
      busy ||
      !selected ||
      page === "" ||
      !Number.isInteger(Number(page)) ||
      Number(page) < selected.current_page ||
      Number(page) === 0 ||
      Number(page) > selected.total_pages
    )
      return;
    setBusy(true);
    setError("");
    try {
      const { data: updated, error } = await supabase().rpc(
        "record_reading_page",
        {
          p_book: selected.id,
          p_page: Number(page),
          p_expected: selected.current_page,
        },
      );
      if (error || updated?.current_page !== Number(page))
        throw Error("Save failed");
      if (
        Number(page) === selected.total_pages &&
        selected.current_page !== selected.total_pages
      ) {
        setEditRating(false);
        setRatingBook({ ...selected, ...updated });
        setHearts(0);
        setDifficulty("");
        setCelebrate(true);
      } else if (Number(page) > selected.current_page) {
        setProgressAward({
          title: selected.title,
          pages: Number(page) - selected.current_page,
        });
      }
      setSavePrompt(false);
      setMode("home");
      if (scope) shelf.invalidate(scope);
      await load();
    } catch {
      setError(
        tr(
          "Could not save progress. Please refresh and try again.",
          "تعذر حفظ التقدم. حدث الصفحة وحاول مجدداً.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function removeBook() {
    if (!parent || !selected || selected.completed_at || busy) return;
    setBusy(true);
    try {
      const sb = supabase();
      const { data, error } = await sb
        .from("reading_books")
        .delete()
        .eq("id", selected.id)
        .eq("revision", selected.revision)
        .is("completed_at", null)
        .select("id");
      if (error || !data?.length) throw Error("Delete failed");
      if (scope) forgetPhotos(scope);
      setSelected(null);
      setConfirmDelete(false);
      setMode("home");
      if (scope) shelf.invalidate(scope);
      await load();
    } catch {
      setError(tr("Could not delete this book.", "تعذر حذف الكتاب."));
    } finally {
      setBusy(false);
    }
  }
  async function rate() {
    if (
      !ratingBook ||
      busy ||
      !hearts ||
      !difficulty ||
      (editRating && !parent)
    )
      return;
    setBusy(true);
    try {
      const sb = supabase();
      const { data, error: err } = await sb
        .from("reading_books")
        .update({
          metadata: {
            ...ratingBook.metadata,
            enjoyment: hearts || undefined,
            difficulty: difficulty || undefined,
          },
        })
        .eq("id", ratingBook.id)
        .eq("revision", ratingBook.revision)
        .not("completed_at", "is", null)
        .select("id")
        .single();
      if (err || !data) throw Error("Rating changed");
      setCelebrate(false);
      setRatingBook(null);
      setEditRating(false);
      setMode("home");
      if (scope) shelf.invalidate(scope);
      await load();
      if (!editRating) {
        setSpark(ratingBook.id);
        requestAnimationFrame(() =>
          document.getElementById("finished-" + ratingBook.id)?.scrollIntoView({
            block: "nearest",
            inline: "nearest",
            behavior: reducedMotion ? "auto" : "smooth",
          }),
        );
      }
    } catch {
      setError(tr("Could not save rating. Try again.", "تعذر حفظ التقييم."));
    } finally {
      setBusy(false);
    }
  }
  const { done, active, fresh } = firstShelves(books);
  const isNew = selected && isNewBook(selected);
  const showNewBook = isNew && !enteringPages;
  const group = selected?.completed_at ? done : isNew ? fresh : active;
  const index = group.findIndex((b) => b.id === selected?.id);
  const pct = selected
    ? Math.max(
        0,
        Math.min(100, ((Number(page) || 0) / selected.total_pages) * 100),
      )
    : 0;
  const savedPct = selected
    ? (selected.current_page / selected.total_pages) * 100
    : 0;
  const closeBook = useCallback(
    (discard = false) => {
      if (busy || retrying || confirmDelete) return;
      if (
        !discard &&
        selected &&
        !selected.completed_at &&
        Number(page) !== selected.current_page
      ) {
        setSavePrompt(true);
        return;
      }
      setSavePrompt(false);
      setError("");
      setSelected(null);
      setMode(modalReturn);
    },
    [busy, retrying, confirmDelete, modalReturn, page, selected],
  );
  const formCover =
    preview || (editBook?.cover_path ? editBook.cover : catalogCover(match));
  function moveBook(delta: number) {
    if (busy || retrying || confirmDelete || !selected) return;
    const b = group[index + delta];
    if (!b) return;
    if (!selected.completed_at && Number(page) !== selected.current_page) {
      setSavePrompt(true);
      return;
    }
    setDirection(delta * (lang === "ar" ? -1 : 1));
    setSelected(b);
    setPage(String(b.current_page));
    setFlipped(false);
    setEnteringPages(false);
    setReopen(false);
    setError("");
  }
  useEffect(() => {
    if (mode !== "read" && !addedBook) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mode === "read") {
        if (reopen) {
          if (!busy) setReopen(false);
        } else closeBook();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = old;
      window.removeEventListener("keydown", onKey);
    };
  }, [mode, addedBook, closeBook, reopen, busy]);

  const showShelves =
    mode === "home" || (mode === "read" && modalReturn === "home");
  return (
    <main className="pp pp-library" data-shelves={showShelves || undefined}>
      <KidTop
        actions={<AdminLock />}
        art="library"
        title={
          mode === "new"
            ? editBook
              ? tr("Edit Book", "تعديل الكتاب")
              : tr("Add a New Book", "إضافة كتاب جديد")
            : tr("My Library", "مكتبتي")
        }
      />
      <div className="pp-wrap">
        <input
          ref={frontInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) {
              const seq = ++scanId.current;
              setScanning(true);
              try {
                const result = await compress(f);
                if (seq === scanId.current) setPhoto(result);
              } catch {
                if (seq === scanId.current)
                  setError(tr("Could not read photo.", "تعذر قراءة الصورة."));
              } finally {
                if (seq === scanId.current) setScanning(false);
              }
            }
          }}
        />
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void capture(f);
          }}
        />
        {error && mode !== "read" && (
          <p role="alert" className="mb-3 rounded-xl bg-red-soft p-3 text-red">
            {error}{" "}
            <button
              className="underline"
              onClick={() => (mode === "home" ? void load() : setError(""))}
            >
              {mode === "home"
                ? tr("Retry", "إعادة المحاولة")
                : tr("Dismiss", "إغلاق")}
            </button>
          </p>
        )}
        {showShelves && (
          <>
            {loading ? (
              <p className="text-center">…</p>
            ) : (
              <>
                <motion.div {...enter(0)} className="pp-card pp-overview">
                  <div className="pp-total">
                    <Mark name="book" />
                    <div>
                      {books.reduce((n, b) => n + b.current_page, 0)}{" "}
                      {tr("pages read", "صفحات مقروءة")}
                      {books.length > 0 && (
                        <small className="mt-1 block text-sm font-semibold text-ink-2">
                          {tr("Reading goal", "هدف القراءة")} · {done.length}{" "}
                          {tr("of", "من")} {books.length}
                        </small>
                      )}
                    </div>
                  </div>
                  <motion.button
                    data-motion-press
                    whileTap={TAP}
                    onClick={start}
                    className="pp-alt"
                  >
                    <Mark name="plus" />
                    {tr("New Book", "كتاب جديد")}
                  </motion.button>
                </motion.div>
                <ShelfPages
                  active
                  title={tr("Currently Reading", "أقرأ الآن")}
                  key={"reading-" + active.length}
                  books={active}
                  empty={
                    fresh.length
                      ? tr(
                          "Pick a book from New Books to start reading.",
                          "اختر كتابًا من الكتب الجديدة لبدء القراءة.",
                        )
                      : tr(
                          "Add a new book to get started.",
                          "أضف كتابًا جديدًا للبدء.",
                        )
                  }
                  render={(b, deferred) => (
                    <button
                      key={b.id}
                      onClick={() => open(b)}
                      id={"reading-" + b.id}
                      className="pp-card pp-read"
                    >
                      <div className="pp-cover">
                        <Cover renew={renew} b={b} deferred={deferred} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-2 font-display text-xl font-extrabold">
                          <bdi>{b.title}</bdi>
                        </h3>
                        <div className="mt-1 flex items-center justify-between gap-2 text-sm">
                          <span>
                            {b.current_page} {tr("out of", "من")}{" "}
                            {b.total_pages} {tr("pages", "صفحة")}
                          </span>
                          <span className="font-display text-xl font-extrabold text-green">
                            {Math.round((b.current_page / b.total_pages) * 100)}
                            %
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-valuenow={b.current_page}
                          aria-valuemin={0}
                          aria-valuemax={b.total_pages}
                          className="mt-2 h-3 overflow-hidden rounded-full bg-green-soft"
                        >
                          <div
                            className="smooth-progress h-full rounded-full bg-green"
                            style={{
                              width:
                                (b.current_page / b.total_pages) * 100 + "%",
                            }}
                          />
                        </div>
                        <span className="pp-main">
                          {tr("Update page", "تحديث الصفحة")}
                          <Mark name="arrow" />
                        </span>
                      </div>
                    </button>
                  )}
                />
                {[fresh, done].map((row, i) => (
                  <ShelfPages
                    key={(i ? "done-" : "new-") + row.length}
                    title={
                      i
                        ? tr("Finished Books", "الكتب المكتملة")
                        : tr("New Books", "كتب جديدة")
                    }
                    books={row}
                    empty={
                      i
                        ? tr(
                            "Your finished books will live here!",
                            "ستجد كتبك المكتملة هنا!",
                          )
                        : tr(
                            "Books you add will appear here.",
                            "ستظهر الكتب التي تضيفها هنا.",
                          )
                    }
                    render={(b, deferred) => (
                      <button
                        key={b.id}
                        onClick={() => open(b)}
                        className="mx-auto w-full max-w-[148px] min-w-0 text-center"
                      >
                        <motion.div
                          id={(i ? "finished-" : "new-") + b.id}
                          className="relative"
                          animate={
                            spark === b.id && !reducedMotion
                              ? { scale: [1, 1.04, 1] }
                              : { scale: 1 }
                          }
                          transition={{ duration: 0.5 }}
                        >
                          <Cover renew={renew} b={b} deferred={deferred} />
                          {!!i && (
                            <span
                              role="img"
                              aria-label={tr("Completed", "مكتمل")}
                              className="pointer-events-none absolute start-1 -top-1 w-[24%] min-w-5 max-w-8"
                              style={{
                                filter:
                                  "drop-shadow(1px 2px 2px rgba(91,57,0,.38))",
                              }}
                            >
                              <svg
                                viewBox="0 0 40 50"
                                className="block w-full"
                                aria-hidden="true"
                              >
                                <defs>
                                  <linearGradient
                                    id={"gold-" + b.id}
                                    x1="0%"
                                    y1="0%"
                                    x2="15%"
                                    y2="100%"
                                  >
                                    <stop offset="0%" stopColor="#FFDA31" />
                                    <stop offset="35%" stopColor="#FFC107" />
                                    <stop offset="100%" stopColor="#E69A00" />
                                  </linearGradient>
                                </defs>
                                <path
                                  d="M6 1.5H34Q38 1.5 38 6V46Q38 48 36 47L20 38 4 47Q2 48 2 46V6Q2 1.5 6 1.5Z"
                                  fill={"url(#gold-" + b.id + ")"}
                                  stroke="#D99A08"
                                  strokeWidth="1.1"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M6 4H34Q35 4 35 6"
                                  fill="none"
                                  stroke="#FFF3A2"
                                  strokeOpacity=".8"
                                  strokeWidth="1.8"
                                  strokeLinecap="round"
                                />
                                <path
                                  d="m11 23 6 6 12-14"
                                  fill="none"
                                  stroke="#FFFFFF"
                                  strokeWidth="4.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </span>
                          )}
                          {spark === b.id && !reducedMotion && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 z-10"
                            >
                              {Array.from({ length: 12 }, (_, i) => (
                                <motion.span
                                  key={i}
                                  className="absolute left-1/2 top-1/2 rounded-full bg-amber-400"
                                  style={{
                                    width: i % 3 === 0 ? 7 : 4,
                                    height: i % 3 === 0 ? 7 : 4,
                                  }}
                                  initial={{
                                    x: 0,
                                    y: 0,
                                    opacity: 1,
                                    scale: 0.6,
                                  }}
                                  animate={{
                                    x: Math.cos((i * Math.PI) / 6) * 65,
                                    y: Math.sin((i * Math.PI) / 6) * 85,
                                    opacity: [1, 1, 0],
                                    scale: [0.6, 1.4, 0.5],
                                  }}
                                  transition={{
                                    duration: 1.2,
                                    delay: (i % 3) * 0.08,
                                  }}
                                />
                              ))}
                            </span>
                          )}
                        </motion.div>
                        <span className="mt-1 block truncate font-semibold">
                          {b.title}
                        </span>
                      </button>
                    )}
                  />
                ))}
              </>
            )}
          </>
        )}
        {(mode === "new" || (mode === "read" && modalReturn === "new")) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
            className="mx-auto grid max-w-lg gap-3 rounded-3xl bg-white p-4 shadow-sm"
          >
            <button
              type="button"
              disabled={busy || scanning}
              onClick={() => frontInput.current?.click()}
              className="relative grid min-h-40 place-items-center rounded-2xl bg-green-soft p-3 font-bold text-green"
            >
              {formCover ? (
                <>
                  <CoverImage
                    key={formCover}
                    fallback={formCover}
                    title={title || "Book cover"}
                    cls="max-h-44 rounded-lg"
                  />
                  <span className="absolute end-3 top-3 rounded-full bg-white px-3 py-2 text-sm shadow-sm">
                    {tr("Change cover", "تغيير الغلاف")}
                  </span>
                </>
              ) : (
                <span className="pp-add-cover">
                  <Mark name="camera" />
                  {tr("Choose book cover", "اختر غلاف الكتاب")}
                </span>
              )}
            </button>
            <div className="pp-scan-row">
              <button
                type="button"
                disabled={busy || scanning}
                onClick={() => input.current?.click()}
                className="pp-alt pp-scan"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                >
                  <path d="M3 7V4h4m10 0h4v3M3 17v3h4m10 0h4v-3M6 8v8m3-8v8m3-8v8m4-8v8m2-8v8" />
                </svg>
                {tr("Scan ISBN", "مسح الباركود")}
              </button>
              {!match && (
                <button
                  type="button"
                  disabled={busy || scanning}
                  className="pp-alt pp-scan"
                  onClick={enterISBN}
                >
                  <Mark name="keys" />
                  {tr("Enter ISBN", "إدخال ISBN")}
                </button>
              )}
            </div>
            {
              <>
                {match && !editing && total && (
                  <div className="grid gap-2 rounded-2xl bg-paper p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-xl font-extrabold">
                          {title}
                        </h2>
                        <p className="text-sm text-ink-2">{author}</p>
                      </div>
                      <button
                        type="button"
                        className="text-sm font-bold text-green"
                        onClick={() => setEditing(true)}
                      >
                        {tr("Edit", "تعديل")}
                      </button>
                    </div>
                    {total && (
                      <p className="text-sm text-ink-2">
                        {total} {tr("pages", "صفحة")}
                      </p>
                    )}
                  </div>
                )}
                {(!match || editing || !total) && (
                  <>
                    <label className="text-xs font-semibold text-ink-2">
                      {tr("Book title", "عنوان الكتاب")}
                      <input
                        required
                        maxLength={300}
                        className={field}
                        value={title}
                        onChange={(e) => {
                          setTitle(e.target.value);
                        }}
                      />
                    </label>
                    <label className="text-xs font-semibold text-ink-2">
                      {tr("Total pages", "عدد الصفحات")}
                      <input
                        required
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={10000}
                        className={field}
                        value={total}
                        onChange={(e) => setTotal(e.target.value)}
                      />
                    </label>
                    <details className="grid gap-3">
                      <summary className="cursor-pointer py-3 font-bold text-green">
                        {tr("More details", "تفاصيل إضافية")}
                      </summary>
                      <div className="grid gap-3">
                        <label className="text-xs font-semibold text-ink-2">
                          {tr("Author", "المؤلف")}
                          <input
                            className={field}
                            value={author}
                            onChange={(e) => setAuthor(e.target.value)}
                          />
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            [tr("Category", "التصنيف"), category, setCategory],
                            [tr("Language", "اللغة"), language, setLanguage],
                            [
                              tr("Reading level", "مستوى القراءة"),
                              level,
                              setLevel,
                            ],
                            [tr("Word count", "عدد الكلمات"), words, setWords],
                          ].map(([label, value, setter], i) => (
                            <label
                              key={i}
                              className="min-w-0 text-xs font-semibold text-ink-2"
                            >
                              {label as string}
                              <input
                                className={field + " text-base"}
                                type={i === 3 ? "number" : "text"}
                                min={i === 3 ? 1 : undefined}
                                value={value as string}
                                onChange={(e) =>
                                  (setter as (s: string) => void)(
                                    e.target.value,
                                  )
                                }
                              />
                            </label>
                          ))}
                        </div>
                        <label className="text-xs font-semibold text-ink-2">
                          {tr(
                            "Subjects (comma separated)",
                            "الموضوعات (مفصولة بفواصل)",
                          )}
                          <input
                            className={field + " text-base"}
                            value={subjects}
                            onChange={(e) => setSubjects(e.target.value)}
                          />
                        </label>
                      </div>
                    </details>
                  </>
                )}
                <button
                  disabled={busy || scanning || !title.trim() || !total}
                  className={primary}
                >
                  {editBook
                    ? tr("Save changes", "حفظ التغييرات")
                    : tr("Add the book", "أضف الكتاب")}
                </button>
              </>
            }
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                ++scanId.current;
                setScanning(false);
                setError("");
                setEditBook(null);
                setMode("home");
              }}
              className={kidBtn}
            >
              {tr("Cancel", "إلغاء")}
            </button>
          </form>
        )}
        {mode === "read" && selected && (
          <div
            className="smooth-backdrop fixed inset-0 z-40 grid place-items-center bg-black/40 p-3"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeBook();
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={selected.title}
              className="smooth-dialog relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-xl"
            >
              <button
                type="button"
                aria-label={tr("Close book", "إغلاق الكتاب")}
                disabled={busy || retrying}
                className="absolute start-3 top-2 z-10 grid size-11 place-items-center rounded-full bg-paper"
                onClick={() => closeBook()}
              >
                <Mark name="close" />
              </button>
              <div className="absolute end-4 top-3 z-10 rounded-full bg-paper px-3 py-1 text-sm font-bold text-ink-2">
                {index + 1} / {group.length}
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.form
                  key={selected.id}
                  initial={{
                    opacity: 0,
                    x: reducedMotion ? 0 : direction * 16,
                  }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: reducedMotion ? 0 : -direction * 16 }}
                  transition={reducedMotion ? { duration: 0 } : QUICK}
                  onTouchStart={(e) => {
                    const el = e.target as HTMLElement;
                    if (el.closest("input,button[type=submit]")) {
                      touchStart.current = null;
                      return;
                    }
                    touchStart.current = {
                      x: e.touches[0].clientX,
                      y: e.touches[0].clientY,
                    };
                  }}
                  onTouchEnd={(e) => {
                    const t = touchStart.current;
                    touchStart.current = null;
                    if (!t) return;
                    const dx = e.changedTouches[0].clientX - t.x,
                      dy = e.changedTouches[0].clientY - t.y;
                    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5)
                      moveBook((dx < 0 ? 1 : -1) * (lang === "ar" ? -1 : 1));
                  }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!showNewBook && !selected.completed_at) void save();
                  }}
                  className="grid max-h-[90dvh] gap-3 overflow-y-auto p-5 pt-12 text-center [touch-action:pan-y]"
                >
                  <button
                    type="button"
                    aria-label={tr("Flip book cover", "اقلب غلاف الكتاب")}
                    aria-pressed={flipped}
                    onClick={() => setFlipped((v) => !v)}
                    className="mx-auto w-32 sm:w-36"
                  >
                    <motion.div
                      className="aspect-[3/4] overflow-hidden"
                      key={String(flipped)}
                      initial={reducedMotion ? false : { rotateY: 80 }}
                      animate={{ rotateY: 0 }}
                      transition={{ duration: 0.22 }}
                    >
                      {flipped ? (
                        <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl bg-paper p-3 text-start text-xs text-ink-2">
                          {[
                            [
                              tr("Category", "التصنيف"),
                              selected.metadata?.category,
                            ],
                            [
                              tr("Subjects", "الموضوعات"),
                              selected.metadata?.subjects?.join(", "),
                            ],
                            [
                              tr("Language", "اللغة"),
                              selected.metadata?.language,
                            ],
                            [
                              tr("Words", "الكلمات"),
                              selected.metadata?.wordCount,
                            ],
                            [
                              tr("Reading level", "مستوى القراءة"),
                              selected.metadata?.readingLevel,
                            ],
                          ]
                            .filter(([, v]) => v !== undefined && v !== "")
                            .map(([k, v]) => (
                              <p key={k} className="line-clamp-3">
                                <b>{k}: </b>
                                {v}
                              </p>
                            ))}
                          {!selected.metadata?.category &&
                            !selected.metadata?.subjects?.length &&
                            !selected.metadata?.language &&
                            !selected.metadata?.wordCount &&
                            !selected.metadata?.readingLevel && (
                              <p>
                                {tr(
                                  "No extra details",
                                  "لا توجد تفاصيل إضافية",
                                )}
                              </p>
                            )}
                        </div>
                      ) : (
                        <Cover renew={renew} b={selected} />
                      )}
                    </motion.div>
                    <span className="mt-1 block text-xs text-ink-2">↻</span>
                  </button>
                  <h2 className="font-display text-2xl font-extrabold">
                    {selected.title}
                  </h2>
                  {selected.metadata?.authors?.length ? (
                    <p className="text-sm text-ink-2">
                      {selected.metadata.authors.join(", ")}
                    </p>
                  ) : null}
                  {selected.lookup_status !== "matched" && (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => void retry(selected)}
                      className="rounded-xl bg-red-soft p-3 font-semibold text-red"
                    >
                      !{" "}
                      {retrying
                        ? tr("Searching…", "جاري البحث…")
                        : tr(
                            "Book not identified · Retry",
                            "لم يتم التعرف على الكتاب · حاول مجدداً",
                          )}
                    </button>
                  )}
                  {selected.completed_at ? (
                    <div className="grid gap-3 rounded-2xl bg-paper p-4">
                      <div className="font-display font-extrabold text-green">
                        ✓ {tr("Finished", "تمت القراءة")}
                      </div>
                      <div className="grid grid-cols-2 divide-x divide-line text-center">
                        <div>
                          <div className="font-display text-2xl font-extrabold">
                            {selected.total_pages}
                          </div>
                          <span className="text-xs text-ink-2">
                            {tr("Pages read", "صفحة مقروءة")}
                          </span>
                        </div>
                        <div>
                          <div className="font-semibold">
                            {new Date(selected.completed_at).toLocaleDateString(
                              lang,
                              {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              },
                            )}
                          </div>
                          <span className="text-xs text-ink-2">
                            {tr("Completed", "تاريخ الإنجاز")}
                          </span>
                        </div>
                      </div>
                      {selected.metadata?.enjoyment && (
                        <div className="flex justify-center gap-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Heart
                              key={n}
                              filled={n <= (selected.metadata?.enjoyment || 0)}
                            />
                          ))}
                        </div>
                      )}
                      {selected.metadata?.difficulty && (
                        <div className="mx-auto">
                          <DifficultyMark
                            selected
                            value={selected.metadata.difficulty}
                            label={
                              selected.metadata.difficulty === "easy"
                                ? tr("Easy", "سهل")
                                : selected.metadata.difficulty === "medium"
                                  ? tr("Just right", "مناسب")
                                  : tr("Hard", "صعب")
                            }
                          />
                        </div>
                      )}
                    </div>
                  ) : showNewBook ? (
                    <>
                      {selected.metadata?.description && (
                        <p
                          dir="auto"
                          className="rounded-2xl bg-paper p-4 text-start text-ink-2"
                        >
                          {selected.metadata.description}
                        </p>
                      )}
                      <p className="text-sm text-ink-2">
                        {selected.total_pages} {tr("pages", "صفحة")}
                      </p>
                      <button
                        type="button"
                        disabled={busy || retrying}
                        onClick={() => {
                          setFlipped(false);
                          setEnteringPages(true);
                        }}
                        className={primary}
                      >
                        {tr("Start reading", "ابدأ القراءة")}
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="rounded-2xl bg-paper p-4 text-start">
                        <div className="flex items-end justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-ink-2">
                              {tr("Pages read", "الصفحات المقروءة")}
                            </p>
                            <div className="flex items-baseline gap-1">
                              <input
                                aria-label={tr(
                                  "Pages read",
                                  "الصفحات المقروءة",
                                )}
                                type="number"
                                inputMode="numeric"
                                required
                                min={selected.current_page}
                                max={selected.total_pages}
                                value={page}
                                onChange={(e) => setPage(e.target.value)}
                                className="w-24 rounded-xl border border-line bg-white px-2 py-1 text-center font-display text-3xl font-extrabold text-green"
                              />
                              <span className="font-semibold text-ink-2">
                                {tr("out of", "من")} {selected.total_pages}
                              </span>
                            </div>
                          </div>
                          <span className="font-display text-3xl font-extrabold text-green">
                            {Math.round(pct)}%
                          </span>
                        </div>
                        <div className="relative mt-4 h-10" dir="ltr">
                          <div className="absolute inset-x-0 top-3 h-4 rounded-full bg-green-soft">
                            <div
                              className="absolute inset-y-0 left-0 rounded-full bg-green/70"
                              style={{ width: pct + "%" }}
                            />
                            <div
                              className="absolute inset-y-0 left-0 rounded-full bg-green"
                              style={{ width: savedPct + "%" }}
                            />
                            {selected.current_page > 0 && (
                              <span
                                title={tr("Last saved page", "آخر صفحة محفوظة")}
                                className="absolute -top-1 h-6 w-1 -translate-x-1/2 rounded-full bg-ink/60"
                                style={{ left: savedPct + "%" }}
                              />
                            )}
                          </div>
                          <input
                            aria-label={tr("Reading progress", "تقدم القراءة")}
                            type="range"
                            min={0}
                            max={selected.total_pages}
                            step={1}
                            value={Math.max(
                              selected.current_page,
                              Math.min(selected.total_pages, Number(page) || 0),
                            )}
                            onChange={(e) =>
                              setPage(
                                String(
                                  Math.max(
                                    selected.current_page,
                                    Number(e.target.value),
                                  ),
                                ),
                              )
                            }
                            className="absolute inset-0 h-10 w-full cursor-pointer appearance-none bg-transparent accent-green [touch-action:pan-x] [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:h-7 [&::-webkit-slider-thumb]:w-7 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-4 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-green [&::-webkit-slider-thumb]:shadow-md"
                          />
                        </div>
                      </div>
                      <button
                        disabled={busy || page === "" || Number(page) === 0}
                        className={primary}
                      >
                        {tr("Save & Close", "احفظ وأغلق")}
                      </button>
                    </>
                  )}
                  {parent && (
                    <div className="flex flex-wrap justify-center gap-2">
                      {selected.completed_at ? (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => beginRating(selected)}
                            className={parentAction}
                          >
                            {tr(
                              "Edit completion details",
                              "تعديل تفاصيل الإنجاز",
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setReopen(true)}
                            className={parentAction}
                          >
                            {tr(
                              "Return to New Books",
                              "إعادة إلى الكتب الجديدة",
                            )}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => beginEdit(selected)}
                            className={parentAction}
                          >
                            {tr("Edit book", "تعديل الكتاب")}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDelete(true)}
                            className={parentAction}
                          >
                            {tr("Delete book", "حذف الكتاب")}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {error && (
                    <p role="alert" className="text-sm text-red">
                      {error}
                    </p>
                  )}
                </motion.form>
              </AnimatePresence>
            </div>
          </div>
        )}
        {confirmDelete && selected && (
          <div className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="smooth-dialog w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl"
            >
              <h2 className="font-display text-xl font-extrabold">
                {tr(
                  "Are you sure you want to delete this book?",
                  "هل أنت متأكد من حذف الكتاب؟",
                )}
              </h2>
              <p className="my-3">{selected.title}</p>
              <div className="flex gap-3">
                <button
                  disabled={busy}
                  type="button"
                  className={kidBtn + " flex-1"}
                  onClick={() => setConfirmDelete(false)}
                >
                  {tr("Cancel", "إلغاء")}
                </button>
                <button
                  disabled={busy}
                  type="button"
                  className="flex-1 rounded-full bg-red p-3 font-bold text-white"
                  onClick={() => void removeBook()}
                >
                  {tr("Delete", "حذف")}
                </button>
              </div>
            </div>
          </div>
        )}
        {savePrompt && mode === "read" && (
          <div className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/30 p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="smooth-dialog grid w-full max-w-xs gap-3 rounded-3xl bg-white p-5 text-center shadow-xl"
            >
              <h2 className="font-display text-xl font-extrabold">
                {tr("Save your progress?", "حفظ تقدمك؟")}
              </h2>
              <p className="text-sm text-ink-2">
                {tr("You have unsaved pages.", "لديك صفحات غير محفوظة.")}
              </p>
              <button
                type="button"
                disabled={
                  busy ||
                  page === "" ||
                  !selected ||
                  !Number.isInteger(Number(page)) ||
                  Number(page) < selected.current_page ||
                  Number(page) > selected.total_pages
                }
                className={primary}
                onClick={() => void save()}
              >
                {tr("Save", "حفظ")}
              </button>
              <button
                type="button"
                disabled={busy}
                className={kidBtn}
                onClick={() => closeBook(true)}
              >
                {tr("Cancel changes", "إلغاء التغييرات")}
              </button>
              <button
                type="button"
                disabled={busy}
                className="text-sm text-ink-2"
                onClick={() => setSavePrompt(false)}
              >
                {tr("Keep editing", "متابعة التعديل")}
              </button>
              {error && <p className="text-sm text-red">{error}</p>}
            </div>
          </div>
        )}
        {progressAward && (
          <div className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ scale: reducedMotion ? 1 : 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="grid w-full max-w-sm gap-3 rounded-3xl bg-white p-5 text-center shadow-xl"
            >
              <div className="rounded-2xl bg-green-soft p-4">
                <div className="text-4xl">🌟</div>
                <h2 className="font-display text-2xl font-extrabold text-green">
                  {tr("Well done!", "أحسنت!")}
                </h2>
                <div className="my-2 font-display text-4xl font-extrabold text-green">
                  +{progressAward.pages}
                </div>
                <p className="font-semibold">
                  {tr("Pages read in", "صفحات قرأتها في")} {progressAward.title}
                </p>
              </div>
              <button
                disabled={busy}
                className={primary}
                onClick={() => setProgressAward(null)}
              >
                {tr("Done", "تم")}
              </button>
            </motion.div>
          </div>
        )}
        {celebrate && (
          <div className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/40 p-3">
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              className="grid max-h-[95dvh] w-full max-w-sm gap-3 overflow-y-auto rounded-3xl bg-white p-5 text-center shadow-xl"
            >
              {editRating ? (
                <div className="rounded-2xl bg-green-soft p-3">
                  <h2 className="font-display text-2xl font-extrabold">
                    {tr("Edit completion details", "تعديل تفاصيل الإنجاز")}
                  </h2>
                  <bdi>{ratingBook?.title}</bdi>
                </div>
              ) : (
                <Celebration heading={tr("Great reading!", "قراءة رائعة!")}>
                  {ratingBook && (
                    <>
                      <bdi>{ratingBook.title}</bdi> · {ratingBook.total_pages}{" "}
                      {tr("pages", "صفحة")}
                    </>
                  )}
                </Celebration>
              )}
              <p className="font-bold">{tr("Did you like it?", "هل أعجبك؟")}</p>
              <div className="flex justify-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    type="button"
                    key={n}
                    aria-label={tr(n + " hearts", "الإعجاب " + n + " من 5")}
                    aria-pressed={hearts === n}
                    onClick={() => setHearts(n)}
                    className="grid min-h-12 min-w-10 place-items-center active:scale-[.98]"
                  >
                    <Heart filled={n <= hearts} />
                  </button>
                ))}
              </div>
              <p className="font-bold">
                {tr("How was the reading?", "كيف كانت القراءة؟")}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ["easy", tr("Easy", "سهل")],
                  ["medium", tr("Just right", "مناسب")],
                  ["difficult", tr("Hard", "صعب")],
                ].map(([v, label]) => (
                  <button
                    type="button"
                    key={v}
                    aria-pressed={difficulty === v}
                    onClick={() => setDifficulty(v)}
                    className={
                      "pp-choice min-w-0 overflow-hidden rounded-2xl border " +
                      (difficulty === v
                        ? "border-current " +
                          (v === "easy"
                            ? "text-green"
                            : v === "medium"
                              ? "text-orange"
                              : "text-red")
                        : "border-line")
                    }
                  >
                    <DifficultyMark
                      value={v}
                      label={label}
                      selected={difficulty === v}
                    />
                  </button>
                ))}
              </div>
              {error && <p className="text-sm text-red">{error}</p>}
              <button
                disabled={busy || !hearts || !difficulty}
                className={primary}
                onClick={() => void rate()}
              >
                {tr("Done", "تم")}
              </button>
              {editRating && (
                <button
                  type="button"
                  disabled={busy}
                  className={parentAction}
                  onClick={() => {
                    setCelebrate(false);
                    setEditRating(false);
                    setRatingBook(null);
                  }}
                >
                  {tr("Cancel", "إلغاء")}
                </button>
              )}
            </motion.div>
          </div>
        )}
        {addedBook && (
          <div className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ scale: reducedMotion ? 1 : 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="grid w-full max-w-sm gap-3 rounded-3xl bg-white p-5 text-center shadow-xl"
            >
              <div className="rounded-2xl bg-green-soft p-4">
                <div className="text-4xl">🎉</div>
                <h2 className="font-display text-2xl font-extrabold text-green">
                  {tr("Congratulations!", "مبروك!")}
                </h2>
                <p className="mt-1 font-semibold">
                  {tr("You added a new book.", "أضفت كتاباً جديداً.")}
                </p>
                <p className="mt-2 font-display text-xl font-extrabold">
                  {addedBook}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                className={primary}
                onClick={() => setAddedBook(null)}
              >
                {tr("Done", "تم")}
              </button>
            </motion.div>
          </div>
        )}
        {duplicate && (
          <div className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/30 p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="smooth-dialog grid w-full max-w-xs gap-3 rounded-3xl bg-white p-5 text-center shadow-xl"
            >
              <h2 className="flex items-center justify-center gap-2 font-display text-xl font-extrabold text-ink">
                <span
                  aria-hidden="true"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-orange-soft text-lg font-extrabold text-orange"
                >
                  !
                </span>
                {tr("Already in your library", "الكتاب موجود في مكتبتك")}
              </h2>
              <p className="font-semibold">{duplicate.title}</p>
              <button
                type="button"
                className={primary}
                onClick={() => {
                  ++scanId.current;
                  setScanning(false);
                  setDuplicate(null);
                  setError("");
                  setMode("home");
                }}
              >
                {tr("Go back to library", "العودة للمكتبة")}
              </button>
            </div>
          </div>
        )}
        {reopen && parent && selected?.completed_at && (
          <div className="smooth-backdrop fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="smooth-dialog grid w-full max-w-sm gap-3 rounded-3xl bg-white p-5 text-center shadow-xl"
            >
              <h2 className="font-display text-xl font-extrabold">
                {tr("Return to New Books?", "إعادة الكتاب إلى الكتب الجديدة؟")}
              </h2>
              <p>
                {tr(
                  "This resets the book to 0 pages and clears its completion date and ratings.",
                  "سيعود عدد الصفحات المقروءة إلى صفر، وسيُحذف تاريخ الإكمال والتقييم.",
                )}
              </p>
              {error && <p className="text-sm text-red">{error}</p>}
              <button
                type="button"
                disabled={busy}
                className={primary}
                onClick={() => void returnToNewBooks()}
              >
                {tr("Return book", "إعادة الكتاب")}
              </button>
              <button
                type="button"
                disabled={busy}
                className={parentAction}
                onClick={() => setReopen(false)}
              >
                {tr("Cancel", "إلغاء")}
              </button>
            </div>
          </div>
        )}
        {scanning && (
          <BusyOverlay
            label={tr("Finding your book…", "جاري البحث عن الكتاب…")}
            slowLabel={tr("Still looking…", "ما زلنا نبحث…")}
            cancelLabel={tr("Continue manually", "متابعة يدوية")}
            onCancel={() => {
              ++scanId.current;
              setScanning(false);
            }}
          />
        )}
      </div>
    </main>
  );
}
