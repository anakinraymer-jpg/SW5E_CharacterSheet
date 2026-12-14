// The character's ship crew role (stage 4): prestige, deployment ranks, maneuvers, ventures and
// limited-use features. Shown on the Starship page whether or not this character keeps a ship.
import {
  DEPLOYMENTS,
  crewRole,
  limitedUses,
  maneuversKnown,
  prestigeFor,
  ranksFromPrestige,
  techDie,
  totalRanks,
  unmetVenture,
  type CrewRole,
  type Deployment,
} from "../crew";
import type { Character } from "../types";
import { formatModifier, proficiencyBonus } from "../utils";
import NumberInput from "./NumberInput";
import { useCrewCatalog, type CrewCatalog } from "./useCrewCatalog";

interface Props {
  character: Character;
  onChange: (role: CrewRole) => void;
}

export default function CrewRoleBlock({ character, onChange }: Props) {
  const role = crewRole(character);
  const { catalog, failed } = useCrewCatalog();
  const total = totalRanks(role.ranks);
  const supported = ranksFromPrestige(role.prestige);
  const set = <K extends keyof CrewRole>(key: K, value: CrewRole[K]) => onChange({ ...role, [key]: value });

  return (
    <>
      <div className="field-grid">
        <div className="field">
          <label htmlFor="crew-prestige">Prestige</label>
          <NumberInput id="crew-prestige" min={0} value={role.prestige} onValue={(n) => n >= 0 && set("prestige", n)} />
        </div>
        {DEPLOYMENTS.map((d) => (
          <div className="field" key={d}>
            <label htmlFor={`crew-rank-${d}`}>{d} rank</label>
            <NumberInput
              id={`crew-rank-${d}`}
              min={0}
              max={5}
              value={role.ranks[d] ?? 0}
              onValue={(n) => n >= 0 && n <= 5 && set("ranks", { ...role.ranks, [d]: n })}
            />
          </div>
        ))}
      </div>
      <p className="section-hint">
        Total rank {total}. Prestige {role.prestige} supports {supported}; the next rank comes at {prestigeFor(supported + 1)}.
        {total > 0
          ? ` Ship proficiency ${formatModifier(proficiencyBonus(character.level))}.`
          : " With no rank you add no proficiency bonus aboard a ship."}
      </p>
      {total > supported && role.prestige > 0 && <p className="ship-alert">More ranks than this prestige supports.</p>}

      {failed && <p className="ship-alert">Could not load the crew rules. Check the connection and reload.</p>}
      {!catalog && !failed && total > 0 && <p className="section-hint">Loading crew rules...</p>}

      <LimitedUses character={character} role={role} onChange={onChange} />

      {catalog &&
        DEPLOYMENTS.filter((d) => (role.ranks[d] ?? 0) > 0).map((d) => (
          <DeploymentCard key={d} name={d} role={role} catalog={catalog} set={set} />
        ))}

      {catalog && total > 0 && <Ventures character={character} role={role} catalog={catalog} set={set} />}
    </>
  );
}

type Setter = <K extends keyof CrewRole>(key: K, value: CrewRole[K]) => void;

function LimitedUses({ character, role, onChange }: { character: Character; role: CrewRole; onChange: (role: CrewRole) => void }) {
  const uses = limitedUses(character);
  if (!uses.length) return null;
  const spend = (name: string, by: number) =>
    onChange({ ...role, used: { ...role.used, [name]: Math.max(0, (role.used[name] ?? 0) + by) } });
  return (
    <>
      {uses.map((u) => (
        <div className="ship-row ship-power" key={u.name}>
          <span>
            {u.name} {u.left} / {u.max}
            <small> ({u.rest} rest)</small>
          </span>
          <button type="button" className="btn btn-primary btn-small" aria-label={`Use ${u.name}`} disabled={u.left <= 0} onClick={() => spend(u.name, 1)}>
            Use
          </button>
          <button type="button" className="btn btn-secondary btn-small" aria-label={`Undo ${u.name}`} disabled={u.left >= u.max} onClick={() => spend(u.name, -1)}>
            Undo
          </button>
        </div>
      ))}
      <p className="section-hint">The Short Rest and Long Rest buttons on the Character page refill these.</p>
    </>
  );
}

function DeploymentCard({ name, role, catalog, set }: { name: Deployment; role: CrewRole; catalog: CrewCatalog; set: Setter }) {
  const rank = role.ranks[name]!;
  const data = catalog.DEPLOYMENT_DATA.find((d) => d.name === name)!;
  const known = role.maneuvers[name] ?? [];
  const allowed = maneuversKnown(rank);
  const setKnown = (next: string[]) => set("maneuvers", { ...role.maneuvers, [name]: next });
  const noun = data.maneuverName.toLowerCase();

  return (
    <div className="ship-weapon">
      <strong>
        {name}, rank {rank}
      </strong>
      {name === "Mechanic" && <p>Tech die {techDie(rank)}</p>}

      <p className="section-hint">
        {data.maneuverName}: {known.length} of {allowed} known.
      </p>
      {known.length > allowed && <p className="ship-alert">More {noun} than this rank allows.</p>}
      {known.map((n) => {
        const m = data.maneuvers.find((x) => x.name === n);
        return (
          <details key={n} className="ship-feature">
            <summary>
              {n} {m?.location && <small>({m.location} die)</small>}
            </summary>
            <p>{m?.text}</p>
            <button type="button" className="btn btn-danger btn-small" onClick={() => setKnown(known.filter((x) => x !== n))}>
              Forget {n}
            </button>
          </details>
        );
      })}
      <select aria-label={`Learn one of the ${noun}`} value="" onChange={(e) => e.target.value && setKnown([...known, e.target.value])}>
        <option value="">Learn one of the {noun}...</option>
        {data.maneuvers
          .filter((m) => !known.includes(m.name))
          .map((m) => (
            <option key={m.name}>{m.name}</option>
          ))}
      </select>

      {name === "Gunner" && (
        <>
          <Picks title="Gunning styles" options={catalog.GUNNING_STYLES} picked={role.gunningStyles} onChange={(v) => set("gunningStyles", v)} />
          <Picks title="Gunning masteries" options={catalog.GUNNING_MASTERIES} picked={role.masteries} onChange={(v) => set("masteries", v)} />
        </>
      )}

      <details className="ship-feature">
        <summary>Rank features</summary>
        {data.features
          .filter((f) => f.rank <= rank)
          .map((f) => (
            <details key={f.name} className="ship-feature">
              <summary>
                {f.name} <small>(rank {f.rank})</small>
              </summary>
              <p>{f.text}</p>
            </details>
          ))}
      </details>
    </div>
  );
}

function Picks({
  title,
  options,
  picked,
  onChange,
}: {
  title: string;
  options: { name: string; text: string }[];
  picked: string[];
  onChange: (picked: string[]) => void;
}) {
  return (
    <details className="ship-feature">
      <summary>
        {title}
        {picked.length ? `: ${picked.join(", ")}` : ""}
      </summary>
      {options.map((o) => (
        <div key={o.name}>
          <label className="ship-check ship-row">
            <input
              type="checkbox"
              checked={picked.includes(o.name)}
              onChange={(e) => onChange(e.target.checked ? [...picked, o.name] : picked.filter((x) => x !== o.name))}
            />
            {o.name}
          </label>
          <p>{o.text}</p>
        </div>
      ))}
    </details>
  );
}

function Ventures({ character, role, catalog, set }: { character: Character; role: CrewRole; catalog: CrewCatalog; set: Setter }) {
  const allowed = totalRanks(role.ranks);
  return (
    <>
      <h3 className="ship-subheading">
        Ventures: {role.ventures.length} of {allowed}
      </h3>
      {role.ventures.length > allowed && <p className="ship-alert">More ventures than your ranks allow.</p>}
      {role.ventures.map((name) => {
        const v = catalog.VENTURES.find((x) => x.name === name);
        const unmet = v ? unmetVenture(v, character) : [];
        return (
          <details key={name} className="ship-feature">
            <summary>
              {name}
              {unmet.length > 0 && <small> (missing prerequisite)</small>}
            </summary>
            {v?.requires && <p>Requires: {v.requires}</p>}
            <p>{v?.text}</p>
            <button type="button" className="btn btn-danger btn-small" onClick={() => set("ventures", role.ventures.filter((x) => x !== name))}>
              Remove {name}
            </button>
          </details>
        );
      })}
      <select aria-label="Add a venture" value="" onChange={(e) => e.target.value && set("ventures", [...role.ventures, e.target.value])}>
        <option value="">Add a venture...</option>
        {catalog.VENTURES.filter((v) => !role.ventures.includes(v.name)).map((v) => (
          <option key={v.name} value={v.name}>
            {v.name}
            {unmetVenture(v, character).length ? " (missing prerequisite)" : ""}
          </option>
        ))}
      </select>
    </>
  );
}
