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
  const inFlightRef = useRef(false);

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
          throw new Error(`HTTP ${res.status}`);
        }
        const json = (await res.json()) as GameStateResponse;
        setData(json);
        setStatus("connected");
      } catch {
        setStatus("offline");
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
    fetchState(true);

    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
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
    refresh: () => fetchState(true),
    replaceData,
  };
}
