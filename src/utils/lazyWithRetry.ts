import { lazy, type ComponentType, type LazyExoticComponent } from "react";

const RELOAD_STORAGE_KEY = "juem_chunk_reload_at";
const RELOAD_COOLDOWN_MS = 15_000;
const RETRY_DELAYS_MS = [300, 800, 1500];

function isChunkLoadError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes("failed to fetch dynamically imported module") ||
    lower.includes("importing a module script failed") ||
    lower.includes("error loading dynamically imported module") ||
    lower.includes("loading chunk") ||
    lower.includes("loading css chunk") ||
    (err instanceof TypeError && lower.includes("fetch"))
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        const mod = await importer();
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.removeItem(RELOAD_STORAGE_KEY);
          } catch {}
        }
        return mod;
      } catch (err) {
        lastError = err;
        if (!isChunkLoadError(err) || attempt === RETRY_DELAYS_MS.length) {
          break;
        }
        await sleep(RETRY_DELAYS_MS[attempt]);
      }
    }

    if (typeof window !== "undefined" && isChunkLoadError(lastError)) {
      try {
        const lastReloadRaw = window.sessionStorage.getItem(RELOAD_STORAGE_KEY);
        const lastReload = lastReloadRaw ? Number(lastReloadRaw) : 0;
        const now = Date.now();
        if (!lastReload || now - lastReload > RELOAD_COOLDOWN_MS) {
          window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      } catch {}
    }

    throw lastError;
  });
}
