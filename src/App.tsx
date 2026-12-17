import { useEffect, useState } from 'react';
import { checkoutRoute } from './checkout';
import {
  addVisit,
  checkVisit,
  currentPlayer,
  finishGame,
  newGame,
  isTeamGame,
  nextLeg,
  remaining,
  sideCount,
  sideMembers,
  sideName,
  sideOf,
  sideStats,
  undo,
  type Game,
  type Settings,
} from './game';
import { SetupScreen, type RosterPlayer } from './Setup';
import { GameStatsScreen, PlayerStatsScreen } from './StatsScreens';

const STORAGE_KEY = 'darts-scorer:v2';

interface Stored {
  roster: RosterPlayer[];
  /** Afgewerkte spellen (met minstens één gespeelde leg). */
  history: Game[];
  game: Game | null;
  lastSettings: Settings;
}

const EMPTY: Stored = {
  roster: [],
  history: [],
  game: null,
  lastSettings: { startScore: 501, doubleOut: true, players: [], playerIds: [] },
};

function load(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<Stored>) };
  } catch {
    /* beschadigde opslag: opnieuw beginnen */
  }
  return EMPTY;
}

/**
 * Wis een (verwijderde) speler uit de geschiedenis. Solo-spellen van die speler verdwijnen;
 * in spellen met anderen wordt de speler anoniem, zodat de statistieken van de tegenstanders blijven kloppen.
 */
function forgetPlayer(history: Game[], id: string): Game[] {
  return history.flatMap((g) => {
    const i = g.settings.playerIds.indexOf(id);
    if (i < 0) return [g];
    if (g.settings.players.length === 1) return [];
    const players = [...g.settings.players];
    const playerIds = [...g.settings.playerIds];
    players[i] = 'Verwijderde speler';
    playerIds[i] = '';
    return [{ ...g, settings: { ...g.settings, players, playerIds } }];
  });
}

export default function App() {
  const [state, setState] = useState<Stored>(load);
  const [view, setView] = useState<'home' | 'stats'>('home');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  // Spel stoppen: afgewerkte legs gaan naar de geschiedenis; zonder afgewerkte leg wordt niets bewaard.
  const stop = () =>
    setState((st) => {
      if (!st.game) return st;
      const done = finishGame(st.game);
      if (done.pastLegs.length === 0) return { ...st, game: null };
      return { ...st, game: done, history: [...st.history, done] };
    });

  const { game } = state;

  if (game?.finished) {
    return (
      <GameStatsScreen
        game={game}
        onRematch={() => setState((st) => ({ ...st, game: newGame(game.settings) }))}
        onNew={() => setState((st) => ({ ...st, game: null }))}
      />
    );
  }
  if (game) {
    return <GameScreen game={game} onChange={(g) => setState((st) => ({ ...st, game: g }))} onStop={stop} />;
  }
  if (view === 'stats') {
    return (
      <PlayerStatsScreen
        roster={state.roster}
        history={state.history}
        onBack={() => setView('home')}
        onForget={(id) => setState((st) => ({ ...st, history: forgetPlayer(st.history, id) }))}
      />
    );
  }
  return (
    <SetupScreen
      roster={state.roster}
      initial={state.lastSettings}
      onRoster={(roster) => setState((st) => ({ ...st, roster }))}
      onStart={(s) => setState((st) => ({ ...st, game: newGame(s), lastSettings: s }))}
      onStats={() => setView('stats')}
    />
  );
}

/* ---------- Spel ---------- */

const QUICK_SCORES = [26, 41, 45, 60, 81, 85, 100, 140, 180];

function GameScreen({ game, onChange, onStop }: { game: Game; onChange: (g: Game) => void; onStop: () => void }) {
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<{ score: number; minDarts: number } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(t);
  }, [flash]);

  const settings = game.settings;
  const { players, startScore, doubleOut } = settings;
  const teams = isTeamGame(settings);
  const sides = Array.from({ length: sideCount(settings) }, (_, i) => i);
  const cur = currentPlayer(game);
  const curSide = sideOf(settings, cur);
  const legNumber = game.pastLegs.length + 1;
  const route = doubleOut ? checkoutRoute(remaining(game, curSide)) : null;

  function submit(score: number) {
    if (game.legWinner !== null) return;
    setInput('');
    const check = checkVisit(game, score);
    switch (check.kind) {
      case 'invalid':
        setFlash(`${score} kan je niet gooien met 3 darts`);
        return;
      case 'bust':
        onChange(addVisit(game, score, 3, true));
        setFlash('Bust!');
        return;
      case 'checkout':
        if (check.minDarts >= 3) onChange(addVisit(game, score, 3));
        else setPending({ score, minDarts: check.minDarts });
        return;
      case 'ok':
        onChange(addVisit(game, score, 3));
    }
  }

  function press(digit: string) {
    const next = (input + digit).replace(/^0+(?=\d)/, '');
    if (Number(next) <= 180) setInput(next);
  }

  function quit() {
    const msg =
      game.pastLegs.length > 0
        ? 'Spel stoppen?\nDe lopende leg telt niet mee; de afgewerkte legs worden bewaard in de statistieken.'
        : 'Spel stoppen?\nEr is nog geen leg afgewerkt, dus er wordt niets bewaard.';
    if (confirm(msg)) onStop();
  }

  return (
    <main className="game">
      <header>
        <button className="ghost" onClick={quit}>
          Stop
        </button>
        <div className="title">
          Leg {legNumber} · {startScore} · {doubleOut ? 'double out' : 'single out'}
        </div>
        <button className="ghost" disabled={game.visits.length === 0} onClick={() => onChange(undo(game))}>
          ↶ Terug
        </button>
      </header>

      <div className={`players n${Math.min(sides.length, 4)}`}>
        {sides.map((i) => {
          const st = sideStats(game, i);
          return (
            <div key={i} className={`player ${i === curSide && game.legWinner === null ? 'active' : ''}`}>
              <div className="name">
                {teams ? `Team ${i + 1}` : players[i]}
                {game.legsWon[i] > 0 && <span className="legs">{game.legsWon[i]}</span>}
              </div>
              {teams && (
                <div className="members">
                  {sideMembers(settings, i).map((p) => (
                    <span key={p} className={p === cur && game.legWinner === null ? 'up' : ''}>
                      {players[p]}
                    </span>
                  ))}
                </div>
              )}
              <div className="rest">{remaining(game, i)}</div>
              <div className="meta">
                gem. {st.average.toFixed(1)}
                {st.last && <> · laatst {st.last.bust ? 'bust' : st.last.score}</>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="hint">
        {teams && game.legWinner === null && (
          <>
            <b>{players[cur]}</b> gooit{route ? ' · ' : ''}
          </>
        )}
        {route ? <>Uitgooien: <b>{route.join(' · ')}</b></> : teams ? '' :' '}</div>

      <div className="entry">
        <div className="display">{input || <span className="placeholder">0</span>}</div>
        {flash && <div className="flash">{flash}</div>}
      </div>

      <div className="quick">
        {QUICK_SCORES.map((s) => (
          <button key={s} onClick={() => submit(s)}>
            {s}
          </button>
        ))}
      </div>

      <div className="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <button className="muted" onClick={() => setInput(input.slice(0, -1))} aria-label="Wissen">
          ⌫
        </button>
        <button onClick={() => press('0')}>0</button>
        <button className="primary" onClick={() => submit(Number(input || 0))}>
          OK
        </button>
      </div>

      {pending && (
        <div className="overlay">
          <div className="dialog">
            <h2>Uitgegooid! 🎯</h2>
            <p>Met hoeveel darts?</p>
            <div className="choices">
              {[1, 2, 3]
                .filter((n) => n >= pending.minDarts)
                .map((n) => (
                  <button
                    key={n}
                    className="primary"
                    onClick={() => {
                      onChange(addVisit(game, pending.score, n));
                      setPending(null);
                    }}
                  >
                    {n}
                  </button>
                ))}
            </div>
            <button className="ghost" onClick={() => setPending(null)}>
              Annuleren
            </button>
          </div>
        </div>
      )}

      {game.legWinner !== null && (
        <div className="overlay">
          <div className="dialog">
            <h2>
              {sideName(settings, game.legWinner)} {teams ? 'winnen' : 'wint'} leg {legNumber}!
            </h2>
            <p>
              In {sideStats(game, game.legWinner).legDarts} darts · stand {game.legsWon.join(' – ')}
            </p>
            <button className="primary big" onClick={() => onChange(nextLeg(game))}>
              Volgende leg
            </button>
            <button className="secondary" onClick={() => onChange(undo(game))}>
              ↶ Laatste beurt ongedaan maken
            </button>
            <button className="secondary" onClick={onStop}>
              Stoppen en statistieken bekijken
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
