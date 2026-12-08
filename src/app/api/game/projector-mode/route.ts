import { NextRequest, NextResponse } from "next/server";
import { setGameProjectorFocusMode } from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

/**
 * Lightweight endpoint allowing `/proyector` to persist `projectorFocusMode`
 * directly in DynamoDB (`GAME#${gameId} | SK: METADATA`) so toggling the
 * expanded stage stays synchronized between `/proyector` and `/control-admin`.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      projectorFocusMode?: boolean;
    };

    if (!body.gameId || typeof body.projectorFocusMode !== "boolean") {
      return NextResponse.json(
        { error: "gameId y projectorFocusMode (boolean) son obligatorios." },
        { status: 400 }
      );
    }

    const state = await setGameProjectorFocusMode(
      body.gameId,
      body.projectorFocusMode
    );
    return NextResponse.json({ ok: true, state });
  } catch (error) {
    console.error("[POST /api/game/projector-mode]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo actualizar el modo de escenario del proyector.",
      },
      { status: 500 }
    );
  }
}
