"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { getDisplayPayload, getEditPayload, getHostPayload, FeudError } from "./api";
import { getClient } from "./client";
import { POLL_MS_CONNECTED, POLL_MS_FALLBACK } from "./config";
import type { DisplayPayload } from "@/types/display";

export type LiveStatus = "loading" | "ready" | "missing" | "error";
export type LiveMode = "display" | "host" | "edit";

const fetchers: Record<LiveMode, (code: string) => Promise<DisplayPayload | null>> = {
  display: getDisplayPayload,
  host: getHostPayload,
  edit: getEditPayload,
};

/**
 * Loads a game and keeps it fresh. Updates arrive as tiny Broadcast pings sent by the
 * host's browser; a slow poll is the safety net (fast when the channel is not connected).
 */
export function useLivePayload(code: string, mode: LiveMode) {
  const [payload, setPayload] = useState<DisplayPayload | null>(null);
  const [status, setStatus] = useState<LiveStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastJson = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gameId = payload?.game.id ?? null;

  const refresh = useCallback(async () => {
    try {
      const next = await fetchers[mode](code);
      if (!next) {
        setStatus("missing");
        return;
      }
      const json = JSON.stringify(next);
      if (json !== lastJson.current) {
        lastJson.current = json;
        setPayload(next);
      }
      setStatus("ready");
      setError(null);
      setLastSyncAt(Date.now());
    } catch (e) {
      // keep showing the last good data; only surface an error if we have nothing yet
      setError(e instanceof FeudError ? e.message : "Connection problem.");
      setStatus((s) => (s === "ready" ? s : "error"));
    }
  }, [code, mode]);

  const refreshSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void refresh(), 40);
  }, [refresh]);

  useEffect(() => {
    lastJson.current = "";
    // Initial fetch: every setState inside refresh() runs after an await, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [refresh]);

  // Broadcast channel (listen for pings; hosts also send them)
  useEffect(() => {
    if (!gameId) return;
    const supabase = getClient();
    const channel = supabase.channel(`siena-feud:${gameId}`, {
      config: { broadcast: { self: false } },
    });
    channel
      .on("broadcast", { event: "state" }, refreshSoon)
      .subscribe((s) => setConnected(s === "SUBSCRIBED"));
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      setConnected(false);
      void supabase.removeChannel(channel);
    };
  }, [gameId, refreshSoon]);

  // Polling safety net (also re-sync when the tab becomes visible again)
  useEffect(() => {
    if (status === "missing") return;
    const id = setInterval(
      () => { if (!document.hidden) void refresh(); },
      connected ? POLL_MS_CONNECTED : POLL_MS_FALLBACK,
    );
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [connected, refresh, status]);

  /** Tell other screens something changed (call after a successful host action). */
  const ping = useCallback(() => {
    void channelRef.current?.send({ type: "broadcast", event: "state", payload: { t: Date.now() } });
  }, []);

  /** Apply a local (already-confirmed) change without waiting for the next sync. */
  const update = useCallback((fn: (p: DisplayPayload) => DisplayPayload) => {
    setPayload((p) => {
      if (!p) return p;
      const next = fn(p);
      lastJson.current = JSON.stringify(next);
      return next;
    });
  }, []);

  return { payload, status, error, connected, lastSyncAt, refresh, ping, update };
}
