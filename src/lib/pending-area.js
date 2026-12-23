// The zip code someone typed before signing in, kept for this tab only so sign-in can finish the job.
const KEY = 'pending-alert-area';

export function savePendingArea(area) { try { sessionStorage.setItem(KEY, JSON.stringify(area)); } catch { /* private mode: they type it again */ } }
export function readPendingArea() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } }
export function clearPendingArea() { try { sessionStorage.removeItem(KEY); } catch { /* nothing to clear */ } }
