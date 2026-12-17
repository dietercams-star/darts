import { checkoutRoute } from './checkout';

export interface Settings {
  startScore: number;
  doubleOut: boolean;
  /** Namen, in speelvolgorde. */
  players: string[];
  /** Id's van de opgeslagen spelers, in dezelfde volgorde als `players`. */
  playerIds: string[];
  /**
   * Spelers per team (1 = iedereen speelt voor zich). Bij teams wisselt de speelvolgorde af
   * tussen de teams: speler i hoort bij team i % aantalTeams.
   */
  teamSize?: number;
}

/* "Kant" = een team, of bij individueel spel gewoon een speler. Legs, rest en winst horen bij een kant. */

export function sideCount(s: Settings): number {
  return s.players.length / (s.teamSize ?? 1);
}

export function sideOf(s: Settings, player: number): number {
  return player % sideCount(s);
}

export function sideMembers(s: Settings, side: number): number[] {
  return s.players.flatMap((_, i) => (sideOf(s, i) === side ? [i] : []));
}

export function sideName(s: Settings, side: number): string {
  return sideMembers(s, side)
    .map((i) => s.players[i])
    .join(' & ');
}

export function isTeamGame(s: Settings): boolean {
  return (s.teamSize ?? 1) > 1;
}

export interface Visit {
  player: number;
  score: number;
  darts: number;
  bust: boolean;
}

export interface Game {
  id: string;
  startedAt: string;
  finishedAt?: string;
  settings: Settings;
  legStarter: number;
  visits: Visit[];
  pastLegs: Visit[][];
  /** Per kant (team of speler). */
  legsWon: number[];
  /** Kant die de lopende leg gewonnen heeft. */
  legWinner: number | null;
  /** Gezet wanneer het spel gestopt is en het statistiekenoverzicht getoond wordt. */
  finished?: boolean;
}

// Alle waarden die één dart kan opleveren (0 = mis).
const SINGLE_DART_VALUES = (() => {
  const s = new Set<number>([0, 25, 50]);
  for (let n = 1; n <= 20; n++) {
    s.add(n);
    s.add(2 * n);
    s.add(3 * n);
  }
  return [...s];
})();

function sumsOf(darts: number): Set<number> {
  let sums = new Set<number>([0]);
  for (let i = 0; i < darts; i++) {
    const next = new Set<number>();
    for (const a of sums) for (const v of SINGLE_DART_VALUES) next.add(a + v);
    sums = next;
  }
  return sums;
}

const REACHABLE = [sumsOf(1), sumsOf(2), sumsOf(3)];

export function isPossibleVisit(score: number): boolean {
  return REACHABLE[2].has(score);
}

function minDartsFor(score: number): number {
  for (let i = 0; i < 3; i++) if (REACHABLE[i].has(score)) return i + 1;
  return 3;
}

/** Korte unieke id (crypto.randomUUID werkt niet over gewone http op een telefoon). */
export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function newGame(settings: Settings): Game {
  return {
    id: uid(),
    startedAt: new Date().toISOString(),
    settings,
    legStarter: 0,
    visits: [],
    pastLegs: [],
    legsWon: Array.from({ length: sideCount(settings) }, () => 0),
    legWinner: null,
  };
}

/** Resterende score van een kant in de lopende leg. */
export function remaining(game: Game, side: number): number {
  const s = game.settings;
  return game.visits.reduce((r, v) => (sideOf(s, v.player) === side && !v.bust ? r - v.score : r), s.startScore);
}

export function currentPlayer(game: Game): number {
  return (game.legStarter + game.visits.length) % game.settings.players.length;
}

export type VisitCheck =
  | { kind: 'invalid' }
  | { kind: 'bust' }
  | { kind: 'ok' }
  | { kind: 'checkout'; minDarts: number };

export function checkVisit(game: Game, score: number): VisitCheck {
  if (!isPossibleVisit(score)) return { kind: 'invalid' };
  const rest = remaining(game, sideOf(game.settings, currentPlayer(game)));
  if (score > rest) return { kind: 'bust' };
  const left = rest - score;
  if (left === 0) {
    if (!game.settings.doubleOut) return { kind: 'checkout', minDarts: minDartsFor(score) };
    const route = checkoutRoute(rest);
    return route ? { kind: 'checkout', minDarts: route.length } : { kind: 'bust' };
  }
  if (game.settings.doubleOut && left === 1) return { kind: 'bust' };
  return { kind: 'ok' };
}

export function addVisit(game: Game, score: number, darts: number, bust = false): Game {
  const player = currentPlayer(game);
  const visits = [...game.visits, { player, score, darts, bust }];
  const side = sideOf(game.settings, player);
  const won = !bust && remaining(game, side) === score;
  if (!won) return { ...game, visits };
  const legsWon = game.legsWon.map((n, i) => (i === side ? n + 1 : n));
  return { ...game, visits, legsWon, legWinner: side };
}

export function undo(game: Game): Game {
  const last = game.visits[game.visits.length - 1];
  if (!last) return game;
  const visits = game.visits.slice(0, -1);
  if (game.legWinner === null) return { ...game, visits };
  const legsWon = game.legsWon.map((n, i) => (i === game.legWinner ? n - 1 : n));
  return { ...game, visits, legsWon, legWinner: null };
}

export function nextLeg(game: Game): Game {
  return {
    ...game,
    pastLegs: [...game.pastLegs, game.visits],
    visits: [],
    legStarter: (game.legStarter + 1) % game.settings.players.length,
    legWinner: null,
  };
}

/**
 * Rondt het spel af: alleen afgewerkte legs blijven bewaard, een lopende leg vervalt.
 * Het resultaat gaat naar de spelgeschiedenis.
 */
export function finishGame(game: Game): Game {
  const pastLegs = game.legWinner !== null ? [...game.pastLegs, game.visits] : game.pastLegs;
  return { ...game, pastLegs, visits: [], legWinner: null, finished: true, finishedAt: new Date().toISOString() };
}

/** Live cijfers van een kant (team of speler) voor het spelscherm. */
export function sideStats(game: Game, side: number) {
  const mine = (vs: Visit[]) => vs.filter((v) => sideOf(game.settings, v.player) === side);
  const all = mine([...game.pastLegs.flat(), ...game.visits]);
  const leg = mine(game.visits);
  const darts = all.reduce((s, v) => s + v.darts, 0);
  const scored = all.reduce((s, v) => s + (v.bust ? 0 : v.score), 0);
  return {
    average: darts ? (scored / darts) * 3 : 0,
    legDarts: leg.reduce((s, v) => s + v.darts, 0),
    last: leg[leg.length - 1] ?? null,
    max180: all.filter((v) => !v.bust && v.score === 180).length,
  };
}
