import { checkoutRoute } from './checkout';
import { isPossibleVisit, sideCount, sideOf, type Game, type Visit } from './game';

export interface PlayerStats {
  games: number;
  gamesWon: number;
  legsPlayed: number;
  legsWon: number;
  average: number;
  first9: number;
  highest: number;
  n180: number;
  n140: number;
  n100: number;
  n60: number;
  highestCheckout: number;
  tonCheckouts: number;
  checkouts: number;
  checkoutChances: number;
  checkoutPct: number | null;
  bestLeg: number | null;
  avgDartsWonLeg: number | null;
  busts: number;
  darts: number;
  /** De 5 meestgegooide beurtscores (busts niet meegeteld), vaakst eerst. */
  topScores: { score: number; count: number }[];
}

/** Afgewerkte legs van een spel (een lopende leg zonder winnaar telt niet mee). */
export function completedLegs(game: Game): Visit[][] {
  return game.legWinner !== null ? [...game.pastLegs, game.visits] : game.pastLegs;
}

/** Winnende kant (team of speler) van een spel: de meeste legs (geen winnaar bij gelijkstand of solo). */
export function gameWinner(game: Game): number | null {
  if (sideCount(game.settings) < 2) return null;
  const max = Math.max(...game.legsWon);
  if (max === 0) return null;
  const leaders = game.legsWon.flatMap((n, i) => (n === max ? [i] : []));
  return leaders.length === 1 ? leaders[0] : null;
}

/** Kan de speler met deze rest uitgooien in één beurt? (= een uitgooi-kans) */
function canFinish(rest: number, doubleOut: boolean): boolean {
  return doubleOut ? checkoutRoute(rest) !== null : rest <= 180 && isPossibleVisit(rest);
}

/** Statistieken van één speler over één of meerdere spellen. */
export function statsFor(entries: { game: Game; player: number }[]): PlayerStats {
  let games = 0, gamesWon = 0, legsPlayed = 0, legsWon = 0;
  let darts = 0, scored = 0, f9darts = 0, f9scored = 0;
  let highest = 0, n180 = 0, n140 = 0, n100 = 0, n60 = 0;
  let highestCheckout = 0, tonCheckouts = 0, checkouts = 0, checkoutChances = 0;
  let bestLeg: number | null = null, wonLegDarts = 0, busts = 0;
  const scoreCounts = new Map<number, number>();

  for (const { game, player } of entries) {
    games++;
    const side = sideOf(game.settings, player);
    if (gameWinner(game) === side) gamesWon++;
    const { startScore, doubleOut } = game.settings;

    for (const leg of completedLegs(game)) {
      legsPlayed++;
      // Bij teams delen de teamleden één rest; "darts per leg" telt de darts van het hele team.
      let rest = startScore;
      let legDarts = 0;
      let turn = 0;
      for (const v of leg) {
        if (sideOf(game.settings, v.player) !== side) continue;
        const s = v.bust ? 0 : v.score;
        legDarts += v.darts;
        if (!v.bust && s === rest) {
          legsWon++;
          bestLeg = bestLeg === null ? legDarts : Math.min(bestLeg, legDarts);
          wonLegDarts += legDarts;
        }
        if (v.player !== player) {
          rest -= s;
          continue;
        }
        darts += v.darts;
        scored += s;
        if (turn < 3) {
          f9darts += v.darts;
          f9scored += s;
        }
        turn++;
        if (v.bust) busts++;
        else scoreCounts.set(s, (scoreCounts.get(s) ?? 0) + 1);
        highest = Math.max(highest, s);
        if (s === 180) n180++;
        else if (s >= 140) n140++;
        else if (s >= 100) n100++;
        else if (s >= 60) n60++;

        if (canFinish(rest, doubleOut)) checkoutChances++;
        if (!v.bust && s === rest) {
          checkouts++;
          highestCheckout = Math.max(highestCheckout, s);
          if (s >= 100) tonCheckouts++;
        }
        rest -= s;
      }
    }
  }

  return {
    games,
    gamesWon,
    legsPlayed,
    legsWon,
    average: darts ? (scored / darts) * 3 : 0,
    first9: f9darts ? (f9scored / f9darts) * 3 : 0,
    highest,
    n180,
    n140,
    n100,
    n60,
    highestCheckout,
    tonCheckouts,
    checkouts,
    checkoutChances,
    checkoutPct: checkoutChances ? (checkouts / checkoutChances) * 100 : null,
    bestLeg,
    avgDartsWonLeg: legsWon ? wonLegDarts / legsWon : null,
    busts,
    darts,
    topScores: [...scoreCounts]
      .map(([score, count]) => ({ score, count }))
      .sort((a, b) => b.count - a.count || b.score - a.score)
      .slice(0, 5),
  };
}

/** Lokale datum als 'JJJJ-MM-DD', om spellen per dag te groeperen. */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dayLabel(key: string): string {
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return 'Vandaag';
  if (key === yesterday) return 'Gisteren';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
