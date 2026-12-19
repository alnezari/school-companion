import type { Match } from "./book-recognition";

import { recentRead, type SessionScope } from "./launch";
import { supabase } from "./supabase/client";

export type Book = {
  id: string;
  revision: number;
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

export function forgetPhotos(scope: SessionScope) {
  photos.delete(scope);
}

export function photoLinks(scope: SessionScope, books: Book[]) {
  const paths = [
    ...new Set(books.filter((b) => b.cover_path).map((b) => b.cover_path)),
  ].sort();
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

// A scan creates a zero-page book. Starting or reopening a book never
// awards a page, even when another device loads the shelf.
export function isNewBook(b: Book) {
  return !b.completed_at && b.current_page === 0 && !b.metadata?.readingStarted;
}

export function firstShelves(books: Book[]) {
  const done = books
    .filter((b) => b.completed_at)
    .sort((a, b) =>
      String(b.completed_at).localeCompare(String(a.completed_at)),
    );
  const unfinished = books.filter((b) => !b.completed_at);
  const active = unfinished.filter((b) => !isNewBook(b));
  const fresh = unfinished.filter(isNewBook);
  return { done, active, fresh };
}

export async function prepareShelf(scope: SessionScope) {
  await photoLinks(scope, await shelf.read(scope));
}
