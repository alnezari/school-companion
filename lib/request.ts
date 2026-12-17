/** Compare against the external host, even when Next builds the URL using an internal address. */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  const protocol = new URL(request.url).protocol;
  return origin === protocol + "//" + host;
}
