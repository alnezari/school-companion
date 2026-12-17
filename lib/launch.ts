// One in-memory entry per signed-in session. A replaced session cannot reuse
// another user's data, including in-flight requests and private photo links.
export type SessionScope = { user: string };

export function recentRead<T>(fetchData: () => Promise<T>, ttl = 15000) {
  const entries = new WeakMap<
    SessionScope,
    { until: number; request: Promise<T> }
  >();
  function read(scope: SessionScope, refresh = false) {
    const current = entries.get(scope);
    if (!refresh && current && Date.now() < current.until)
      return current.request;
    const request = fetchData();
    entries.set(scope, { until: Date.now() + ttl, request });
    request.catch(() => {
      if (entries.get(scope)?.request === request) entries.delete(scope);
    });
    return request;
  }
  return { read, invalidate: (scope: SessionScope) => entries.delete(scope) };
}
