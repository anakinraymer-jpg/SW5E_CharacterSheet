// Who is crewing the ship (stage 4): characters saved on this device, or typed-in crew.
import { DEPLOYMENTS, crewSheet, techDie, totalRanks, type Deployment, type ShipCrew } from "../crew";
import type { ShipStats, Starship } from "../starship";
import type { Character } from "../types";
import { formatModifier } from "../utils";
import NumberInput from "./NumberInput";

interface Props {
  ship: Starship;
  stats: ShipStats;
  crew: ShipCrew[]; // already brought up to date from saved characters
  characters: Character[];
  onChange: (ship: Starship) => void;
}

const newId = () => Math.random().toString(36).slice(2, 10);

export default function ShipStations({ ship, stats, crew, characters, onChange }: Props) {
  const patch = (id: string, change: Partial<ShipCrew>) =>
    onChange({ ...ship, crew: crew.map((m) => (m.id === id ? { ...m, ...change } : m)) });
  const remove = (id: string) =>
    onChange({
      ...ship,
      crew: crew.filter((m) => m.id !== id),
      weapons: ship.weapons.map((w) => (w.gunnerId === id ? { ...w, gunnerId: undefined } : w)),
    });

  function add(value: string) {
    const c = characters.find((x) => x.id === value);
    const member: ShipCrew = c
      ? { id: newId(), characterId: c.id, station: "", ...crewSheet(c) }
      : { id: newId(), station: "", name: "Crew member", proficiency: 0, dex: 0, piloting: 0, ranks: {}, gunningStyles: [] };
    onChange({ ...ship, crew: [...crew, member] });
  }

  return (
    <>
      {crew.map((m) => (
        <Member key={m.id} member={m} stats={stats} linked={characters.some((c) => c.id === m.characterId)} patch={patch} remove={remove} />
      ))}
      <select aria-label="Add a crew member" value="" onChange={(e) => e.target.value && add(e.target.value)}>
        <option value="">Add a crew member...</option>
        {characters
          .filter((c) => !crew.some((m) => m.characterId === c.id))
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name || "Unnamed"}
            </option>
          ))}
        <option value="typed">Someone else (type them in)</option>
      </select>
      <p className="section-hint">
        Characters saved on this device stay up to date with their sheets. Choose each weapon's gunner under Weapons.
      </p>
    </>
  );
}

// What the member needs at their station.
function stationNote(m: ShipCrew, stats: ShipStats): string {
  const rank = m.station ? (m.ranks[m.station] ?? 0) : 0;
  const notes: string[] = [];
  if (m.station === "Pilot") notes.push(`Piloting ${formatModifier(m.piloting)}`);
  if (m.station === "Operator") notes.push(`Disruption save DC ${8 + m.proficiency + stats.mods.cha}`);
  if (m.station === "Mechanic" && rank) notes.push(`Tech die ${techDie(rank)}`);
  if (m.station && m.station !== "Mechanic") notes.push(`Power die ${stats.powerDie}`);
  return notes.join(" · ");
}

function Member({
  member: m,
  stats,
  linked,
  patch,
  remove,
}: {
  member: ShipCrew;
  stats: ShipStats;
  linked: boolean;
  patch: (id: string, change: Partial<ShipCrew>) => void;
  remove: (id: string) => void;
}) {
  const ranks = DEPLOYMENTS.filter((d) => m.ranks[d]).map((d) => `${d} ${m.ranks[d]}`);
  const note = stationNote(m, stats);
  const number = (key: "proficiency" | "dex" | "piloting", label: string) => (
    <div className="field">
      <label htmlFor={`${key}-${m.id}`}>{label}</label>
      <NumberInput id={`${key}-${m.id}`} min={-5} max={30} stepper={false} value={m[key]} onValue={(n) => patch(m.id, { [key]: n })} />
    </div>
  );

  return (
    <div className="ship-weapon">
      <div className="ship-row">
        <strong>{m.name}</strong>
        <select aria-label={`${m.name} station`} value={m.station} onChange={(e) => patch(m.id, { station: e.target.value as Deployment | "" })}>
          <option value="">No station</option>
          {DEPLOYMENTS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>
      <p className="section-hint">
        {ranks.length ? ranks.join(", ") : "No deployment ranks"} · proficiency {formatModifier(m.proficiency)}
        {!linked && m.characterId ? " · saved copy (this character is not on this device)" : ""}
      </p>
      {note && <p>{note}</p>}

      {!linked && !m.characterId && (
        <details className="ship-feature">
          <summary>Edit details</summary>
          <div className="field-grid">
            <div className="field">
              <label htmlFor={`name-${m.id}`}>Name</label>
              <input id={`name-${m.id}`} type="text" value={m.name} onChange={(e) => patch(m.id, { name: e.target.value })} />
            </div>
            {number("proficiency", "Proficiency bonus")}
            {number("dex", "Dexterity modifier")}
            {number("piloting", "Piloting bonus")}
            {DEPLOYMENTS.map((d) => (
              <div className="field" key={d}>
                <label htmlFor={`rank-${d}-${m.id}`}>{d} rank</label>
                <NumberInput
                  id={`rank-${d}-${m.id}`}
                  min={0}
                  max={5}
                  value={m.ranks[d] ?? 0}
                  onValue={(n) => {
                    if (n < 0 || n > 5) return;
                    const next = { ...m.ranks, [d]: n };
                    patch(m.id, { ranks: next, proficiency: totalRanks(next) === 0 ? 0 : m.proficiency || 2 });
                  }}
                />
              </div>
            ))}
          </div>
          {["Cannoneer", "Heavy Gunner"].map((style) => (
            <label key={style} className="ship-check ship-row">
              <input
                type="checkbox"
                checked={m.gunningStyles.includes(style)}
                onChange={(e) =>
                  patch(m.id, { gunningStyles: e.target.checked ? [...m.gunningStyles, style] : m.gunningStyles.filter((x) => x !== style) })
                }
              />
              {style} gunning style
            </label>
          ))}
        </details>
      )}
      <div className="ship-row">
        <button type="button" className="btn btn-danger btn-small" onClick={() => remove(m.id)}>
          Remove
        </button>
      </div>
    </div>
  );
}
