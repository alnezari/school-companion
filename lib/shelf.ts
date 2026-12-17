import type { Match } from "./book-recognition";
import { coverUrls } from "./cover-urls";
import { recentRead, type SessionScope } from "./launch";
import { supabase } from "./supabase/client";

export type Book = {
  id: string;
  title: string;
  cover_path: string;
  total_pages: number;
  current_page: number;
  completed_at: string | null;
  started_at: string;
  cover?: string;
  lookup_status?: string;
  metadata?: Match | null;
  isbn?: string | null;
};

export const shelf = recentRead(async () => {
  const { data, error } = await supabase()
    .from("reading_books")
    .select("*")
    .order("started_at", { ascending: false });
  if (error) throw error;
  return data as Book[];
});

const photos = new WeakMap<
  SessionScope,
  {
    paths: string;
    until: number;
    urls: Promise<Map<string, string>>;
  }
>();

export function photoLinks(scope: SessionScope, books: Book[]) {
  const paths = books
    .filter((b) => b.metadata?.frontPhoto && b.cover_path)
    .map((b) => b.cover_path)
    .sort();
  const key = JSON.stringify(paths);
  const cached = photos.get(scope);
  if (cached && cached.paths === key && cached.until > Date.now())
    return cached.urls;
  if (!paths.length) {
    photos.delete(scope);
    return Promise.resolve(new Map<string, string>());
  }
  const urls = supabase()
    .storage.from("book-covers")
    .createSignedUrls(paths, 3600)
    .then(({ data, error }) => {
      if (error || !data) throw error || Error("No photo links");
      const links = new Map<string, string>();
      for (const item of data)
        if (item.path && item.signedUrl) links.set(item.path, item.signedUrl);
      if (links.size < paths.length && photos.get(scope)?.urls === urls)
        photos.delete(scope);
      return links;
    });
  photos.set(scope, { paths: key, until: Date.now() + 50 * 60000, urls });
  urls.catch(() => {
    if (photos.get(scope)?.urls === urls) photos.delete(scope);
  });
  return urls;
}

export function firstShelves(books: Book[]) {
  const done = books
    .filter((b) => b.completed_at)
    .sort((a, b) =>
      String(b.completed_at).localeCompare(String(a.completed_at)),
    );
  const active = books.filter((b) => !b.completed_at);
  return { done, active };
}

const warmed = new WeakSet<Book[]>();

export async function prepareShelf(scope: SessionScope) {
  const books = await shelf.read(scope);
  if (warmed.has(books)) return;
  warmed.add(books);
  const { done, active } = firstShelves(books);
  const visible = [...done.slice(0, 10), ...active.slice(0, 6)];
  // Only existing public catalog IDs, never ISBN fallbacks or uploaded photos.
  for (const b of visible) {
    if (
      b.lookup_status !== "matched" ||
      b.metadata?.frontPhoto ||
      !b.metadata?.coverId
    )
      continue;
    const image = new Image();
    image.fetchPriority = "low";
    image.referrerPolicy = "no-referrer";
    image.src = coverUrls(null, b.metadata)[0];
  }
  await photoLinks(scope, books);
}
