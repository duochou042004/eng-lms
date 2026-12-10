// A failed dynamic import: Chromium, Firefox, WebKit, and Vite's CSS preload of a lazy chunk.
const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|Unable to preload CSS/i

/** A route module that could not load (T-M2.12 scope 2); `RouteError` treats any route error while offline alike. */
export function isChunkLoadError(error: unknown) {
  return error instanceof Error && CHUNK_ERROR.test(error.message)
}

export const isOffline = () => globalThis.navigator?.onLine === false

/**
 * Whether a shell's route module (the tutor or student shell) failed to load in this document (T-M2.39 (d)). React
 * Router keeps a rejected `lazy()` for the router's life, and every start page sits under a shell, so after such a failure
 * only a full document load can reach the start page again.
 */
let shellFailed = false

/** Wraps a shell module import: a rejection is remembered, then rethrown to the route's error boundary. */
export async function loadShell<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load()
  } catch (error) {
    shellFailed = true
    throw error
  }
}

export const shellChunkFailed = () => shellFailed
