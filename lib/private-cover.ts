// Only owner-supplied photos enter storage. Never treat a catalog match as a licence.
import { supabase } from "./supabase/client";

export async function coverPath(blob: Blob) {
  if (blob.type !== "image/jpeg" || !blob.size || blob.size > 2097152)
    throw Error("Invalid cover");
  const bytes = await blob.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return (
    "v1/" +
    Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") +
    ".jpg"
  );
}

export async function saveCover(photo: Blob) {
  const path = await coverPath(photo);
  const bucket = supabase().storage.from("book-covers");
  const { error } = await bucket.upload(path, photo, {
    contentType: "image/jpeg",
    cacheControl: "3600",
    upsert: false,
  });
  // A lost response or a retry can mean the immutable object already exists.
  // Read it back before publishing the pointer. Never delete on ambiguous failure.
  const { data } = await bucket.download(path);
  if (!data || (await coverPath(data)) !== path)
    throw error || Error("Cover verification failed");
  return path;
}
