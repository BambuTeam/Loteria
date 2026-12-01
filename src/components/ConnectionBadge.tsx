"use client";

import { CloudOff, Database, Loader2, Radio } from "lucide-react";
import type { StorageBackendMode } from "@/types/game";

export type PollingStatus = "connected" | "connecting" | "offline";

interface ConnectionBadgeProps {
  status: PollingStatus;
  storageMode?: StorageBackendMode;
  hasPendingSync?: boolean;
  compact?: boolean;
}

export function ConnectionBadge({
  status,
  storageMode = "dynamodb",
  hasPendingSync = false,
  compact = false,
}: ConnectionBadgeProps) {
  if (status === "offline") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
        <CloudOff className="h-3.5 w-3.5 shrink-0" />
        <span>{compact ? "Reconectando" : "Sin red · guardando local"}</span>
      </span>
    );
  }

  if (status === "connecting" || hasPendingSync) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        <span>{hasPendingSync ? "Sincronizando..." : "Conectando..."}</span>
      </span>
    );
  }

  if (storageMode === "memory-dev") {
    return (
      <span
        title="Sin AWS_ACCESS_KEY_ID en .env.local — usando almacén Single-Table en memoria del servidor"
        className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700"
      >
        <Radio className="h-3.5 w-3.5 shrink-0" />
        <span>{compact ? "En vivo" : "Modo Local (Sin AWS)"}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
      <Database className="h-3.5 w-3.5 shrink-0" />
      <span>{compact ? "En vivo" : "AWS DynamoDB"}</span>
    </span>
  );
}
