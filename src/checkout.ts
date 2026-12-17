// Berekent een uitgooi-suggestie (max. 3 darts, laatste dart op een dubbel).

interface Dart {
  label: string;
  value: number;
  kind: 'S' | 'D' | 'T';
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const SINGLES: Dart[] = [...range(1, 20).map((n) => ({ label: `${n}`, value: n, kind: 'S' as const })), { label: '25', value: 25, kind: 'S' }];
const DOUBLES: Dart[] = [...range(1, 20).map((n) => ({ label: `D${n}`, value: 2 * n, kind: 'D' as const })), { label: 'Bull', value: 50, kind: 'D' }];
const TREBLES: Dart[] = range(1, 20).map((n) => ({ label: `T${n}`, value: 3 * n, kind: 'T' as const }));
const ALL: Dart[] = [...TREBLES, ...SINGLES, ...DOUBLES];

// Favoriete dubbels om op uit te gooien, van meest naar minst geliefd.
const DOUBLE_PREFERENCE = [20, 16, 8, 18, 12, 10, 4, 14, 6, 2, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1];

// Lagere kost = betere route. Eerst zo weinig mogelijk darts, dan een geliefde dubbel,
// dan 'gewone' voorbereidende darts (enkels, hoge trebles) boven 25/Bull/dubbels.
function finishCost(d: Dart): number {
  return d.label === 'Bull' ? 10 : DOUBLE_PREFERENCE.indexOf(d.value / 2);
}

function setupCost(d: Dart): number {
  if (d.label === '25') return 6;
  if (d.kind === 'D') return 8; // ook Bull als voorbereiding
  if (d.kind === 'T') return 1 + (20 - d.value / 3) * 0.3;
  return 0.5;
}

function routeCost(route: Dart[]): number {
  const finish = route[route.length - 1];
  const setup = route.slice(0, -1);
  return route.length * 1000 + finishCost(finish) + setup.reduce((s, d) => s + setupCost(d), 0);
}

const cache = new Map<number, string[] | null>();

/** Beste uitgooi-route voor een resterende score, of null als dat niet kan in 3 darts. */
export function checkoutRoute(rest: number): string[] | null {
  if (rest < 2 || rest > 170) return null;
  const cached = cache.get(rest);
  if (cached !== undefined) return cached;

  let best: Dart[] | null = null;
  const consider = (route: Dart[]) => {
    if (!best || routeCost(route) < routeCost(best)) best = route;
  };

  for (const fin of DOUBLES) {
    const need = rest - fin.value;
    if (need < 0) continue;
    if (need === 0) consider([fin]);
    for (const a of ALL) {
      if (a.value === need) consider([a, fin]);
      for (const b of ALL) {
        if (a.value + b.value === need) consider([a, b, fin]);
      }
    }
  }

  let result: string[] | null = null;
  if (best) {
    const route: Dart[] = best;
    const setup = route.slice(0, -1).sort((x, y) => y.value - x.value);
    result = [...setup, route[route.length - 1]].map((d) => d.label);
  }
  cache.set(rest, result);
  return result;
}
