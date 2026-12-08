/** Shared developer switches. Diagnostics are hidden unless explicitly enabled at build time. */
export const DEBUG_FLAGS = {
  pipelineDiagnostics: process.env.NEXT_PUBLIC_PIPELINE_DIAGNOSTICS === "1",
  // Fingertip dots; `?dev=1` also shows them.
  visualDebug: process.env.NEXT_PUBLIC_VISUAL_DEBUG === "1",
} as const;

/**
 * `?dev=1` shows tracking debug, skips the welcome screen and lets the
 * tutorial skip its scan and sound waits. Local and preview builds only.
 */
export function isDevMode(): boolean {
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === "production") return false;
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("dev") === "1";
}
