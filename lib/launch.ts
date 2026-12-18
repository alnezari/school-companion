// Weak keys isolate reads (including signed URLs) by authenticated session.
export type SessionScope = { user: string };

export function recentRead<T>(
  fetchData: () => Promise<T>,
  ttl = 15000,
  partition = () => "",
) {
  type Entry = {
    until: number;
    request: Promise<T>;
    pending: boolean;
    key: string;
  };
  const entries = new WeakMap<SessionScope, Entry>();
  function read(scope: SessionScope, refresh = false) {
    const current = entries.get(scope);
    const key = partition();
    if (
      current?.key === key &&
      (current.pending || (!refresh && Date.now() < current.until))
    )
      return current.request;
    const request = fetchData();
    const entry = { until: 0, request, pending: true, key };
    entries.set(scope, entry);
    request.then(
      () => {
        entry.pending = false;
        entry.until = Date.now() + ttl;
      },
      () => {
        if (entries.get(scope) === entry) entries.delete(scope);
      },
    );
    return request;
  }
  return { read, invalidate: (scope: SessionScope) => entries.delete(scope) };
}
