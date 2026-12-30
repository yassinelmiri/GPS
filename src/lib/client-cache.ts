const CACHE_PREFIX = "traksyla:cache:";
const SCOPE_KEY = "traksyla:cache-scope";
const MAX_ENTRY_BYTES = 600_000;
const MAX_TOTAL_BYTES = 3_200_000;
const MAX_STALE_MS = 24 * 60 * 60 * 1000;

type CacheEntry = { savedAt: number; body: string; status: number; statusText: string; contentType: string };

function storageKeys(prefix = CACHE_PREFIX) {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  return keys;
}

export function clearFleetLocalCache() {
  if (typeof window === "undefined") return;
  try {
    for (const key of storageKeys()) localStorage.removeItem(key);
    localStorage.removeItem(SCOPE_KEY);
  } catch { /* Storage may be unavailable or restricted. */ }
}

function clearScopeCache(scope: string) {
  try {
    for (const key of storageKeys(CACHE_PREFIX + scope + ":")) localStorage.removeItem(key);
  } catch { /* Storage may be unavailable or restricted. */ }
}

function makeResponse(entry: CacheEntry) {
  return new Response(entry.body, {
    status: entry.status,
    statusText: entry.statusText,
    headers: { "Content-Type": entry.contentType, "X-TRAKSYLA-Cache": "HIT" },
  });
}

function saveEntry(key: string, entry: CacheEntry) {
  try {
    const value = JSON.stringify(entry);
    if (value.length > MAX_ENTRY_BYTES) return;
    localStorage.setItem(key, value);
    let keys = storageKeys();
    let total = keys.reduce((sum, item) => sum + (localStorage.getItem(item)?.length ?? 0), 0);
    while (total > MAX_TOTAL_BYTES && keys.length > 1) {
      const oldest = keys
        .map(item => {
          try { return { key: item, savedAt: (JSON.parse(localStorage.getItem(item) || "{}") as Partial<CacheEntry>).savedAt ?? 0 }; }
          catch { return { key: item, savedAt: 0 }; }
        })
        .filter(item => item.key !== key)
        .sort((a, b) => a.savedAt - b.savedAt)[0];
      if (!oldest) break;
      total -= localStorage.getItem(oldest.key)?.length ?? 0;
      localStorage.removeItem(oldest.key);
      keys = keys.filter(item => item !== oldest.key);
    }
  } catch { /* Quota or privacy mode: continue with network data. */ }
}

function readEntry(key: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry;
    if (!entry || typeof entry.body !== "string" || !Number.isFinite(entry.savedAt)) return null;
    if (Date.now() - entry.savedAt > MAX_STALE_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return entry;
  } catch {
    return null;
  }
}

export function installFleetApiCache(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const originalFetch = window.fetch.bind(window);
  const networkFetch = async (input: RequestInfo | URL, init?: RequestInit) => originalFetch(input, init);
  const cacheableUrl = (url: URL) =>
    url.origin === window.location.origin &&
    url.pathname.startsWith("/api/") &&
    !/\/auth\/|\/ingest|\/download|\/export|signed|token/i.test(url.pathname) &&
    !(url.pathname === "/api/gps/positions" && url.searchParams.get("history") === "1");

  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let url: URL;
    try {
      const rawUrl = input instanceof Request ? input.url : input instanceof URL ? input.toString() : input;
      url = new URL(rawUrl, window.location.origin);
    } catch {
      return networkFetch(input, init);
    }
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();

    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) {
      return networkFetch(input, init);
    }

    let scope = "";
    try { scope = localStorage.getItem(SCOPE_KEY) || ""; } catch { return networkFetch(input, init); }
    if (method !== "GET") {
      const response = await networkFetch(input, init);
      if (response.ok && scope) clearScopeCache(scope);
      return response;
    }
    if (!cacheableUrl(url) || (!scope && url.pathname !== "/api/dashboard/summary")) return networkFetch(input, init);

    const key = CACHE_PREFIX + scope + ":" + url.pathname + url.search;
    const cached = readEntry(key);
    const now = Date.now();
    const isLivePosition = url.pathname === "/api/gps/positions";
    const freshFor = isLivePosition ? 8_000 : 60_000;

    const refresh = async () => {
      try {
        const response = await networkFetch(input, init);
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return response;
        const body = await response.clone().text();
        if (body.length > MAX_ENTRY_BYTES) return response;
        let targetScope = scope;
        if (url.pathname === "/api/dashboard/summary") {
          try {
            const data = JSON.parse(body) as { cacheScope?: string };
            if (data.cacheScope && data.cacheScope !== scope) {
              clearFleetLocalCache();
              targetScope = data.cacheScope;
              localStorage.setItem(SCOPE_KEY, targetScope);
            }
          } catch { /* Invalid JSON is not cached. */ }
        }
        saveEntry(CACHE_PREFIX + targetScope + ":" + url.pathname + url.search, {
          savedAt: Date.now(), body, status: response.status, statusText: response.statusText,
          contentType: response.headers.get("content-type") || "application/json",
        });
        return response;
      } catch (error) {
        throw error;
      }
    };

    if (cached && now - cached.savedAt <= freshFor) return makeResponse(cached);
    if (cached) {
      void refresh().catch(() => undefined);
      return makeResponse(cached);
    }
    try {
      return await refresh();
    } catch (error) {
      if (cached) return makeResponse(cached);
      throw error;
    }
  }) as typeof window.fetch;

  return () => { window.fetch = originalFetch; };
}
