import { useState } from 'react';
import { isTeamGame, sideName, sideOf, type Game } from './game';
import type { RosterPlayer } from './Setup';
import { dayKey, dayLabel, gameWinner, statsFor, type PlayerStats } from './stats';

/* ---------- Gedeelde statistiekentabel ---------- */

interface Row {
  label: string;
  num: (s: PlayerStats) => number | null;
  text?: (s: PlayerStats) => string;
  best?: 'high' | 'low';
  gamesOnly?: boolean;
}

const fmt1 = (n: number | null) => (n === null ? '–' : n.toFixed(1));

const GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: 'Resultaat',
    rows: [
      { label: 'Spellen gewonnen', num: (s) => s.gamesWon, text: (s) => `${s.gamesWon} / ${s.games}`, best: 'high', gamesOnly: true },
      { label: 'Legs gewonnen', num: (s) => s.legsWon, text: (s) => `${s.legsWon} / ${s.legsPlayed}`, best: 'high' },
    ],
  },
  {
    title: 'Scoren',
    rows: [
      { label: 'Gemiddelde (3 darts)', num: (s) => s.average, text: (s) => fmt1(s.average), best: 'high' },
      { label: 'Eerste 9', num: (s) => s.first9, text: (s) => fmt1(s.first9), best: 'high' },
      { label: 'Hoogste beurt', num: (s) => s.highest, best: 'high' },
      { label: '180', num: (s) => s.n180, best: 'high' },
      { label: '140–179', num: (s) => s.n140, best: 'high' },
      { label: '100–139', num: (s) => s.n100, best: 'high' },
      { label: '60–99', num: (s) => s.n60, best: 'high' },
    ],
  },
  {
    title: 'Uitgooien',
    rows: [
      { label: 'Hoogste uitgooi', num: (s) => s.highestCheckout || null, best: 'high' },
      { label: 'Uitgooien 100+', num: (s) => s.tonCheckouts, best: 'high' },
      {
        label: 'Uitgooi %',
        num: (s) => s.checkoutPct,
        text: (s) => (s.checkoutPct === null ? '–' : `${Math.round(s.checkoutPct)}% (${s.checkouts}/${s.checkoutChances})`),
        best: 'high',
      },
      { label: 'Beste leg', num: (s) => s.bestLeg, text: (s) => (s.bestLeg === null ? '–' : `${s.bestLeg} darts`), best: 'low' },
      { label: 'Gem. darts per gewonnen leg', num: (s) => s.avgDartsWonLeg, text: (s) => fmt1(s.avgDartsWonLeg), best: 'low' },
    ],
  },
  {
    title: 'Meest gegooid',
    rows: [1, 2, 3, 4, 5].map((rank) => {
      const top = (s: PlayerStats) => s.topScores[rank - 1];
      return {
        label: `${rank}.`,
        num: (s: PlayerStats) => top(s)?.score ?? null,
        text: (s: PlayerStats) => (top(s) ? `${top(s).score} (${top(s).count}×)` : '–'),
      };
    }),
  },
  {
    title: 'Overig',
    rows: [
      { label: 'Busts', num: (s) => s.busts },
      { label: 'Darts gegooid', num: (s) => s.darts },
    ],
  },
];

function StatTable({ columns, showGames }: { columns: { name: string; stats: PlayerStats }[]; showGames: boolean }) {
  const isBest = (row: Row, i: number) => {
    if (!row.best || columns.length < 2) return false;
    const nums = columns.map((c) => row.num(c.stats));
    const mine = nums[i];
    const valid = nums.filter((n): n is number => n !== null);
    if (mine === null || valid.length === 0) return false;
    const target = row.best === 'high' ? Math.max(...valid) : Math.min(...valid);
    return mine === target && (row.best === 'low' || target > 0);
  };
  const show = (row: Row, s: PlayerStats) => (row.text ? row.text(s) : (row.num(s) ?? '–').toString());

  return (
    <div className="table-wrap">
      <table>
        {columns.length > 1 && (
          <thead>
            <tr>
              <th />
              {columns.map((c, i) => (
                <th key={i}>{c.name}</th>
              ))}
            </tr>
          </thead>
        )}
        {GROUPS.map((g) => (
          <tbody key={g.title}>
            <tr className="group">
              <td colSpan={columns.length + 1}>{g.title}</td>
            </tr>
            {g.rows
              .filter((r) => showGames || !r.gamesOnly)
              .map((row) => (
                <tr key={row.label}>
                  <td className="label">{row.label}</td>
                  {columns.map((c, i) => (
                    <td key={i} className={isBest(row, i) ? 'best' : ''}>
                      {show(row, c.stats)}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

/* ---------- Na afloop van een spel ---------- */

export function GameStatsScreen({ game, onRematch, onNew }: { game: Game; onRematch: () => void; onNew: () => void }) {
  const { players, startScore, doubleOut } = game.settings;
  const teams = isTeamGame(game.settings);
  const legsPlayed = game.pastLegs.length;
  const winner = gameWinner(game);
  const headline =
    players.length === 1
      ? `${legsPlayed} ${legsPlayed === 1 ? 'leg' : 'legs'} gespeeld`
      : winner !== null
        ? `${sideName(game.settings, winner)} ${teams ? 'winnen' : 'wint'}`
        : 'Gelijkspel';
  const columns = players.map((name, i) => ({ name, stats: statsFor([{ game, player: i }]) }));

  return (
    <main className="stats">
      <h1>{headline}</h1>
      <p className="sub">
        {teams && <>{game.settings.teamSize} tegen {game.settings.teamSize} · </>}
        {players.length > 1 && <>Stand {game.legsWon.join(' – ')} · </>}
        {startScore} · {doubleOut ? 'double out' : 'single out'}
      </p>
      <StatTable columns={columns} showGames={false} />
      <button className="primary big" onClick={onRematch}>
        Opnieuw met dezelfde spelers
      </button>
      <button className="secondary" onClick={onNew}>
        Nieuw spel
      </button>
    </main>
  );
}

/* ---------- Onderlinge vergelijking van twee spelers ---------- */

interface Duel {
  game: Game;
  a: number;
  b: number;
  day: string;
}

/** Spellen waarin beide spelers tegen elkaar speelden (in verschillende teams of elk voor zich). */
function duelsBetween(history: Game[], idA: string, idB: string, onlyOneVsOne: boolean): Duel[] {
  return history.flatMap((game) => {
    const s = game.settings;
    const a = s.playerIds.indexOf(idA);
    const b = s.playerIds.indexOf(idB);
    if (a < 0 || b < 0 || sideOf(s, a) === sideOf(s, b)) return [];
    if (onlyOneVsOne && s.players.length !== 2) return [];
    return [{ game, a, b, day: dayKey(game.finishedAt ?? game.startedAt) }];
  });
}

function tally(duels: Duel[]) {
  let winsA = 0, winsB = 0, draws = 0, legsA = 0, legsB = 0;
  for (const { game, a, b } of duels) {
    const sa = sideOf(game.settings, a);
    const sb = sideOf(game.settings, b);
    const w = gameWinner(game);
    if (w === sa) winsA++;
    else if (w === sb) winsB++;
    else draws++;
    legsA += game.legsWon[sa];
    legsB += game.legsWon[sb];
  }
  return { winsA, winsB, draws, legsA, legsB };
}

function HeadToHead({ players, history }: { players: { id: string; name: string }[]; history: Game[] }) {
  const [idA, setIdA] = useState(players[0].id);
  const [idB, setIdB] = useState<string | null>(null);
  const [onlyOneVsOne, setOnlyOneVsOne] = useState(true);
  const [day, setDay] = useState('all');

  // Standaard tegenstander: met wie speler A de meeste duels speelde.
  const others = players.filter((p) => p.id !== idA);
  const mostPlayed = [...others].sort(
    (x, y) => duelsBetween(history, idA, y.id, onlyOneVsOne).length - duelsBetween(history, idA, x.id, onlyOneVsOne).length,
  )[0];
  const b = idB && idB !== idA ? idB : mostPlayed.id;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? '';
  const nameA = nameOf(idA);
  const nameB = nameOf(b);

  const all = duelsBetween(history, idA, b, onlyOneVsOne);
  const days = [...new Set(all.map((d) => d.day))].sort().reverse();
  const activeDay = day !== 'all' && days.includes(day) ? day : 'all';
  const duels = activeDay === 'all' ? all : all.filter((d) => d.day === activeDay);
  const t = tally(duels);

  const pick = (label: string, value: string, onChange: (id: string) => void, exclude: string) => (
    <label className="vs-pick">
      <span>{label}</span>
      <select className="day-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {players
          .filter((p) => p.id !== exclude)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
      </select>
    </label>
  );

  return (
    <>
      <div className="vs-picks">
        {pick('Speler', idA, (id) => setIdA(id), '')}
        <span className="vs">vs</span>
        {pick('Tegenstander', b, (id) => setIdB(id), idA)}
      </div>
      <label className="toggle">
        <input type="checkbox" checked={onlyOneVsOne} onChange={(e) => setOnlyOneVsOne(e.target.checked)} />
        Alleen 1 tegen 1 (anders ook spellen met meer spelers of teams)
      </label>

      {all.length === 0 ? (
        <p className="sub">
          {nameA} en {nameB} hebben nog niet tegen elkaar gespeeld{onlyOneVsOne ? ' in een 1 tegen 1' : ''}.
        </p>
      ) : (
        <>
          <select className="day-select" value={activeDay} onChange={(e) => setDay(e.target.value)}>
            <option value="all">Alle dagen ({days.length})</option>
            {days.map((d) => (
              <option key={d} value={d}>
                {dayLabel(d)}
              </option>
            ))}
          </select>

          <div className="scoreboard">
            <div className={t.winsA > t.winsB ? 'lead' : ''}>
              <span className="pname">{nameA}</span>
              <span className="big">{t.winsA}</span>
            </div>
            <div className="mid">
              <span className="muted">spellen gewonnen</span>
              <span className="muted">
                legs {t.legsA}–{t.legsB}
                {t.draws > 0 && ` · ${t.draws} gelijk`}
              </span>
            </div>
            <div className={t.winsB > t.winsA ? 'lead' : ''}>
              <span className="pname">{nameB}</span>
              <span className="big">{t.winsB}</span>
            </div>
          </div>

          <StatTable
            columns={[
              { name: nameA, stats: statsFor(duels.map((d) => ({ game: d.game, player: d.a }))) },
              { name: nameB, stats: statsFor(duels.map((d) => ({ game: d.game, player: d.b }))) },
            ]}
            showGames
          />

          {activeDay === 'all' && days.length > 1 && (
            <>
              <h2 className="list-title">Per dag</h2>
              <ul className="games">
                {days.map((d) => {
                  const ds = all.filter((x) => x.day === d);
                  const dt = tally(ds);
                  const avgA = statsFor(ds.map((x) => ({ game: x.game, player: x.a }))).average;
                  const avgB = statsFor(ds.map((x) => ({ game: x.game, player: x.b }))).average;
                  return (
                    <li key={d} className={dt.winsA > dt.winsB ? 'won' : dt.winsB > dt.winsA ? 'lost' : 'draw'} onClick={() => setDay(d)}>
                      <div>
                        <b>{dayLabel(d)}</b>
                        <span className="muted">
                          {ds.length} {ds.length === 1 ? 'spel' : 'spellen'} · legs {dt.legsA}–{dt.legsB}
                        </span>
                      </div>
                      <div className="right">
                        <b>
                          {dt.winsA}–{dt.winsB}
                        </b>
                        <span className="muted">
                          gem. {avgA.toFixed(1)} / {avgB.toFixed(1)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <h2 className="list-title">Spellen</h2>
          <ul className="games">
            {[...duels].reverse().map(({ game, a, b: pb }) => {
              const s = game.settings;
              const sa = sideOf(s, a);
              const sb = sideOf(s, pb);
              const w = gameWinner(game);
              const time = new Date(game.finishedAt ?? game.startedAt).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
              const extra = s.players.length > 2 ? (isTeamGame(s) ? ` · ${s.teamSize} tegen ${s.teamSize}` : ` · ${s.players.length} spelers`) : '';
              return (
                <li key={game.id} className={w === sa ? 'won' : w === sb ? 'lost' : 'draw'}>
                  <div>
                    <b>{w === sa ? `${nameA} wint` : w === sb ? `${nameB} wint` : w === null ? 'Gelijkspel' : `${sideName(s, w)} wint`}</b>
                    <span className="muted">
                      {activeDay === 'all' ? `${dayLabel(dayKey(game.finishedAt ?? game.startedAt))}, ` : ''}
                      {time} · {s.startScore}
                      {extra}
                    </span>
                  </div>
                  <div className="right">
                    <b>
                      {game.legsWon[sa]}–{game.legsWon[sb]}
                    </b>
                    <span className="muted">
                      gem. {statsFor([{ game, player: a }]).average.toFixed(1)} / {statsFor([{ game, player: pb }]).average.toFixed(1)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

/* ---------- Statistieken per speler en per dag ---------- */

export function PlayerStatsScreen({
  roster,
  history,
  onBack,
  onForget,
}: {
  roster: RosterPlayer[];
  history: Game[];
  onBack: () => void;
  onForget: (playerId: string) => void;
}) {
  // Spelers: de opgeslagen lijst, aangevuld met verwijderde spelers die nog in de geschiedenis staan.
  const names = new Map<string, string>();
  for (const g of history) g.settings.playerIds.forEach((id, i) => id && names.set(id, g.settings.players[i]));
  for (const p of roster) names.set(p.id, p.name);
  const players = [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));

  const [mode, setMode] = useState<'player' | 'versus'>('player');
  const [playerId, setPlayerId] = useState<string | null>(players[0]?.id ?? null);
  const [day, setDay] = useState<string | null>(null);

  const entries = history.flatMap((game) => {
    const i = playerId ? game.settings.playerIds.indexOf(playerId) : -1;
    return i >= 0 ? [{ game, player: i, day: dayKey(game.finishedAt ?? game.startedAt) }] : [];
  });
  const days = [...new Set(entries.map((e) => e.day))].sort().reverse();
  const activeDay = day === 'all' || (day && days.includes(day)) ? day : (days[0] ?? 'all');
  const shown = activeDay === 'all' ? entries : entries.filter((e) => e.day === activeDay);
  const name = players.find((p) => p.id === playerId)?.name ?? '';
  const removed = playerId !== null && !roster.some((p) => p.id === playerId);

  const forget = () => {
    if (!playerId) return;
    const ok = confirm(
      `Alle statistieken van ${name} definitief wissen?\n\n` +
        `Spellen tegen anderen blijven bewaard voor de tegenstanders, met "Verwijderde speler" als naam. Dit kan niet ongedaan gemaakt worden.`,
    );
    if (!ok) return;
    onForget(playerId);
    setPlayerId(players.find((p) => p.id !== playerId)?.id ?? null);
    setDay(null);
  };

  return (
    <main className="stats">
      <div className="topbar">
        <button className="ghost" onClick={onBack}>
          ← Terug
        </button>
      </div>
      <h1>Statistieken</h1>

      {players.length > 1 && (
        <div className="segmented two">
          <button className={mode === 'player' ? 'active' : ''} onClick={() => setMode('player')}>
            Per speler
          </button>
          <button className={mode === 'versus' ? 'active' : ''} onClick={() => setMode('versus')}>
            Onderling
          </button>
        </div>
      )}

      {players.length === 0 ? (
        <p className="sub">Er zijn nog geen spelers. Voeg spelers toe op het startscherm en speel een spel.</p>
      ) : mode === 'versus' && players.length > 1 ? (
        <HeadToHead players={players} history={history} />
      ) : (
        <>
          <div className="chips">
            {players.map((p) => (
              <button
                key={p.id}
                className={`chip ${p.id === playerId ? 'active' : ''}`}
                onClick={() => {
                  setPlayerId(p.id);
                  setDay(null);
                }}
              >
                {p.name}
                {!roster.some((r) => r.id === p.id) && ' †'}
              </button>
            ))}
          </div>

          {removed && (
            <div className="removed-note">
              <span>{name} is verwijderd uit de spelerslijst.</span>
              <button className="danger-outline" onClick={forget}>
                Statistieken wissen
              </button>
            </div>
          )}

          {entries.length === 0 ? (
            <p className="sub">{name} heeft nog geen afgewerkte spellen.</p>
          ) : (
            <>
              <select className="day-select" value={activeDay} onChange={(e) => setDay(e.target.value)}>
                {days.map((d) => (
                  <option key={d} value={d}>
                    {dayLabel(d)}
                  </option>
                ))}
                <option value="all">Alle dagen</option>
              </select>

              <StatTable columns={[{ name, stats: statsFor(shown) }]} showGames />

              <h2 className="list-title">Spellen</h2>
              <ul className="games">
                {[...shown].reverse().map(({ game, player }) => {
                  const s = game.settings;
                  const { players: names, startScore } = s;
                  const side = sideOf(s, player);
                  const opponents = names.filter((_, i) => sideOf(s, i) !== side);
                  const mates = names.filter((_, i) => i !== player && sideOf(s, i) === side);
                  const winner = gameWinner(game);
                  const result = names.length < 2 ? 'solo' : winner === side ? 'won' : winner === null ? 'draw' : 'lost';
                  const avg = statsFor([{ game, player }]).average;
                  const time = new Date(game.finishedAt ?? game.startedAt).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
                  return (
                    <li key={game.id} className={result}>
                      <div>
                        <b>
                          {mates.length > 0 && `met ${mates.join(' & ')} `}
                          {opponents.length ? `vs ${opponents.join(mates.length ? ' & ' : ', ')}` : 'Solo'}
                        </b>
                        <span className="muted">
                          {activeDay === 'all' ? `${dayLabel(dayKey(game.finishedAt ?? game.startedAt))}, ` : ''}
                          {time} · {startScore}
                        </span>
                      </div>
                      <div className="right">
                        {names.length > 1 && <b>{game.legsWon[side]}–{Math.max(...game.legsWon.filter((_, i) => i !== side))}</b>}
                        <span className="muted">gem. {avg.toFixed(1)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      )}
    </main>
  );
}
