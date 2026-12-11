export interface LoteriaCard {
  /** Stable canonical slug derived from filename (e.g. "camion-de-reparto", "fuchs") */
  id: string;
  /** 1-based ordinal index in the scanned deck */
  index: number;
  /** Clean human-readable Spanish title derived from filename */
  nombre: string;
  /** Static public path (URL-encoded) to /elementos/... */
  imagen: string;
  /** Alias for API consumers expecting `imageUrl` */
  imageUrl: string;
  /** Original file name inside /public/elementos */
  filename: string;
  /** Optional corporate caller phrase */
  frase_grito?: string;
}

export interface BrandAssetFile {
  name: string;
  src: string;
}

export interface BrandAssets {
  officialLogo: string;
  whiteLogo: string;
  isotipo: string;
  anniversarySeal: string;
  christmasTitle: string;
  christmasOrnaments: string;
  christmasGarland: string;
  christmasCorner: string;
  christmasDrumTree: string;
  christmasBell: string;
  christmasLantern: string;
  files: BrandAssetFile[];
}

export interface AssetsCatalogPayload {
  elementos: LoteriaCard[];
  brand: BrandAssets;
  scannedAt: number;
}

export type WinMode = "FULL_CARD" | "THREE_IN_A_ROW";

export type ActiveModule = "LOTERIA" | "TRIVIA" | "GUESS_SONG" | "RAFFLE";

export type TeamNumber = 1 | 2 | 3 | 4 | 5;

export type TeamScoresMap = Record<"1" | "2" | "3" | "4" | "5", number>;

export type GameStatus = "WAITING" | "PLAYING" | "FINISHED";

export type WinnerPlace = 1 | 2 | 3;

export interface TriviaQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  timeLimitSec?: number;
  category?: string;
  isBonus?: boolean;
}

export interface TriviaPlayerAnswer {
  playerId: string;
  playerName: string;
  department: string;
  optionIndex: number;
  answeredAt: number;
  responseTimeMs?: number;
  isCorrect: boolean;
  pointsAwarded: number;
}

export interface TriviaScoreEntry {
  playerId: string;
  playerName: string;
  department: string;
  points: number;
  correctCount: number;
  totalCorrectTimeMs: number;
}

export interface TriviaModuleState {
  status: "IDLE" | "QUESTION" | "REVEAL" | "LEADERBOARD";
  currentQuestionIndex: number;
  questionStartedAt: number | null;
  /** Alias of server-side question open timestamp for speed scoring */
  questionOpenedAt?: number | null;
  /** Global default countdown seconds (5..120) synced with DynamoDB */
  triviaDefaultSeconds?: number;
  durationSec: number;
  questions: TriviaQuestion[];
  /** Question IDs already launched in the current session (cleared only on RESET_TRIVIA) */
  playedQuestionIds: string[];
  /** True when the Final Olympic Podium (Top 3) is projected on /proyector & phones */
  triviaPodiumRevealed: boolean;
  triviaPodiumRevealedAtMs?: number | null;
  /** Tracks default question bank version so legacy unmodified banks auto-upgrade */
  bankVersion?: number;
  /** True once an admin edits, adds, deletes, or reorders questions */
  questionsCustomized?: boolean;
  answersByQuestion: Record<string, Record<string, TriviaPlayerAnswer>>;
  scores: Record<string, TriviaScoreEntry>;
  /** Server-filtered podium excluding non-prize-eligible players (computed without exposing flags) */
  officialLeaderboard?: TriviaScoreEntry[];
}

export interface GuessSongItem {
  id: number;
  emojis: string;
  title: string;
  artist: string;
  aliases: string[];
  audioUrl: string;
  stickerUrl: string;
}

export interface GuessSongBuzzEntry {
  playerId: string;
  playerName: string;
  department: string;
  teamNumber: TeamNumber;
  timestampMs: number;
  deltaMs: number;
}

export interface GuessSongWrittenGuess {
  playerId: string;
  playerName: string;
  teamNumber: TeamNumber;
  text: string;
  matched: boolean;
  atMs: number;
}

export type SongAuditAction =
  | "OPENED"
  | "BUZZED"
  | "REJECTED"
  | "REVEALED"
  | "POINTS_ADJUSTED"
  | "RESET";

export interface SongAuditEvent {
  id: string;
  /** Formatted local-style HH:MM:SS time string */
  timestamp: string;
  timestampMs: number;
  /** 1-based song number (1..12) */
  songNumber: number;
  songTitle: string;
  action: SongAuditAction;
  playerName?: string;
  teamNumber?: TeamNumber;
  pointsDelta: number;
  note?: string;
}

export interface SongPodiumMember {
  playerId: string;
  name?: string;
  playerName: string;
  department: string;
}

export interface SongPodiumEntry {
  place: 1 | 2 | 3 | 4 | 5;
  teamNumber: TeamNumber;
  score: number;
  roundsWon: number;
  members: SongPodiumMember[];
}

export interface GuessSongModuleState {
  status: "WAITING" | "OPEN" | "BUZZED" | "REVEALED";
  currentSongIndex: number;
  openedAt: number | null;
  revealedSongId: number | string | null;
  revealedAtMs: number | null;
  audioStartedAt: number | null;
  audioPlayNonce: string | null;
  audioCueSongId: number | string | null;
  audioCueAtMs: number | null;
  audioStoppedAtMs: number | null;
  lastWrittenGuess: GuessSongWrittenGuess | null;
  songs: GuessSongItem[];
  buzzedBy: GuessSongBuzzEntry | null;
  buzzQueue: GuessSongBuzzEntry[];
  blockedTeamsForCurrentSong: TeamNumber[];
  dismissedTeams: TeamNumber[];
  allowSameTeamRetry: boolean;
  winnerTeam: TeamNumber | null;
  teamsAssigned: boolean;
  teamScores: TeamScoresMap;
  songAuditLog: SongAuditEvent[];
  songPodiumRevealed: boolean;
  songPodium: SongPodiumEntry[];
  songPodiumRevealedAtMs: number | null;
}

export interface RaffleParticipant {
  playerId: string;
  playerName: string;
  department: string;
  cartonNumber?: number;
}

export interface RaffleGiftWinner {
  giftNumber: number;
  playerId: string;
  playerName: string;
  department?: string;
  wonAt: number;
}

export interface RaffleModuleState {
  status: "IDLE" | "SPINNING" | "WINNER";
  prizeName: string;
  currentRaffleGiftNumber: number;
  raffleWinners: Record<number, RaffleGiftWinner>;
  excludePreviousWinners: boolean;
  spinId: string | null;
  spinStartedAt: number | null;
  candidates: RaffleParticipant[];
  selectedWinner: RaffleParticipant | null;
  previousWinnerIds: string[];
}

export interface PartyModulesState {
  trivia: TriviaModuleState;
  guessSong: GuessSongModuleState;
  raffle: RaffleModuleState;
}

export interface WinnerEntry {
  place: WinnerPlace;
  playerId: string;
  playerName: string;
  department: string;
  teamNumber?: TeamNumber;
  cartonNumber: number;
  winMode: WinMode;
  roundNumber: number;
  confirmedAt: number;
}

/**
 * Persistent cross-round winner log stored in DynamoDB:
 * PK: `EVENT#TRITECH_LOTERIA` | SK: `WINNER#${timestamp}#${playerId}`
 * Never deleted when starting a new round.
 */
export interface HistoricalWinnerItem {
  PK: "EVENT#TRITECH_LOTERIA";
  SK: string;
  entityType: "HISTORICAL_WINNER";
  playerId: string;
  playerName: string;
  department: string;
  gameId: string;
  roundNumber: number;
  winMode: WinMode;
  cartonNumber: number;
  place: WinnerPlace;
  wonAt: string;
  prizeDelivered: boolean;
  sourceModule?: ActiveModule;
  prizeLabel?: string;
}

export type ClaimStatus = "none" | "pending" | "approved" | "rejected";

/**
 * Stored in DynamoDB:
 * PK: `GAME#${gameId}` | SK: `PLAYER#${playerId}`
 */
export interface PlayerItem {
  PK: string;
  SK: string;
  entityType: "PLAYER";
  gameId: string;
  playerId: string;
  playerName: string;
  department: string;
  teamNumber?: TeamNumber;
  cartonNumber: number;
  /** 9 full card objects (3x3 row-major) with imageUrl from /elementos/... */
  grid: LoteriaCard[];
  /** Ordered 9 card IDs for fast validation */
  board: string[];
  /** Canonical sorted signature `id1__id2__...__id9` */
  signature: string;
  markedIds: string[];
  hasClaimedLoteria: boolean;
  claimStatus: ClaimStatus;
  claimValid: boolean | null;
  claimReason: string;
  claimedAt: number | null;
  resolvedAt: number | null;
  winnerPlace: WinnerPlace | null;
  prizeEligible?: boolean;
  roundNumber?: number;
  joinedAt: number;
  updatedAt: number;
}

/**
 * Stored in DynamoDB:
 * PK: `GAME#${gameId}` | SK: `METADATA`
 */
export interface GameMetadataItem {
  PK: string;
  SK: "METADATA";
  entityType: "METADATA";
  gameId: string;
  sessionId: string;
  activeRoundId: string;
  roundNumber: number;
  status: GameStatus;
  winMode: WinMode;
  calledCards: string[];
  remainingDeck: string[];
  currentCardId: string | null;
  nextCartonNumber: number;
  winners: Record<string, WinnerEntry>;
  qrVisible?: boolean;
  projectorFocusMode?: boolean;
  projectorQrExpanded?: boolean;
  activeModule?: ActiveModule;
  modules?: PartyModulesState;
  createdAt: number;
  updatedAt: number;
}

/**
 * Stored in DynamoDB:
 * PK: `GAME#${gameId}` | SK: `SIG#${sorted9CardIdsJoined}`
 */
export interface SignatureItem {
  PK: string;
  SK: string;
  entityType: "SIGNATURE";
  gameId: string;
  signature: string;
  playerId: string;
  createdAt: number;
}

/**
 * Stored in DynamoDB:
 * PK: `GAME#${gameId}` | SK: `LINE#${sorted3CardIdsJoined}`
 * Reserves each of the 8 winning 3-in-a-row lines so two players never share a winning line.
 */
export interface LineSignatureItem {
  PK: string;
  SK: string;
  entityType: "LINE_SIGNATURE";
  gameId: string;
  lineSignature: string;
  playerId: string;
  createdAt: number;
}

/**
 * Stored in DynamoDB:
 * PK: `GAME#${gameId}` | SK: `DEVICE#${deviceId}`
 * Guarantees one unique carton per physical device per round.
 */
export interface DeviceLockItem {
  PK: string;
  SK: string;
  entityType: "DEVICE_LOCK";
  gameId: string;
  deviceId: string;
  playerId: string;
  createdAt: number;
}

/**
 * Permanent cross-round board uniqueness record stored under `EVENT#TRITECH_LOTERIA`:
 * PK: `EVENT#TRITECH_LOTERIA` | SK: `GLOBAL_SIG#${sorted9CardIdsJoined}`
 * Only cleared on `HARD_RESET_EVENT`.
 */
export interface GlobalSignatureItem {
  PK: "EVENT#TRITECH_LOTERIA";
  SK: string;
  entityType: "GLOBAL_SIGNATURE";
  gameId: string;
  roundNumber: number;
  signature: string;
  playerId: string;
  createdAt: number;
}

export const ALLOWED_REACTION_EMOJIS = ["🎉", "🔥", "👏", "🎄", "😱"] as const;
export type ReactionEmoji = (typeof ALLOWED_REACTION_EMOJIS)[number];

/**
 * Ephemeral live reaction stored in DynamoDB with 30s TTL:
 * PK: `GAME#${gameId}` | SK: `REACTION#${timestamp}#${playerId}`
 */
export interface ReactionItem {
  PK: string;
  SK: string;
  entityType: "REACTION";
  id: string;
  gameId: string;
  playerId: string;
  playerName: string;
  emoji: ReactionEmoji;
  createdAt: number;
  ttl: number;
}

export type StorageBackendMode = "dynamodb" | "memory-dev";

/** Shape returned by `GET /api/game/state?gameId=...` */
export interface GameStateResponse {
  exists: boolean;
  gameId: string;
  storageMode: StorageBackendMode;
  metadata: {
    gameId: string;
    sessionId: string;
    activeRoundId: string;
    roundNumber: number;
    status: GameStatus;
    winMode: WinMode;
    calledCards: string[];
    remainingCount: number;
    totalDeckCount: number;
    currentCardId: string | null;
    winners: Record<string, WinnerEntry>;
    qrVisible: boolean;
    projectorFocusMode: boolean;
    projectorQrExpanded: boolean;
    activeModule: ActiveModule;
    modules: PartyModulesState;
    createdAt: number;
    updatedAt: number;
  } | null;
  players: PlayerItem[];
  claims: PlayerItem[];
  historicalWinners: HistoricalWinnerItem[];
  reactions: ReactionItem[];
  serverTime: number;
}

export type AuditVerdictLabel =
  | "GANADOR VÁLIDO - 3 EN LÍNEA"
  | "GANADOR VÁLIDO - CARTÓN LLENO"
  | "INVÁLIDO / FALTAN CARTAS POR SALIR";

export interface AuditCellEvaluation {
  index: number;
  cardId: string;
  card: LoteriaCard | undefined;
  wasCalled: boolean;
  isMarked: boolean;
  calledOrder: number | null;
  isPartOfWinningLine: boolean;
  verdict: "valid" | "error_marked" | "missing";
}

export interface AuditSummary {
  winMode: WinMode;
  cells: AuditCellEvaluation[];
  validLines: number[][];
  winningCellIndices: number[];
  validCount: number;
  invalidCount: number;
  falseMarkCount: number;
  missingCardNames: string[];
  isValidLoteria: boolean;
  verdictLabel: AuditVerdictLabel;
}

export interface StoredPlayerSession {
  gameId: string;
  sessionId: string;
  activeRoundId: string;
  roundNumber?: number;
  playerId: string;
  playerName: string;
  department: string;
  teamNumber?: TeamNumber;
  cartonNumber: number;
  grid: LoteriaCard[];
  board: string[];
  signature: string;
  markedIds: string[];
  updatedAt: number;
}
