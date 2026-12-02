import type {
  ActiveModule,
  PartyModulesState,
  TriviaQuestion,
} from "@/types/game";

export const DEFAULT_TRIVIA_QUESTIONS: TriviaQuestion[] = [
  {
    id: "trv-1",
    category: "Identidad Corporativa",
    question: "¿Cuántos años de trayectoria celebra el sello conmemorativo oficial de Grupo Tritech?",
    options: ["Más de 25 años", "Más de 35 años", "Más de 50 años", "Más de 70 años"],
    correctIndex: 2,
  },
  {
    id: "trv-2",
    category: "Seguridad Industrial",
    question: "¿Cuál es el equipo de protección indispensable para proteger la cabeza en planta y campo?",
    options: ["Chaleco reflejante", "Casco de seguridad", "Guantes térmicos", "Botiquín portátil"],
    correctIndex: 1,
  },
  {
    id: "trv-3",
    category: "Lubricación & Operaciones",
    question: "¿Cuál es la función principal de un lubricante industrial de alto rendimiento en un engranaje?",
    options: [
      "Aumentar la fricción entre metales",
      "Reducir fricción, desgaste y temperatura",
      "Aumentar el peso del equipo",
      "Pintar las piezas metálicas",
    ],
    correctIndex: 1,
  },
  {
    id: "trv-4",
    category: "Cultura de Equipo",
    question: "¿Qué área se encarga de velar por la Seguridad y Salud Ocupacional en la operación diaria?",
    options: ["SYSO", "Ventas", "IT", "Logística"],
    correctIndex: 0,
  },
  {
    id: "trv-5",
    category: "Industria & Laboratorio",
    question: "¿Qué instrumento de laboratorio permite analizar muestras con precisión milimétrica?",
    options: ["Montacargas", "Microscopio", "Cubeta industrial", "Cadena de transmisión"],
    correctIndex: 1,
  },
  {
    id: "trv-6",
    category: "Convivio Navideño",
    question: "En la tradición navideña guatemalteca y centroamericana, ¿a qué hora exacta se celebra el abrazo de Nochebuena?",
    options: ["9:00 PM", "10:30 PM", "12:00 Medianoche", "6:00 AM"],
    correctIndex: 2,
  },
  {
    id: "trv-7",
    category: "Logística & Campo",
    question: "¿Qué equipo pesado facilita el traslado y estiba segura de barriles y tarimas en bodega?",
    options: ["Termómetro digital", "Montacargas", "Pasaporte", "Cojinete axial"],
    correctIndex: 1,
  },
  {
    id: "trv-8",
    category: "Convivio Navideño",
    question: "¿Qué clásico platillo navideño envuelto en hoja es infaltable en el convivio de diciembre?",
    options: ["Tamal navideño", "Ceviche frío", "Lasagna verde", "Sopa fría"],
    correctIndex: 0,
  },
  {
    id: "trv-9",
    category: "Excelencia Operativa",
    question: "¿Qué permite el análisis predictivo de lubricantes en la industria pesada?",
    options: [
      "Detectar desgaste a tiempo y evitar paros no programados",
      "Apagar la maquinaria antes de cada turno",
      "Reemplazar completamente la energía eléctrica",
      "Eliminar la necesidad de mantenimiento",
    ],
    correctIndex: 0,
  },
  {
    id: "trv-10",
    category: "Espíritu Tritech",
    question: "¿Cuál es la clave que mantiene en movimiento a todas las áreas de Grupo Tritech durante todo el año?",
    options: [
      "Trabajar de forma aislada",
      "Trabajo en equipo, innovación y compromiso",
      "Dejar todo para el último día",
      "Evitar los nuevos retos",
    ],
    correctIndex: 1,
  },
];

export function createDefaultPartyModules(): PartyModulesState {
  return {
    trivia: {
      status: "IDLE",
      currentQuestionIndex: 0,
      questionStartedAt: null,
      durationSec: 20,
      questions: DEFAULT_TRIVIA_QUESTIONS.map((q) => ({
        ...q,
        options: [...q.options] as [string, string, string, string],
      })),
      answersByQuestion: {},
      scores: {},
    },
    buzzer: {
      status: "LOCKED",
      promptText: "¡Atentos! Presiona el timbre apenas escuches la pregunta",
      openedAt: null,
      buzzes: [],
      scores: {},
    },
    poll: {
      pollId: "poll-initial",
      status: "CLOSED",
      question: "¿Quién del equipo siempre llega primero a la oficina?",
      options: ["Administración", "Operaciones", "Ventas", "IT"],
      allowConnectedPlayersAsOptions: false,
      votes: {},
      playerVotes: {},
    },
    raffle: {
      status: "IDLE",
      prizeName: "Premio Especial Convivio Navideño",
      excludePreviousWinners: true,
      spinId: null,
      spinStartedAt: null,
      candidates: [],
      selectedWinner: null,
      previousWinnerIds: [],
    },
  };
}

export function normalizePartyModules(
  raw?: Partial<PartyModulesState> | null
): PartyModulesState {
  const defaults = createDefaultPartyModules();
  if (!raw) return defaults;
  return {
    trivia: {
      ...defaults.trivia,
      ...(raw.trivia ?? {}),
      questions:
        raw.trivia?.questions && raw.trivia.questions.length > 0
          ? raw.trivia.questions
          : defaults.trivia.questions,
      answersByQuestion: raw.trivia?.answersByQuestion ?? {},
      scores: raw.trivia?.scores ?? {},
    },
    buzzer: {
      ...defaults.buzzer,
      ...(raw.buzzer ?? {}),
      buzzes: raw.buzzer?.buzzes ?? [],
      scores: raw.buzzer?.scores ?? {},
    },
    poll: {
      ...defaults.poll,
      ...(raw.poll ?? {}),
      options: raw.poll?.options ?? defaults.poll.options,
      votes: raw.poll?.votes ?? {},
      playerVotes: raw.poll?.playerVotes ?? {},
    },
    raffle: {
      ...defaults.raffle,
      ...(raw.raffle ?? {}),
      candidates: raw.raffle?.candidates ?? [],
      previousWinnerIds: raw.raffle?.previousWinnerIds ?? [],
      selectedWinner: raw.raffle?.selectedWinner ?? null,
    },
  };
}

export const MODULE_META: Record<
  ActiveModule,
  { label: string; shortLabel: string; description: string }
> = {
  LOTERIA: {
    label: "Lotería 3×3",
    shortLabel: "Lotería",
    description: "Tómbola tradicional con cartones únicos 3×3",
  },
  TRIVIA: {
    label: "Trivia en Vivo",
    shortLabel: "Trivia",
    description: "Preguntas cronometradas con podio Top 5",
  },
  BUZZER: {
    label: "Timbre Rápido",
    shortLabel: "Timbre",
    description: "El primero en presionar gana el turno en milisegundos",
  },
  POLL: {
    label: "Votación / Encuesta",
    shortLabel: "Encuesta",
    description: "Votaciones en vivo y dinámicas ¿Quién del equipo...?",
  },
  RAFFLE: {
    label: "Rifa / Ruleta",
    shortLabel: "Rifa",
    description: "Sorteo animado entre los participantes conectados",
  },
};
