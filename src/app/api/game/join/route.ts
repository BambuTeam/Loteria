import { NextRequest, NextResponse } from "next/server";
import { joinGameWithUniqueCarton } from "@/lib/dynamoRepository";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      gameId?: string;
      playerName?: string;
      department?: string;
      deviceId?: string;
    };

    const gameId = (body.gameId ?? "").trim();
    const playerName = (body.playerName ?? "").trim();
    const department = (body.department ?? "").trim() || "General";
    const deviceId = (body.deviceId ?? "").trim();

    if (!gameId) {
      return NextResponse.json(
        { error: "Falta el código de partida (gameId). Escanea de nuevo el QR." },
        { status: 400 }
      );
    }

    if (!playerName) {
      return NextResponse.json(
        { error: "Ingresa tu nombre para generar tu cartón 3×3." },
        { status: 400 }
      );
    }

    const result = await joinGameWithUniqueCarton({
      gameId,
      playerName,
      department,
      deviceId,
    });

    return NextResponse.json(
      { ok: true, ...result },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("[POST /api/game/join]", error);
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo generar tu cartón 3×3 único.";
    const status =
      message.includes("no existe") || message.includes("finalizó") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
