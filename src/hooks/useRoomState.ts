"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PollingStatus } from "@/components/ConnectionBadge";
import type { GameStateResponse, PlayerItem } from "@/types/game";

export function useGamePolling(params: {
  gameId: string | null;
  intervalMs: number;
  enabled?: boolean;
  adminPin?: string;
}) {
  const { gameId, intervalMs, enabled = true, adminPin } = params;
  const [data, setData] = useState<GameStateResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(gameId && enabled));
  const [status, setStatus] = useState<PollingStatus>("connecting");
  const [pollError, setPollError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const consecutiveErrorsRef = useRef(0);
  const lastLoadedGameIdRef = useRef<string | null>(null);
  /** Incremented on every authoritative replaceData to discard stale in-flight polls */
  const mutationEpochRef = useRef(0);
  const lastUpdatedAtRef = useRef(0);
  const lastRoundIdRef = useRef<string | null>(null);

  const fetchState = useCallback(
    async (isInitial = false) => {
      if (!gameId || !enabled) return;
      if (inFlightRef.current && !isInitial) return;

      const requestEpoch = mutationEpochRef.current;
      inFlightRef.current = true;
      try {
        const headers: Record<string, string> = {};
        if (adminPin) {
          headers["x-admin-pin"] = adminPin;
        }
        const res = await fetch(
          `/api/game/state?gameId=${encodeURIComponent(gameId)}`,
          {
            cache: "no-store",
            headers,
          }
        );
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errBody.error || `HTTP ${res.status}`);
        }
        const json = (await res.json()) as GameStateResponse;

        // Discard stale poll responses if a newer mutation already replaced state
        if (requestEpoch !== mutationEpochRef.current) {
          return;
        }
        const incomingUpdatedAt = json.metadata?.updatedAt ?? 0;
        const incomingRoundId = json.metadata?.activeRoundId ?? null;
        if (
          !isInitial &&
          incomingUpdatedAt > 0 &&
          lastUpdatedAtRef.current > 0 &&
          incomingRoundId === lastRoundIdRef.current &&
          incomingUpdatedAt < lastUpdatedAtRef.current
        ) {
          return;
        }

        if (incomingUpdatedAt > 0) {
          lastUpdatedAtRef.current = incomingUpdatedAt;
          lastRoundIdRef.current = incomingRoundId;
        }
        setData(json);
        setStatus("connected");
        setPollError(null);
        consecutiveErrorsRef.current = 0;
        lastLoadedGameIdRef.current = gameId;
      } catch (err) {
        consecutiveErrorsRef.current += 1;
        setStatus("offline");
        setPollError(err instanceof Error ? err.message : "Error de conexión");
      } finally {
        setLoading(false);
        inFlightRef.current = false;
      }
    },
    [gameId, enabled, adminPin]
  );

  useEffect(() => {
    if (!gameId || !enabled) {
      setData(null);
      setLoading(false);
      lastLoadedGameIdRef.current = null;
      return;
    }

    // Only enter initial loading state when switching to a brand-new gameId
    if (lastLoadedGameIdRef.current !== gameId) {
      setLoading(true);
      setStatus("connecting");
      lastUpdatedAtRef.current = 0;
      lastRoundIdRef.current = null;
    }
    consecutiveErrorsRef.current = 0;
    fetchState(true);

    let tickCount = 0;
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      tickCount += 1;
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
    mutationEpochRef.current += 1;
    if (next.metadata?.updatedAt) {
      lastUpdatedAtRef.current = next.metadata.updatedAt;
      lastRoundIdRef.current = next.metadata.activeRoundId ?? null;
    }
    setData(next);
    setStatus("connected");
    setLoading(false);
  }, []);

  /**
   * Immediately inserts a newly registered player into local polled state
   * so client session synchronization never sees a stale pre-join snapshot.
   */
  const upsertPlayerLocal = useCallback((player: PlayerItem) => {
    setData((prev) => {
      if (!prev) return prev;
      const exists = prev.players.some((p) => p.playerId === player.playerId);
      const nextPlayers = exists
        ? prev.players.map((p) => (p.playerId === player.playerId ? player : p))
        : [...prev.players, player];
      return {
        ...prev,
        players: nextPlayers,
        serverTime: Date.now(),
      };
    });
  }, []);

  /**
   * Immediately updates local `calledCards` (and `currentCardId`) when
   * `POST /api/game/mark` confirms a freshly drawn card from DynamoDB
   * ahead of the next scheduled poll tick.
   */
  const syncCalledCardsLocal = useCallback(
    (calledCards: string[], currentCardId: string | null) => {
      setData((prev) => {
        if (!prev?.exists || !prev.metadata) return prev;
        return {
          ...prev,
          metadata: {
            ...prev.metadata,
            calledCards,
            currentCardId: currentCardId ?? prev.metadata.currentCardId,
          },
          serverTime: Date.now(),
        };
      });
    },
    []
  );

  return {
    data,
    loading,
    status,
    pollError,
    refresh: () => fetchState(true),
    replaceData,
    upsertPlayerLocal,
    syncCalledCardsLocal,
  };
}
