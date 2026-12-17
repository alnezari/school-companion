import type { Match } from "./book-recognition";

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
