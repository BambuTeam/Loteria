"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PollingStatus } from "@/components/ConnectionBadge";
import type { GameStateResponse } from "@/types/game";

export function useGamePolling(params: {
  gameId: string | null;
  intervalMs: number;
  enabled?: boolean;
}) {
  const { gameId, intervalMs, enabled = true } = params;
  const [data, setData] = useState<GameStateResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(gameId && enabled));
  const [status, setStatus] = useState<PollingStatus>("connecting");
  const [pollError, setPollError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const consecutiveErrorsRef = useRef(0);

  const fetchState = useCallback(
    async (isInitial = false) => {
      if (!gameId || !enabled) return;
      if (inFlightRef.current && !isInitial) return;

      inFlightRef.current = true;
      try {
        const res = await fetch(
          `/api/game/state?gameId=${encodeURIComponent(gameId)}`,
          {
            cache: "no-store",
          }
        );
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errBody.error || `HTTP ${res.status}`);
        }
        const json = (await res.json()) as GameStateResponse;
        setData(json);
        setStatus("connected");
        setPollError(null);
        consecutiveErrorsRef.current = 0;
      } catch (err) {
        consecutiveErrorsRef.current += 1;
        setStatus("offline");
        setPollError(err instanceof Error ? err.message : "Error de conexión");
      } finally {
        setLoading(false);
        inFlightRef.current = false;
      }
    },
    [gameId, enabled]
  );

  useEffect(() => {
    if (!gameId || !enabled) {
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setStatus("connecting");
    consecutiveErrorsRef.current = 0;
    fetchState(true);

    let tickCount = 0;
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      tickCount += 1;
      // Back off polling (every 4th tick) when server is returning repeated 500 errors
      if (consecutiveErrorsRef.current >= 2 && tickCount % 4 !== 0) {
        return;
      }
      fetchState(false);
    }, intervalMs);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchState(false);
      }
    };
    const onOnline = () => fetchState(false);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [gameId, enabled, intervalMs, fetchState]);

  const replaceData = useCallback((next: GameStateResponse) => {
    setData(next);
    setStatus("connected");
    setLoading(false);
  }, []);

  return {
    data,
    loading,
    status,
    pollError,
    refresh: () => fetchState(true),
    replaceData,
  };
}
