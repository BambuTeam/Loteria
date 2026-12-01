import { NextRequest, NextResponse } from "next/server";
import { getGameState, sanitizeGameId } from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const rawGameId =
      request.nextUrl.searchParams.get("gameId") ??
      request.nextUrl.searchParams.get("game") ??
      "";
    const gameId = sanitizeGameId(rawGameId);

    if (!gameId) {
      return NextResponse.json(
        { error: "Falta el parámetro gameId." },
        { status: 400 }
      );
    }

    const state = await getGameState(gameId);
    return NextResponse.json(state, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    });
  } catch (error) {
    console.error("[GET /api/game/state]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error consultando el estado de la partida.",
      },
      { status: 500 }
    );
  }
}
