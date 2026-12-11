import { NextRequest, NextResponse } from "next/server";
import {
  setGameProjectorFocusMode,
  setGameProjectorQrExpanded,
} from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

/**
 * Lightweight endpoint allowing `/proyector` to persist `projectorFocusMode`
 * and `projectorQrExpanded` directly in DynamoDB (`GAME#${gameId} | SK: METADATA`)
 * so stage expansion and the giant QR overlay stay synchronized between
 * `/proyector` and `/control-admin`.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      projectorFocusMode?: boolean;
      projectorQrExpanded?: boolean;
    };

    const hasFocus = typeof body.projectorFocusMode === "boolean";
    const hasQrExpanded = typeof body.projectorQrExpanded === "boolean";

    if (!body.gameId || (!hasFocus && !hasQrExpanded)) {
      return NextResponse.json(
        {
          error:
            "gameId y al menos projectorFocusMode o projectorQrExpanded (boolean) son obligatorios.",
        },
        { status: 400 }
      );
    }

    let state = null;
    if (hasFocus) {
      state = await setGameProjectorFocusMode(
        body.gameId,
        body.projectorFocusMode as boolean
      );
    }
    if (hasQrExpanded) {
      state = await setGameProjectorQrExpanded(
        body.gameId,
        body.projectorQrExpanded as boolean
      );
    }

    return NextResponse.json({ ok: true, state });
  } catch (error) {
    console.error("[POST /api/game/projector-mode]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo actualizar el estado visual del proyector.",
      },
      { status: 500 }
    );
  }
}
