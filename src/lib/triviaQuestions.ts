import type { TriviaQuestion, TriviaScoreEntry } from "@/types/game";

export type { TriviaQuestion };

export const TRIVIA_BANK_VERSION = 3;
export const DEFAULT_TRIVIA_TIME_LIMIT_SEC = 20;

/**
 * Strict Trivia podium tiebreaker comparator:
 * 1. Highest total score (`points` desc — base 1,000 + up to 500 speed bonus)
 * 2. Highest number of correct answers (`correctCount` desc)
 * 3. Lowest cumulative correct response time (`totalCorrectTimeMs` asc)
 */
export function compareTriviaScores(
  a: TriviaScoreEntry,
  b: TriviaScoreEntry
): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.correctCount !== a.correctCount) {
    return b.correctCount - a.correctCount;
  }
  const timeA = Number.isFinite(a.totalCorrectTimeMs)
    ? a.totalCorrectTimeMs
    : Number.MAX_SAFE_INTEGER;
  const timeB = Number.isFinite(b.totalCorrectTimeMs)
    ? b.totalCorrectTimeMs
    : Number.MAX_SAFE_INTEGER;
  return timeA - timeB;
}

export function formatTriviaTimeSec(totalMs?: number | null): string {
  const safeMs = Math.max(0, Number(totalMs) || 0);
  return `${(safeMs / 1000).toFixed(2)}s`;
}

const LEGACY_V1_DEFAULT_IDS = [
  "trv-1",
  "trv-2",
  "trv-3",
  "trv-4",
  "trv-5",
  "trv-6",
  "trv-7",
  "trv-8",
  "trv-9",
  "trv-10",
] as const;

const LEGACY_V2_DEFAULT_IDS = [
  "trv-50-anos",
  "trv-promesa",
  "trv-tagline",
  "trv-fuchs",
  "trv-paises",
  "trv-nombre-original",
  "trv-sectores",
  "trv-proposito",
  "trv-origen-gt",
  "trv-equipo",
] as const;

/**
 * Banco inicial oficial de 10 preguntas súper accesibles, divertidas y de
 * cultura corporativa básica sobre Grupo Tritech (50 años desde 1976).
 * El administrador puede editarlas, agregar, eliminar o reordenar desde
 * el Control Admin con persistencia en tiempo real en AWS DynamoDB.
 */
export const DEFAULT_TRIVIA_QUESTIONS: readonly TriviaQuestion[] = [
  {
    id: "trv-50-anos",
    category: "Historia Tritech",
    question:
      "¿Cuántos años de trayectoria celebra Grupo Tritech desde su fundación en 1976 en Guatemala?",
    options: ["10 años", "25 años", "50 años", "100 años"],
    correctIndex: 2,
    timeLimitSec: 20,
  },
  {
    id: "trv-promesa",
    category: "Promesa de Valor",
    question:
      "¿Cuál es la promesa de servicio de Grupo Tritech para mantener la industria siempre en marcha?",
    options: [
      "Cero Tiempos Muertos",
      "Solo fines de semana",
      "Pausas largas garantizadas",
      "Mañana vemos",
    ],
    correctIndex: 0,
    timeLimitSec: 20,
  },
  {
    id: "trv-tagline",
    category: "Identidad Tritech",
    question:
      "¿Cuál es el lema (tagline) que define nuestra especialidad en Grupo Tritech?",
    options: [
      "Comida rápida industrial",
      "Lubricación de Alto Rendimiento",
      "Música para fábricas",
      "Viajes espaciales",
    ],
    correctIndex: 1,
    timeLimitSec: 20,
  },
  {
    id: "trv-fuchs",
    category: "Alianza Estratégica",
    question:
      "¿Con qué gigante alemán líder mundial en lubricantes tiene Grupo Tritech una gran alianza estratégica?",
    options: [
      "Cine Club Industrial",
      "Zapatos Express",
      "Pizzería Central",
      "FUCHS",
    ],
    correctIndex: 3,
    timeLimitSec: 20,
  },
  {
    id: "trv-paises",
    category: "Presencia Regional",
    question:
      "¿En cuántos países tiene presencia regional actualmente Grupo Tritech?",
    options: [
      "En 2 países",
      "En 5 países",
      "En 9 países",
      "Solo en una isla",
    ],
    correctIndex: 2,
    timeLimitSec: 20,
  },
  {
    id: "trv-nombre-original",
    category: "Nuestras Raíces",
    question:
      "En 1976, cuando inició nuestra historia en Guatemala, ¿cuál fue el nombre original de la empresa?",
    options: [
      "Supermercado Central",
      "Lubricantes Metálicos",
      "Bicicletas del Sur",
      "Helados de Guatemala",
    ],
    correctIndex: 1,
    timeLimitSec: 20,
  },
  {
    id: "trv-sectores",
    category: "Industria",
    question:
      "¿En qué grandes sectores industriales clave ayudan nuestros lubricantes todos los días?",
    options: [
      "Parques de diversiones",
      "Peluquerías y spas",
      "Tiendas de videojuegos",
      "Sector azucarero y minería",
    ],
    correctIndex: 3,
    timeLimitSec: 20,
  },
  {
    id: "trv-proposito",
    category: "Propósito",
    question:
      "¿Cuál es el objetivo principal de las soluciones de lubricación de Grupo Tritech en las plantas de nuestros clientes?",
    options: [
      "Proteger los equipos y maximizar la productividad",
      "Hacer más ruido en la planta",
      "Pintar las máquinas de azul",
      "Apagar todos los motores",
    ],
    correctIndex: 0,
    timeLimitSec: 20,
  },
  {
    id: "trv-origen-gt",
    category: "Nuestras Raíces",
    question:
      "¿En qué país nació Grupo Tritech en 1976 antes de expandirse por la región?",
    options: ["Australia", "Guatemala", "Japón", "Noruega"],
    correctIndex: 1,
    timeLimitSec: 20,
  },
  {
    id: "trv-equipo",
    category: "Cultura Tritech",
    question:
      "¿Qué hace realmente posibles 50 años de éxito, innovación y 'Cero Tiempos Muertos' en Grupo Tritech?",
    options: [
      "La suerte del calendario",
      "Dejar todo para último minuto",
      "Nuestra gente, el trabajo en equipo y el compromiso",
      "Solo tomar café",
    ],
    correctIndex: 2,
    timeLimitSec: 20,
  },
  // === 3 PREGUNTAS BONUS OFICIALES ===
  {
    id: "trv-bonus-1",
    category: "Pregunta Bonus #1",
    question:
      "¿Qué tradición religiosa se cumple todos los martes en la oficina gracias a Daniel Dubón?",
    options: [
      "Traer tamales calientes para todos",
      "Compartir religiosamente champurradas con toda la empresa",
      "Invitar a todos a almorzar churrasco",
      "Regalar vales de gasolina",
    ],
    correctIndex: 1,
    timeLimitSec: 20,
    isBonus: true,
  },
  {
    id: "trv-bonus-2",
    category: "Pregunta Bonus #2",
    question:
      "Nuestro querido gerente 'Nacho' celebra su cumpleaños exactamente en qué icónica fecha guatemalteca:",
    options: [
      "El 15 de septiembre (Día de la Independencia)",
      "El 1 de noviembre (Día de los Santos)",
      "El 7 de diciembre (La Quema del Diablo)",
      "El 24 de diciembre a medianoche",
    ],
    correctIndex: 2,
    timeLimitSec: 20,
    isBonus: true,
  },
  {
    id: "trv-bonus-3",
    category: "Pregunta Bonus #3",
    question:
      "Todo el mundo en la empresa lo conoce como 'MAX' y es quien reparte el producto, pero ¿cuál es su verdadero nombre de pila?",
    options: ["Maximiliano", "Emilio", "Mauricio", "Ernesto"],
    correctIndex: 1,
    timeLimitSec: 20,
    isBonus: true,
  },
];

export function cloneDefaultTriviaQuestions(): TriviaQuestion[] {
  return DEFAULT_TRIVIA_QUESTIONS.map((q) => {
    const { timeLimitSec: _unusedDefaultTime, ...rest } = q;
    void _unusedDefaultTime;
    return {
      ...rest,
      options: [...q.options] as [string, string, string, string],
      ...(q.isBonus ? { isBonus: true } : {}),
    };
  });
}

export function sanitizeTimeLimitSec(
  raw: unknown,
  fallback = DEFAULT_TRIVIA_TIME_LIMIT_SEC
): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(5, Math.min(120, Math.floor(n)));
}

export function sanitizeTriviaQuestionInput(input: {
  id: string;
  question: string;
  options: unknown;
  correctIndex: number;
  timeLimitSec?: number | null;
  category?: string;
  isBonus?: boolean;
}): TriviaQuestion {
  const questionText = String(input.question ?? "").trim().slice(0, 260);
  if (!questionText) {
    throw new Error("El texto de la pregunta es obligatorio.");
  }

  if (!Array.isArray(input.options) || input.options.length !== 4) {
    throw new Error("Cada pregunta debe tener exactamente 4 opciones (A, B, C, D).");
  }

  const cleanOptions = input.options.map((opt) =>
    String(opt ?? "").trim().slice(0, 140)
  );
  if (cleanOptions.some((opt) => !opt)) {
    throw new Error("Las 4 opciones de respuesta son obligatorias.");
  }

  const rawCorrect = Number(input.correctIndex);
  const correctIndex = Number.isFinite(rawCorrect)
    ? Math.max(0, Math.min(3, Math.floor(rawCorrect)))
    : 0;

  const hasCustomTime =
    input.timeLimitSec !== undefined &&
    input.timeLimitSec !== null &&
    String(input.timeLimitSec).trim() !== "" &&
    Number.isFinite(Number(input.timeLimitSec));

  return {
    id: String(input.id).trim(),
    question: questionText,
    options: cleanOptions as [string, string, string, string],
    correctIndex,
    ...(hasCustomTime
      ? { timeLimitSec: sanitizeTimeLimitSec(input.timeLimitSec) }
      : {}),
    category: input.category?.trim().slice(0, 48) || "Cultura Tritech",
    ...(input.isBonus ? { isBonus: true } : {}),
  };
}

/**
 * Detects an unmodified legacy default bank (v1 `trv-1..trv-10` or v2 10-question
 * corporate bank without the 3 Bonus questions) so existing DynamoDB sessions
 * seamlessly upgrade to v3 (10 corporate + 3 Bonus) without losing custom edits.
 */
export function isLegacyDefaultTriviaBank(
  questions?: TriviaQuestion[] | null
): boolean {
  if (!questions) return false;
  if (
    questions.length === LEGACY_V1_DEFAULT_IDS.length &&
    questions.every((q, idx) => q.id === LEGACY_V1_DEFAULT_IDS[idx])
  ) {
    return true;
  }
  if (
    questions.length === LEGACY_V2_DEFAULT_IDS.length &&
    questions.every((q, idx) => q.id === LEGACY_V2_DEFAULT_IDS[idx])
  ) {
    return true;
  }
  return false;
}
