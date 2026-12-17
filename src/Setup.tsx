import { useState, type FormEvent } from 'react';
import { uid, type Settings } from './game';
import { useInstallPrompt } from './install';

export interface RosterPlayer {
  id: string;
  name: string;
}

const MAX_PLAYERS = 6;

export function SetupScreen({
  roster,
  initial,
  onRoster,
  onStart,
  onStats,
}: {
  roster: RosterPlayer[];
  initial: Settings;
  onRoster: (r: RosterPlayer[]) => void;
  onStart: (s: Settings) => void;
  onStats: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(initial.playerIds.filter((id) => roster.some((p) => p.id === id)));
  const [startScore, setStartScore] = useState(initial.startScore);
  const [doubleOut, setDoubleOut] = useState(initial.doubleOut);
  const [teamSize, setTeamSize] = useState(initial.teamSize ?? 1);
  const [newName, setNewName] = useState('');
  const [manage, setManage] = useState(false);
  const install = useInstallPrompt();

  const nameOf = (id: string) => roster.find((p) => p.id === id)?.name ?? '?';
  const available = roster.filter((p) => !selected.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  const teams = teamSize > 1;
  const needed = teams ? teamSize * 2 : MAX_PLAYERS;
  const full = selected.length >= needed;
  const ready = teams ? selected.length === needed : selected.length > 0;
  const teamOf = (i: number) => i % 2;

  const select = (id: string) => {
    if (!full && !selected.includes(id)) setSelected([...selected, id]);
  };

  const addNew = (e: FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const existing = roster.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      select(existing.id);
    } else {
      const p = { id: uid(), name };
      onRoster([...roster, p]);
      if (!full) setSelected([...selected, p.id]);
    }
    setNewName('');
  };

  const removeFromRoster = (p: RosterPlayer) => {
    if (!confirm(`${p.name} verwijderen uit de spelerslijst?\nDe statistieken van gespeelde spellen blijven bewaard.`)) return;
    onRoster(roster.filter((r) => r.id !== p.id));
  };

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= selected.length) return;
    const next = [...selected];
    [next[i], next[j]] = [next[j], next[i]];
    setSelected(next);
  };

  const start = () =>
    onStart({ startScore, doubleOut, teamSize, playerIds: selected, players: selected.map(nameOf) });

  const modes = [
    { size: 1, label: '1 tegen 1' },
    { size: 2, label: '2 tegen 2' },
    { size: 3, label: '3 tegen 3' },
  ];

  return (
    <main className="setup">
      <div className="topbar">
        {install ? (
          <button className="secondary" onClick={install}>
            📲 Installeer app
          </button>
        ) : (
          <span />
        )}
        <button className="secondary" onClick={onStats}>
          📊 Statistieken
        </button>
      </div>
      <div className="brand">
        <img src="./logo.png" alt="K.V.C. Eendracht Ubbersel" />
        <h1>Darts</h1>
      </div>

      <section>
        <h2>Spelvorm</h2>
        <div className="segmented">
          {modes.map((m) => (
            <button key={m.size} className={m.size === teamSize ? 'active' : ''} onClick={() => setTeamSize(m.size)}>
              {m.label}
            </button>
          ))}
        </div>
        {teams && (
          <p className="empty">
            Kies {needed} spelers. De teams gooien om beurten: speler 1, 3{teamSize === 3 ? ', 5' : ''} vormen team 1, speler 2,
            4{teamSize === 3 ? ', 6' : ''} team 2. Elk team deelt één score.
          </p>
        )}
      </section>

      <section>
        <h2>
          Spelers in dit spel
          {teams && (
            <span className="count">
              {' '}
              ({selected.length}/{needed})
            </span>
          )}
        </h2>
        {selected.length === 0 && <p className="empty">Kies hieronder spelers of voeg een nieuwe speler toe.</p>}
        {selected.length > needed && (
          <p className="empty warn">Te veel spelers voor {teamSize} tegen {teamSize}: haal er {selected.length - needed} uit.</p>
        )}
        {selected.map((id, i) => (
          <div className={`player-row selected ${teams && i < needed ? `team${teamOf(i) + 1}` : ''}`} key={id}>
            <span className="order">{i + 1}</span>
            <span className="pname">{nameOf(id)}</span>
            {teams && i < needed && <span className="team-tag">Team {teamOf(i) + 1}</span>}
            {selected.length > 1 && (
              <>
                <button className="icon" aria-label="Naar boven" disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button className="icon" aria-label="Naar beneden" disabled={i === selected.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
              </>
            )}
            <button className="icon" aria-label="Uit dit spel halen" onClick={() => setSelected(selected.filter((s) => s !== id))}>
              ✕
            </button>
          </div>
        ))}
      </section>

      <section>
        <div className="section-head">
          <h2>Opgeslagen spelers</h2>
          {roster.length > 0 && (
            <button className="link" onClick={() => setManage(!manage)}>
              {manage ? 'Klaar' : 'Beheren'}
            </button>
          )}
        </div>
        {manage ? (
          <div className="chips">
            {[...roster]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((p) => (
                <button key={p.id} className="chip danger" onClick={() => removeFromRoster(p)}>
                  {p.name} ✕
                </button>
              ))}
          </div>
        ) : (
          <div className="chips">
            {available.map((p) => (
              <button key={p.id} className="chip" disabled={full} onClick={() => select(p.id)}>
                + {p.name}
              </button>
            ))}
            {available.length === 0 && roster.length > 0 && <p className="empty">Alle opgeslagen spelers doen mee.</p>}
          </div>
        )}
        <form className="player-row" onSubmit={addNew}>
          <input value={newName} placeholder="Nieuwe speler" onChange={(e) => setNewName(e.target.value)} />
          <button type="submit" className="secondary" disabled={!newName.trim()}>
            Toevoegen
          </button>
        </form>
      </section>

      <section>
        <h2>Spel</h2>
        <div className="segmented">
          {[301, 501, 701].map((s) => (
            <button key={s} className={s === startScore ? 'active' : ''} onClick={() => setStartScore(s)}>
              {s}
            </button>
          ))}
        </div>
        <label className="toggle">
          <input type="checkbox" checked={doubleOut} onChange={(e) => setDoubleOut(e.target.checked)} />
          Uitgooien op dubbel (double out)
        </label>
      </section>

      <button className="primary big" disabled={!ready} onClick={start}>
        Start
      </button>
    </main>
  );
}
