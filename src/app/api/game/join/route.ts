import { NextRequest, NextResponse } from "next/server";
import { joinGameWithUniqueCarton } from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      playerName?: string;
      department?: string;
    };

    if (!body.gameId || !body.playerName || !body.department) {
      return NextResponse.json(
        { error: "gameId, playerName y department son obligatorios." },
        { status: 400 }
      );
    }

    const result = await joinGameWithUniqueCarton({
      gameId: body.gameId,
      playerName: body.playerName,
      department: body.department,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[POST /api/game/join]", error);
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo generar tu cartón 3×3 único.";
    const status = message.includes("no existe") || message.includes("finalizó") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
