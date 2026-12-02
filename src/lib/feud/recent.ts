import { useSyncExternalStore } from "react";

// No accounts: the games you created or opened are remembered in this browser only.
export interface RecentGame {
  title: string;
  /** The code that was used (host/edit codes are secrets; they stay in this browser). */
  code: string;
  role: "edit" | "host" | "display";
  at: number;
}

const KEY = "siena-feud:recent:v1";
const MAX = 12;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function loadRecent(): RecentGame[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as RecentGame[]) : [];
    return Array.isArray(list) ? list.filter((g) => g && g.code && g.title) : [];
  } catch {
    return [];
  }
}

export function rememberGame(game: Omit<RecentGame, "at">): void {
  try {
    const rest = loadRecent().filter((g) => !(g.code === game.code && g.role === game.role));
    window.localStorage.setItem(KEY, JSON.stringify([{ ...game, at: Date.now() }, ...rest].slice(0, MAX)));
    emit();
  } catch {
    /* storage unavailable (private mode): fine, just not remembered */
  }
}

export function forgetGame(code: string, role: RecentGame["role"]): void {
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify(loadRecent().filter((g) => !(g.code === code && g.role === role))),
    );
    emit();
  } catch {
    /* ignore */
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
const snapshot = () => window.localStorage.getItem(KEY) ?? "";

/** Recent games for this browser; empty on the server and first paint, then live. */
export function useRecentGames(): RecentGame[] {
  const raw = useSyncExternalStore(subscribe, () => { try { return snapshot(); } catch { return ""; } }, () => "");
  try {
    const list = raw ? (JSON.parse(raw) as RecentGame[]) : [];
    return Array.isArray(list) ? list.filter((g) => g && g.code && g.title) : [];
  } catch {
    return [];
  }
}
