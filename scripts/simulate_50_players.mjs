#!/usr/bin/env node
/**
 * Simulador de Carga y Comportamiento en Vivo — 50 Participantes Concurrentes
 * Plataforma Navideña Grupo Tritech / FUCHS
 *
 * Uso:
 *   node scripts/simulate_50_players.mjs --url=https://loteria-mu.vercel.app --players=50
 *   node scripts/simulate_50_players.mjs --url=http://localhost:3000 --players=50 --game=tritech-2026
 *
 * Opciones:
 *   --url=<baseUrl>      URL destino (default: http://localhost:3000)
 *   --players=<N>        Cantidad de bots concurrentes (default: 50, máx: 120)
 *   --game=<gameId>      ID de la sala (default: tritech-2026)
 *   --duration=<seg>     Segundos máximos de ejecución (0 = infinito hasta Ctrl+C)
 */

import crypto from "node:crypto";
import { performance } from "node:perf_hooks";

// ============================================================================
// 1. CLI Args & Realistic Corporate Personas
// ============================================================================

function parseArgs(argv) {
  const args = {
    url: "http://localhost:3000",
    players: 50,
    game: "tritech-2026",
    duration: 0,
  };
  for (const raw of argv.slice(2)) {
    if (raw.startsWith("--url=")) {
      args.url = raw.slice("--url=".length).trim().replace(/\/+$/, "");
    } else if (raw.startsWith("--players=")) {
      const n = parseInt(raw.slice("--players=".length), 10);
      if (Number.isFinite(n) && n >= 1 && n <= 120) args.players = n;
    } else if (raw.startsWith("--game=")) {
      const g = raw.slice("--game=".length).trim();
      if (g) args.game = g;
    } else if (raw.startsWith("--duration=")) {
      const d = parseInt(raw.slice("--duration=".length), 10);
      if (Number.isFinite(d) && d >= 0) args.duration = d;
    }
  }
  return args;
}

const DEPARTMENTS = [
  "Ventas",
  "Operaciones",
  "Ingeniería",
  "Logística",
  "Administración",
];

const PERSONA_NAMES = [
  "Carlos M.",
  "Ana G.",
  "Luis P.",
  "María F.",
  "Jorge R.",
  "Lucía H.",
  "Diego S.",
  "Paula C.",
  "Andrés V.",
  "Valeria L.",
  "Fernando T.",
  "Gabriela D.",
  "Ricardo B.",
  "Daniela N.",
  "Alejandro K.",
  "Camila O.",
  "Roberto E.",
  "Mariana J.",
  "Eduardo Z.",
  "Natalia Q.",
  "Miguel A.",
  "Claudia W.",
  "Sergio I.",
  "Patricia U.",
  "Óscar M.",
  "Andrea G.",
  "Héctor P.",
  "Verónica F.",
  "Raúl R.",
  "Karina H.",
  "Esteban S.",
  "Mónica C.",
  "Javier V.",
  "Lorena L.",
  "Gustavo T.",
  "Silvia D.",
  "César B.",
  "Brenda N.",
  "Mauricio K.",
  "Diana O.",
  "Víctor E.",
  "Fabiola J.",
  "Ernesto Z.",
  "Rebeca Q.",
  "Marco A.",
  "Karla W.",
  "Pablo I.",
  "Jessica U.",
  "Iván M.",
  "Sofía R.",
];

const LOTERIA_WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function buildBotProfiles(count) {
  const runTag = crypto.randomBytes(3).toString("hex");
  return Array.from({ length: count }, (_, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    const persona = PERSONA_NAMES[idx % PERSONA_NAMES.length];
    return {
      index: idx + 1,
      playerName: `Bot ${num} - ${persona}`,
      department: DEPARTMENTS[idx % DEPARTMENTS.length],
      deviceId: `sim_${runTag}_bot_${num}`,
    };
  });
}

// ============================================================================
// 2. Metrics & Helpers
// ============================================================================

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return sorted[idx];
}

function summarizeLatencies(samples) {
  if (samples.length === 0) {
    return { min: 0, avg: 0, p50: 0, p95: 0, max: 0 };
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    min: Math.round(sorted[0]),
    avg: Math.round(sum / sorted.length),
    p50: Math.round(percentile(sorted, 50)),
    p95: Math.round(percentile(sorted, 95)),
    max: Math.round(sorted[sorted.length - 1]),
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomBetween(minMs, maxMs) {
  return Math.floor(minMs + Math.random() * Math.max(0, maxMs - minMs));
}

function hasCompletedLoteriaPattern(board, markedSet, winMode) {
  if (!Array.isArray(board) || board.length !== 9) return false;
  if (winMode === "FULL_CARD") {
    return board.every((id) => markedSet.has(id));
  }
  return LOTERIA_WIN_LINES.some((line) =>
    line.every((cellIdx) => markedSet.has(board[cellIdx]))
  );
}

// ============================================================================
// 3. HTTP Client with Telemetry Tracking
// ============================================================================

const windowMetrics = {
  requests: 0,
  latencies: [],
  errors: 0,
  triviaSubmitted: 0,
  songBuzzesSent: 0,
  loteriaMarksSent: 0,
  loteriaClaimsSent: 0,
};

const totalMetrics = {
  requests: 0,
  latencies: [],
  errors: 0,
  triviaSubmitted: 0,
  songBuzzesSent: 0,
  loteriaMarksSent: 0,
  loteriaClaimsSent: 0,
};

function recordMetric(latencyMs, isError = false, kind = "poll") {
  windowMetrics.requests += 1;
  windowMetrics.latencies.push(latencyMs);
  totalMetrics.requests += 1;
  totalMetrics.latencies.push(latencyMs);
  if (totalMetrics.latencies.length > 5000) {
    totalMetrics.latencies.splice(0, totalMetrics.latencies.length - 5000);
  }
  if (isError) {
    windowMetrics.errors += 1;
    totalMetrics.errors += 1;
  }
  if (kind === "trivia") {
    windowMetrics.triviaSubmitted += 1;
    totalMetrics.triviaSubmitted += 1;
  } else if (kind === "buzz") {
    windowMetrics.songBuzzesSent += 1;
    totalMetrics.songBuzzesSent += 1;
  } else if (kind === "mark") {
    windowMetrics.loteriaMarksSent += 1;
    totalMetrics.loteriaMarksSent += 1;
  } else if (kind === "claim") {
    windowMetrics.loteriaClaimsSent += 1;
    totalMetrics.loteriaClaimsSent += 1;
  }
}

async function apiRequest(baseUrl, path, options = {}, kind = "poll") {
  const t0 = performance.now();
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers ?? {}),
      },
    });
    const elapsed = performance.now() - t0;
    let json = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    const isServerError = res.status >= 500;
    recordMetric(elapsed, isServerError, kind);
    return { ok: res.ok, status: res.status, json, latencyMs: elapsed };
  } catch (err) {
    const elapsed = performance.now() - t0;
    recordMetric(elapsed, true, kind);
    return {
      ok: false,
      status: 0,
      json: { error: err instanceof Error ? err.message : String(err) },
      latencyMs: elapsed,
    };
  }
}

// ============================================================================
// 4. Main Simulation Runner
// ============================================================================

async function main() {
  const config = parseArgs(process.argv);
  const profiles = buildBotProfiles(config.players);

  console.log("========================================================================");
  console.log("  🎄 SIMULADOR DE CARGA EN VIVO — GRUPO TRITECH / FUCHS");
  console.log("========================================================================");
  console.log(`  URL destino : ${config.url}`);
  console.log(`  Sala (game) : ${config.game}`);
  console.log(`  Bots        : ${config.players} participantes concurrentes`);
  console.log(
    `  Duración    : ${config.duration > 0 ? `${config.duration}s` : "Continua (presiona Ctrl+C para detener)"}`
  );
  console.log("========================================================================\n");

  // Pre-check that the game room exists
  const initialCheck = await apiRequest(
    config.url,
    `/api/game/state?gameId=${encodeURIComponent(config.game)}`,
    { method: "GET" }
  );
  if (!initialCheck.ok || !initialCheck.json?.exists) {
    console.error(
      `❌ La sala "${config.game}" no existe o no responde en ${config.url} (HTTP ${initialCheck.status}).`
    );
    console.error(
      "   Abre /control-admin primero e inicia la sala, luego vuelve a ejecutar este simulador."
    );
    process.exit(1);
  }

  // --------------------------------------------------------------------------
  // FASE 1: Registro Concurrente (N peticiones en paralelo con Promise.allSettled)
  // --------------------------------------------------------------------------
  console.log(
    `🚀 [FASE 1] Registrando ${config.players} participantes EN PARALELO (POST /api/game/join)...`
  );
  const phase1Start = performance.now();

  const joinResults = await Promise.allSettled(
    profiles.map(async (profile) => {
      const res = await apiRequest(
        config.url,
        "/api/game/join",
        {
          method: "POST",
          body: JSON.stringify({
            gameId: config.game,
            playerName: profile.playerName,
            department: profile.department,
            deviceId: profile.deviceId,
          }),
        },
        "join"
      );
      if (!res.ok || !res.json?.player?.playerId) {
        throw new Error(
          `${profile.playerName}: HTTP ${res.status} — ${res.json?.error || "error al registrar"}`
        );
      }
      return {
        profile,
        latencyMs: res.latencyMs,
        player: res.json.player,
        activeRoundId: res.json.activeRoundId,
      };
    })
  );

  const phase1ElapsedMs = Math.round(performance.now() - phase1Start);
  const bots = [];
  const joinLatencies = [];
  const joinFailures = [];

  for (const r of joinResults) {
    if (r.status === "fulfilled") {
      const { profile, latencyMs, player, activeRoundId } = r.value;
      joinLatencies.push(latencyMs);
      bots.push({
        ...profile,
        playerId: player.playerId,
        cartonNumber: player.cartonNumber,
        teamNumber: player.teamNumber ?? null,
        board: Array.isArray(player.board) ? player.board : [],
        markedIds: new Set(player.markedIds ?? []),
        activeRoundId,
        claimedRoundId: null,
        answeredTriviaKeys: new Set(),
        scheduledTriviaKeys: new Set(),
        buzzedSongKeys: new Set(),
        markingInFlight: false,
      });
    } else {
      joinFailures.push(
        r.reason instanceof Error ? r.reason.message : String(r.reason)
      );
    }
  }

  const joinStats = summarizeLatencies(joinLatencies);
  console.log(
    `✅ [FASE 1] Completada en ${phase1ElapsedMs} ms — Exitosos: ${bots.length}/${config.players} | Fallidos: ${joinFailures.length}`
  );
  console.log(
    `   Latencia registro -> min: ${joinStats.min}ms | prom: ${joinStats.avg}ms | p50: ${joinStats.p50}ms | p95: ${joinStats.p95}ms | max: ${joinStats.max}ms`
  );

  if (joinFailures.length > 0) {
    console.log("   ⚠️ Errores de registro:");
    for (const err of joinFailures.slice(0, 8)) {
      console.log(`      - ${err}`);
    }
  }

  // Verify persistence in DynamoDB with GET /api/game/state
  const verifyRes = await apiRequest(
    config.url,
    `/api/game/state?gameId=${encodeURIComponent(config.game)}`,
    { method: "GET" }
  );
  const persistedIds = new Set(
    (verifyRes.json?.players ?? []).map((p) => p.playerId)
  );
  const confirmedCount = bots.filter((b) => persistedIds.has(b.playerId)).length;
  console.log(
    `🔎 Verificación DynamoDB: ${confirmedCount}/${bots.length} bots confirmados en /api/game/state (Total en sala: ${persistedIds.size})\n`
  );

  if (bots.length === 0) {
    console.error("❌ Ningún bot logró registrarse. Abortando Fase 2.");
    process.exit(1);
  }

  // Reset telemetry windows so Phase 2 stats cleanly track live polling & gameplay
  windowMetrics.requests = 0;
  windowMetrics.latencies = [];
  windowMetrics.errors = 0;
  totalMetrics.requests = 0;
  totalMetrics.latencies = [];
  totalMetrics.errors = 0;

  // --------------------------------------------------------------------------
  // FASE 2: Bucle Reactivo en Tiempo Real (Polling con jitter + 3 dinámicas)
  // --------------------------------------------------------------------------
  console.log(
    "🎮 [FASE 2] Bucle reactivo iniciado (polling 1.2s–2.2s por bot). Controla las dinámicas desde /control-admin:"
  );
  console.log(
    "   • TRIVIA     → responden en 0.8s–9.5s (75% aciertan, 25% fallan)"
  );
  console.log(
    "   • CANCIÓN    → ráfaga de 3 a 6 bots piden la palabra en 300ms–900ms (test atómico)"
  );
  console.log(
    "   • LOTERÍA    → marcan cartas cantadas y cantan ¡Lotería! al completar patrón\n"
  );

  let running = true;
  let lastSeenModule = initialCheck.json?.metadata?.activeModule ?? "LOTERIA";
  let lastSeenSubStatus = initialCheck.json?.metadata?.status ?? "WAITING";

  // Shared burst coordinator for GUESS_SONG so 3..6 bots fire nearly simultaneously per OPEN turn
  const songBurstSelections = new Map();
  const songBurstReports = new Map();

  function getOrCreateSongBurstSet(openKey, guessSong, allBots) {
    if (songBurstSelections.has(openKey)) {
      return songBurstSelections.get(openKey);
    }
    const blockedTeams = new Set(guessSong.blockedTeamsForCurrentSong ?? []);
    const allowRetry = Boolean(guessSong.allowSameTeamRetry);
    const eligible = allBots.filter(
      (b) => allowRetry || !b.teamNumber || !blockedTeams.has(b.teamNumber)
    );
    const burstSize = Math.min(eligible.length, randomBetween(3, 7)); // 3 to 6 bots
    const shuffled = [...eligible].sort(() => Math.random() - 0.5);
    const chosen = new Set(shuffled.slice(0, burstSize).map((b) => b.playerId));
    songBurstSelections.set(openKey, chosen);
    songBurstReports.set(openKey, {
      expected: chosen.size,
      completed: 0,
      wonCount: 0,
      winnerName: null,
      winnerTeam: null,
    });
    return chosen;
  }

  function reactToState(bot, state) {
    const meta = state?.metadata;
    if (!meta) return;

    const activeModule = meta.activeModule ?? "LOTERIA";
    lastSeenModule = activeModule;

    // Keep bot's board & team synced from authoritative server state
    const serverMe = (state.players ?? []).find(
      (p) => p.playerId === bot.playerId
    );
    if (serverMe) {
      if (serverMe.teamNumber) bot.teamNumber = serverMe.teamNumber;
      if (meta.activeRoundId !== bot.activeRoundId) {
        bot.activeRoundId = meta.activeRoundId;
        bot.board = Array.isArray(serverMe.board) ? serverMe.board : bot.board;
        bot.markedIds = new Set(serverMe.markedIds ?? []);
        bot.claimedRoundId = null;
      }
    }

    // --- 1. TRIVIA ---
    if (activeModule === "TRIVIA") {
      const trivia = meta.modules?.trivia;
      lastSeenSubStatus = trivia?.triviaPodiumRevealed
        ? "PODIO"
        : trivia?.status ?? "IDLE";

      if (trivia && trivia.status === "QUESTION") {
        const question = trivia.questions?.[trivia.currentQuestionIndex];
        if (!question) return;
        const qKey = `${question.id}:${trivia.questionOpenedAt ?? trivia.questionStartedAt ?? ""}`;
        if (
          bot.answeredTriviaKeys.has(qKey) ||
          bot.scheduledTriviaKeys.has(qKey)
        ) {
          return;
        }
        bot.scheduledTriviaKeys.add(qKey);

        const maxDelayMs = Math.max(
          1500,
          Math.min(9500, (trivia.durationSec || 20) * 1000 - 500)
        );
        const delayMs = randomBetween(800, maxDelayMs);

        setTimeout(async () => {
          if (!running || bot.answeredTriviaKeys.has(qKey)) return;
          bot.answeredTriviaKeys.add(qKey);

          // 75% correct, 25% intentionally wrong
          const willHit = Math.random() < 0.75;
          let optionIndex = question.correctIndex;
          if (!willHit) {
            const wrongs = [0, 1, 2, 3].filter(
              (i) => i !== question.correctIndex
            );
            optionIndex = wrongs[Math.floor(Math.random() * wrongs.length)];
          }

          await apiRequest(
            config.url,
            "/api/game/module",
            {
              method: "POST",
              body: JSON.stringify({
                action: "TRIVIA_ANSWER",
                gameId: config.game,
                playerId: bot.playerId,
                optionIndex,
              }),
            },
            "trivia"
          );
        }, delayMs);
      }
      return;
    }

    // --- 2. ADIVINA LA CANCIÓN (GUESS_SONG) ---
    if (activeModule === "GUESS_SONG") {
      const gs = meta.modules?.guessSong;
      lastSeenSubStatus = gs?.songPodiumRevealed
        ? "PODIO"
        : gs?.status ?? "WAITING";

      if (gs && gs.status === "OPEN") {
        const openKey = `${gs.currentSongIndex}:${gs.openedAt ?? ""}:${(gs.blockedTeamsForCurrentSong ?? []).join(",")}`;
        if (bot.buzzedSongKeys.has(openKey)) return;

        const burstSet = getOrCreateSongBurstSet(openKey, gs, bots);
        bot.buzzedSongKeys.add(openKey);
        if (!burstSet.has(bot.playerId)) return;

        const delayMs = randomBetween(300, 900);
        setTimeout(async () => {
          if (!running) return;
          const res = await apiRequest(
            config.url,
            "/api/game/buzz-song",
            {
              method: "POST",
              body: JSON.stringify({
                gameId: config.game,
                playerId: bot.playerId,
              }),
            },
            "buzz"
          );

          const report = songBurstReports.get(openKey);
          if (report) {
            report.completed += 1;
            if (res.ok && res.json?.wonTurn) {
              report.wonCount += 1;
              report.winnerName = res.json?.entry?.playerName ?? bot.playerName;
              report.winnerTeam = res.json?.entry?.teamNumber ?? bot.teamNumber;
            }
            if (report.completed === report.expected) {
              console.log(
                `🎵 [BUZZ ATÓMICO] Canción #${gs.currentSongIndex + 1}: ráfaga de ${report.expected} bots -> ganadores aceptados: ${report.wonCount} (esperado: 1) | Turno: ${report.winnerName ?? "ninguno"} (Equipo #${report.winnerTeam ?? "?"})`
              );
            }
          }
        }, delayMs);
      }
      return;
    }

    // --- 3. RAFFLE ---
    if (activeModule === "RAFFLE") {
      lastSeenSubStatus = meta.modules?.raffle?.status ?? "IDLE";
      return;
    }

    // --- 4. LOTERÍA ---
    lastSeenSubStatus = `${meta.status} (${(meta.calledCards ?? []).length}/${meta.totalDeckCount ?? 24})`;
    if (
      meta.status === "PLAYING" &&
      Array.isArray(meta.calledCards) &&
      meta.calledCards.length > 0 &&
      bot.board.length === 9 &&
      !bot.markingInFlight
    ) {
      const calledSet = new Set(meta.calledCards);
      const pendingToMark = bot.board.filter(
        (cardId) => calledSet.has(cardId) && !bot.markedIds.has(cardId)
      );

      if (pendingToMark.length > 0) {
        bot.markingInFlight = true;
        const delayMs = randomBetween(400, 1500);
        setTimeout(async () => {
          try {
            if (!running) return;
            for (const id of pendingToMark) bot.markedIds.add(id);
            const nextMarked = Array.from(bot.markedIds);

            const markRes = await apiRequest(
              config.url,
              "/api/game/mark",
              {
                method: "POST",
                body: JSON.stringify({
                  gameId: config.game,
                  playerId: bot.playerId,
                  cardId: pendingToMark[pendingToMark.length - 1],
                  markedIds: nextMarked,
                }),
              },
              "mark"
            );

            if (markRes.ok && bot.claimedRoundId !== bot.activeRoundId) {
              const completed = hasCompletedLoteriaPattern(
                bot.board,
                bot.markedIds,
                meta.winMode
              );
              if (completed) {
                bot.claimedRoundId = bot.activeRoundId;
                const claimRes = await apiRequest(
                  config.url,
                  "/api/game/claim",
                  {
                    method: "POST",
                    body: JSON.stringify({
                      gameId: config.game,
                      playerId: bot.playerId,
                      markedIds: nextMarked,
                    }),
                  },
                  "claim"
                );
                if (claimRes.ok) {
                  console.log(
                    `🎉 [LOTERÍA] ${bot.playerName} (Cartón #${bot.cartonNumber}) cantó ¡LOTERÍA! -> ${claimRes.json?.verdictLabel ?? "enviado"}`
                  );
                }
              }
            }
          } finally {
            bot.markingInFlight = false;
          }
        }, delayMs);
      }
    }
  }

  // Launch independent staggered polling loops (1.2s to 2.2s jitter per bot)
  const loopPromises = bots.map(async (bot) => {
    // Stagger initial tick across 1.5s so bots emulate natural phone offsets
    await sleep(randomBetween(50, 1500));
    while (running) {
      const res = await apiRequest(
        config.url,
        `/api/game/state?gameId=${encodeURIComponent(config.game)}`,
        { method: "GET" },
        "poll"
      );
      if (res.ok && res.json?.exists) {
        reactToState(bot, res.json);
      }
      await sleep(randomBetween(1200, 2200));
    }
  });

  // Live 5-second telemetry reporter
  let lastReportAt = performance.now();
  const reportInterval = setInterval(() => {
    const now = performance.now();
    const elapsedSec = Math.max(0.1, (now - lastReportAt) / 1000);
    lastReportAt = now;

    const rps = (windowMetrics.requests / elapsedSec).toFixed(1);
    const stats = summarizeLatencies(windowMetrics.latencies);
    const clock = new Date().toTimeString().slice(0, 8);

    console.log(
      `[${clock}] Módulo: ${lastSeenModule} (${lastSeenSubStatus}) | Bots: ${bots.length} | Req/s: ${rps} | p50: ${stats.p50}ms | p95: ${stats.p95}ms | Errores: ${windowMetrics.errors} | Jugadas(5s) T:${windowMetrics.triviaSubmitted} B:${windowMetrics.songBuzzesSent} M:${windowMetrics.loteriaMarksSent} L:${windowMetrics.loteriaClaimsSent}`
    );

    windowMetrics.requests = 0;
    windowMetrics.latencies = [];
    windowMetrics.errors = 0;
    windowMetrics.triviaSubmitted = 0;
    windowMetrics.songBuzzesSent = 0;
    windowMetrics.loteriaMarksSent = 0;
    windowMetrics.loteriaClaimsSent = 0;
  }, 5000);

  const shutdown = () => {
    if (!running) return;
    running = false;
    clearInterval(reportInterval);
    const finalStats = summarizeLatencies(totalMetrics.latencies);
    console.log("\n========================================================================");
    console.log("  🛑 SIMULACIÓN DETENIDA — RESUMEN FINAL");
    console.log("========================================================================");
    console.log(`  Bots activos       : ${bots.length}`);
    console.log(`  Peticiones totales : ${totalMetrics.requests}`);
    console.log(
      `  Latencia global    : p50=${finalStats.p50}ms | p95=${finalStats.p95}ms | max=${finalStats.max}ms`
    );
    console.log(
      `  Acciones enviadas  : Trivia=${totalMetrics.triviaSubmitted} | Buzz=${totalMetrics.songBuzzesSent} | Marcas=${totalMetrics.loteriaMarksSent} | Lotería=${totalMetrics.loteriaClaimsSent}`
    );
    console.log(`  Errores 5xx/red    : ${totalMetrics.errors}`);
    console.log(
      '  💡 Recuerda limpiar los bots desde /control-admin -> menú (...) -> "🧹 Eliminar jugadores de prueba (Bots)".'
    );
    console.log("========================================================================");
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  if (config.duration > 0) {
    setTimeout(shutdown, config.duration * 1000);
  }

  await Promise.allSettled(loopPromises);
}

main().catch((err) => {
  console.error("❌ Error fatal en simulador:", err);
  process.exit(1);
});
