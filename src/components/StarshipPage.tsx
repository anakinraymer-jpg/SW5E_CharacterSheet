// The Starship page of a character sheet: the ship this character keeps (character.starship).
import { useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import { SHIP_CONDITIONS, SHIP_SIZE_DATA } from "../data/starships";
import {
  SHIP_ABILITIES,
  SHIP_ABILITY_LABELS,
  SHIP_ARMORS,
  SHIP_SHIELDS,
  SHIP_SIZES,
  STANDARD_ARRAY,
  damageShip,
  newStarship,
  normalizeStarship,
  rechargeShip,
  refitShip,
  regenShields,
  repairShip,
  shipStats,
  signed,
  spendShipDie,
  type ShipArmor,
  type ShipShields,
  type ShipSize,
  type ShipStats,
  type Starship,
} from "../starship";
import { downloadJson, loadAllCharacters } from "../storage";
import { resolveCrew, type CrewRole } from "../crew";
import type { Character } from "../types";
import CrewRoleBlock from "./CrewRole";
import ShipStations from "./ShipStations";
import { shipSummary } from "../shipExport";
import NumberInput from "./NumberInput";
import { ShipEquipment, ShipWeapons } from "./ShipArmament";
import ShipModifications from "./ShipModifications";

interface Props {
  character: Character;
  onChange: (ship: Starship | undefined) => void;
  onCrewChange: (role: CrewRole) => void;
}

const FILE_TYPE = "sw5e-starship";

// A new size or role brings that role's stock armor and shields.
function withRole(ship: Starship, size: ShipSize, roleName?: string): Starship {
  const roles = SHIP_SIZE_DATA.find((s) => s.name === size)!.roles;
  const role = roles.find((r) => r.name === roleName) ?? roles[0];
  return {
    ...ship,
    size,
    role: role.name,
    armor: role.armor as ShipArmor,
    shields: role.shields as ShipShields,
    reactor: role.reactor,
    coupling: role.coupling,
    saveChoice: size === ship.size ? ship.saveChoice : [],
    currentHull: null,
    currentShields: null,
    fuel: size === ship.size ? ship.fuel : null,
  };
}

function readShipFile(file: File): Promise<Starship> {
  return file.text().then((text) => {
    const data = JSON.parse(text) as { type?: string; ship?: Partial<Starship> };
    if (data.type !== FILE_TYPE || !data.ship) throw new Error("not a starship file");
    return normalizeStarship(data.ship);
  });
}

export default function StarshipPage({ character, onChange, onCrewChange }: Props) {
  const starship = character.starship;
  const [error, setError] = useState("");
  // Saved characters, with the open one as it is right now.
  const characters = useMemo(() => [character, ...loadAllCharacters().filter((c) => c.id !== character.id)], [character]);

  function importShip(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    readShipFile(file)
      .then((ship) => {
        if (starship && !confirm("Replace this ship with the one in the file?")) return;
        setError("");
        onChange(ship);
      })
      .catch(() => setError("That file is not a starship export."));
  }

  const importButton = (
    <label className="btn btn-secondary">
      Import ship
      <input type="file" accept=".json,application/json" onChange={importShip} hidden />
    </label>
  );

  const myRole = (
    <Block title="My crew role">
      <CrewRoleBlock character={character} onChange={onCrewChange} />
    </Block>
  );

  if (!starship) {
    return (
      <div className="ship-page">
      <section className="sheet-section ship-section">
        <h2 className="ship-heading">Starship</h2>
        <p className="section-hint">
          No ship yet. A crew shares one ship, so only the person who keeps it (captain or GM) needs to add it here.
        </p>
        <div className="ship-actions">
          <button type="button" className="btn btn-primary" onClick={() => onChange(newStarship())}>
            Add a starship
          </button>
          {importButton}
        </div>
        {error && <p className="section-hint">{error}</p>}
      </section>
      {myRole}
      </div>
    );
  }

  const ship = normalizeStarship(starship);
  const stats = shipStats(ship, SHIP_SIZE_DATA);
  const crew = resolveCrew(ship.crew, characters);
  const set = <K extends keyof Starship>(key: K, value: Starship[K]) => onChange({ ...ship, [key]: value });

  return (
    <div className="ship-page">
      <Block title="Ship">
        <div className="field field-wide">
          <label htmlFor="ship-name">Ship name</label>
          <input id="ship-name" type="text" value={ship.name} onChange={(e) => set("name", e.target.value)} />
        </div>
        <div className="field-grid">
          <Select id="ship-size" label="Size" value={ship.size} options={SHIP_SIZES} onPick={(v) => onChange(withRole(ship, v as ShipSize))} />
          <Select
            id="ship-role"
            label="Role"
            value={stats.role.name}
            options={stats.data.roles.map((r) => r.name)}
            onPick={(v) => onChange(withRole(ship, ship.size, v))}
          />
          <div className="field">
            <label htmlFor="ship-tier">Tier</label>
            <NumberInput id="ship-tier" min={0} max={5} value={ship.tier} onValue={(n) => n >= 0 && n <= 5 && set("tier", n)} />
          </div>
          <Select id="ship-armor" label="Armor" value={ship.armor} options={SHIP_ARMORS} onPick={(v) => set("armor", v as ShipArmor)} />
          <Select id="ship-shields" label="Shields" value={ship.shields} options={SHIP_SHIELDS} onPick={(v) => onChange({ ...ship, shields: v as ShipShields, currentShields: null })} />
        </div>
      </Block>

      <Status ship={ship} stats={stats} onChange={onChange} />

      <Block title="Crew stations">
        <ShipStations ship={ship} stats={stats} crew={crew} characters={characters} onChange={onChange} />
      </Block>

      <Block title="Weapons">
        <ShipWeapons ship={ship} stats={stats} crew={crew} onChange={onChange} />
      </Block>

      <Block title="Power and hyperdrive">
        <ShipEquipment ship={ship} stats={stats} onChange={onChange} />
      </Block>

      <Block title="Modifications">
        <ShipModifications ship={ship} stats={stats} onChange={onChange} />
      </Block>

      <Block title="Abilities and saves">
        <p className="section-hint">
          Assign {STANDARD_ARRAY.join(", ")} (or your point buy). Size, role and modifications are added for you. Tier increases used:{" "}
          {stats.increasePointsUsed} of {stats.increasePoints}
          {stats.increasePointsUsed > stats.increasePoints ? " (too many)" : ""}.
        </p>
        <div className="ship-abilities">
          {SHIP_ABILITIES.map((a) => (
            <div key={a} className="ship-ability">
              <strong>
                {SHIP_ABILITY_LABELS[a]} {stats.scores[a]} ({signed(stats.mods[a])})
                {stats.saves.includes(a) ? " ●" : ""}
              </strong>
              <label>
                Base
                <NumberInput min={1} max={30} stepper={false} value={ship.baseScores[a]} onValue={(n) => set("baseScores", { ...ship.baseScores, [a]: n })} />
              </label>
              <label>
                Tiers
                <NumberInput min={0} max={10} stepper={false} value={ship.increases[a]} onValue={(n) => set("increases", { ...ship.increases, [a]: n })} />
              </label>
            </div>
          ))}
        </div>
        {stats.size.savePicks > 0 && (
          <div className="field-grid">
            {Array.from({ length: stats.size.savePicks }, (_, i) => (
              <Select
                key={i}
                id={`ship-save-${i}`}
                label={stats.size.savePicks > 1 ? `Save proficiency ${i + 1}` : "Save proficiency"}
                value={ship.saveChoice[i] ? SHIP_ABILITY_LABELS[ship.saveChoice[i]] : "Choose"}
                options={["Choose", ...stats.size.saveOptions.map((a) => SHIP_ABILITY_LABELS[a])]}
                onPick={(label) => {
                  const next = [...ship.saveChoice];
                  const picked = SHIP_ABILITIES.find((a) => SHIP_ABILITY_LABELS[a] === label);
                  if (picked) next[i] = picked;
                  else next.splice(i, 1);
                  set("saveChoice", next);
                }}
              />
            ))}
          </div>
        )}
        <p className="section-hint">● marks a proficient save. The crew member rolling adds their proficiency bonus.</p>
      </Block>

      <Block title="Specifications">
        <dl className="ship-specs">
          <Spec label="Hull and shield dice" value={`${stats.diceCount}d${stats.die}`} />
          <Spec label="Power die" value={stats.powerDie} />
          <Spec label="Modification slots" value={`${stats.modsUsed} of ${stats.modSlots}`} />
          <Spec label="Suites" value={`${stats.suitesUsed} of ${stats.maxSuites}`} />
          <Spec label="Minimum crew" value={stats.minimumCrew === null ? "Pilot only" : stats.minimumCrew === 0 ? "None (droid)" : stats.minimumCrew.toLocaleString()} />
          <Spec label="Cargo" value={stats.cargo} />
          {stats.reserveFuel > 0 && <Spec label="Reserve fuel (Fuel Storage)" value={`${stats.reserveFuel.toLocaleString()} units`} />}
          <Spec label="Fuel cost per unit" value={`${stats.size.fuelCost.toLocaleString()} cr`} />
        </dl>
        <div className="field-grid">
          <div className="field">
            <label htmlFor="ship-hull-rolled">Hull dice rolled after the first (0 = average)</label>
            <NumberInput id="ship-hull-rolled" min={0} stepper={false} value={ship.hullRolled ?? 0} onValue={(n) => set("hullRolled", n > 0 ? n : null)} />
          </div>
          <div className="field">
            <label htmlFor="ship-shield-rolled">Shield dice rolled after the first (0 = average)</label>
            <NumberInput id="ship-shield-rolled" min={0} stepper={false} value={ship.shieldRolled ?? 0} onValue={(n) => set("shieldRolled", n > 0 ? n : null)} />
          </div>
        </div>
      </Block>

      <Block title="Ship features">
        {stats.data.features
          .filter((f) => f.tier <= ship.tier)
          .map((f) => (
            <details key={`${f.tier}-${f.name}`} className="ship-feature">
              <summary>
                {f.name} <small>(tier {f.tier})</small>
              </summary>
              <p>{f.text}</p>
              {f.byRole?.[stats.role.name] && <p>{f.byRole[stats.role.name]}</p>}
            </details>
          ))}
        {ship.tier === 0 && <p className="section-hint">Features unlock from tier 1.</p>}
      </Block>

      {myRole}

      <Block title="Ship notes">
        <textarea rows={4} aria-label="Ship notes" value={ship.notes} onChange={(e) => set("notes", e.target.value)} />
        <div className="ship-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => downloadJson({ type: FILE_TYPE, ship: { ...ship, crew }, summary: shipSummary(ship, stats, crew) }, `${ship.name.trim().replace(/[^a-z0-9]+/gi, "_") || "starship"}.sw5e-ship.json`)}
          >
            Export ship
          </button>
          {importButton}
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => confirm("Remove this starship? This cannot be undone.") && onChange(undefined)}
          >
            Remove ship
          </button>
        </div>
        {error && <p className="section-hint">{error}</p>}
      </Block>
    </div>
  );
}

// Everything that changes during play.
function Status({ ship, stats, onChange }: { ship: Starship; stats: ShipStats; onChange: (ship: Starship) => void }) {
  const [amount, setAmount] = useState(0);
  const [critical, setCritical] = useState(false);
  const [roll, setRoll] = useState(0);
  const [message, setMessage] = useState("");

  const disabled = stats.hull === 0 && !ship.destroyed;
  const set = <K extends keyof Starship>(key: K, value: Starship[K]) => onChange({ ...ship, [key]: value });
  const rolled = () => (roll >= 1 && roll <= stats.die ? roll : 1 + Math.floor(Math.random() * stats.die));

  function spend(kind: "hull" | "shield") {
    const value = rolled();
    onChange(spendShipDie(ship, stats, kind, value));
    setRoll(0);
    setMessage(kind === "hull" ? `Rolled ${value}: hull +${Math.max(0, value + stats.mods.con)}.` : `Rolled ${value}: shields +${value}.`);
  }

  function destructionSave(result: "success" | "fail" | "one" | "twenty") {
    if (result === "success") set("saveSuccesses", Math.min(3, ship.saveSuccesses + 1));
    else if (result === "twenty") onChange(repairShip(ship, stats, 1));
    else set("systemDamage", Math.min(6, ship.systemDamage + (result === "one" ? 2 : 1)));
  }

  return (
    <Block title="At the table">
      <div className="ship-numbers">
        <Spec label="AC" value={String(stats.ac)} />
        <Spec label="Damage reduction" value={String(stats.damageReduction)} />
        <Spec label="Speed" value={`${stats.fly} ft`} />
        <Spec label="Turning" value={`${stats.turn} ft`} />
      </div>
      {stats.armorNote && <p className="section-hint">{stats.armorNote}.</p>}

      <Bar kind="hull" current={stats.hull} max={stats.hullMax} label="Hull Points" />
      {ship.shields === "None" ? (
        <p className="section-hint">No shields installed.</p>
      ) : (
        <Bar kind="shield" current={stats.shields} max={stats.shieldMax} label={`Shield Points (regen ${stats.shieldRegen})`} />
      )}
      {ship.destroyed && <p className="ship-alert">Destroyed</p>}

      <div className="ship-row">
        <label>
          Amount
          <NumberInput min={0} value={amount} onValue={setAmount} />
        </label>
        <button
          type="button"
          className="btn btn-danger"
          disabled={amount <= 0 || ship.destroyed}
          onClick={() => {
            const result = damageShip(ship, stats, amount, critical);
            onChange(result.ship);
            setMessage(result.message);
            setAmount(0);
          }}
        >
          Damage
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={amount <= 0}
          onClick={() => {
            onChange(repairShip(ship, stats, amount));
            setAmount(0);
          }}
        >
          Repair hull
        </button>
        <label className="ship-check">
          <input type="checkbox" checked={critical} onChange={(e) => setCritical(e.target.checked)} />
          Critical hit
        </label>
      </div>
      <p className="section-hint">
        Enter damage after damage reduction and resistances: shields halve acid, cold, fire and necrotic; hull halves ion,
        lightning and necrotic.
      </p>
      {message && <p className="section-hint" role="status">{message}</p>}

      {disabled && (
        <div className="ship-row">
          <span>
            Disabled. Destruction saves: {ship.saveSuccesses} / 3{ship.saveSuccesses >= 3 ? " (stable)" : ""}
          </span>
          {ship.saveSuccesses < 3 && (
            <>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => destructionSave("success")}>Success</button>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => destructionSave("fail")}>Failure</button>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => destructionSave("one")}>Rolled 1</button>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => destructionSave("twenty")}>Rolled 20</button>
            </>
          )}
        </div>
      )}

      <div className="ship-row">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={stats.shields <= 0 || stats.shields >= stats.shieldMax || stats.shieldDiceLeft <= 0}
          onClick={() => onChange(regenShields(ship, stats))}
        >
          Regen shields (+{stats.shieldRegen})
        </button>
      </div>

      <div className="ship-row">
        <label>
          d{stats.die} roll (0 = roll for me)
          <NumberInput min={0} max={stats.die} value={roll} onValue={setRoll} />
        </label>
        <button type="button" className="btn btn-secondary" disabled={stats.hullDiceLeft <= 0} onClick={() => spend("hull")}>
          Hull die ({stats.hullDiceLeft} left)
        </button>
        {ship.shields !== "None" && (
          <button type="button" className="btn btn-secondary" disabled={stats.shieldDiceLeft <= 0} onClick={() => spend("shield")}>
            Shield die ({stats.shieldDiceLeft} left)
          </button>
        )}
      </div>

      <div className="ship-row">
        <span>
          Fuel {stats.fuel.toLocaleString()} / {stats.fuelMax.toLocaleString()}
        </span>
        <button type="button" className="btn btn-secondary btn-small" disabled={stats.fuel <= 0} onClick={() => set("fuel", stats.fuel - 1)}>
          Use 1
        </button>
        <button type="button" className="btn btn-secondary btn-small" disabled={stats.fuel >= stats.fuelMax} onClick={() => set("fuel", stats.fuel + 1)}>
          Add 1
        </button>
        <button type="button" className="btn btn-secondary btn-small" disabled={stats.fuel >= stats.fuelMax} onClick={() => set("fuel", null)}>
          Fill
        </button>
      </div>

      <div className="field">
        <label htmlFor="ship-system">System damage</label>
        <select id="ship-system" value={ship.systemDamage} onChange={(e) => set("systemDamage", Number(e.target.value))}>
          {[
            "None",
            "1: disadvantage on ability checks",
            "2: also slowed 1",
            "3: also disadvantage on attacks and saves",
            "4: also hull, shields and regen halved",
            "5: also permanently used",
            "6: primary systems fail",
          ].map((text, level) => (
            <option key={level} value={level}>
              {text}
            </option>
          ))}
        </select>
      </div>

      <div className="chip-row">
        {SHIP_CONDITIONS.filter((c) => c.name !== "System Damage" && c.name !== "Slowed").map((c) => {
          const on = ship.conditions.includes(c.name);
          return (
            <button
              key={c.name}
              type="button"
              aria-pressed={on}
              className={`btn btn-small ${on ? "btn-primary" : "btn-secondary"}`}
              onClick={() => set("conditions", on ? ship.conditions.filter((n) => n !== c.name) : [...ship.conditions, c.name])}
            >
              {c.name}
            </button>
          );
        })}
      </div>
      <div className="field">
        <label htmlFor="ship-slowed">Slowed level</label>
        <NumberInput id="ship-slowed" min={0} max={4} value={ship.slowedLevel} onValue={(n) => n >= 0 && n <= 4 && set("slowedLevel", n)} />
      </div>
      {SHIP_CONDITIONS.filter((c) => ship.conditions.includes(c.name) || (c.name === "Slowed" && ship.slowedLevel > 0)).map((c) => (
        <details key={c.name} className="ship-feature">
          <summary>{c.name} rules</summary>
          <p>{c.text}</p>
        </details>
      ))}

      <div className="ship-actions">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={ship.destroyed || stats.hull === 0}
          onClick={() => {
            onChange(rechargeShip(ship, stats));
            setMessage("Recharged (1 hour): shields full and half the shield dice back. You can now spend hull dice.");
          }}
        >
          Recharge
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            if (!confirm(`Refit in port? ${stats.size.refitTime}, ${stats.refitCost.toLocaleString()} cr.`)) return;
            onChange(refitShip(ship));
            setMessage("Refit complete: hull, shields and dice restored; system damage down 1.");
          }}
        >
          Refit ({stats.size.refitTime}, {stats.refitCost.toLocaleString()} cr)
        </button>
      </div>
    </Block>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="sheet-section ship-section">
      <h2 className="ship-heading">{title}</h2>
      {children}
    </section>
  );
}

function Select({
  id,
  label,
  value,
  options,
  onPick,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly string[];
  onPick: (value: string) => void;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onPick(e.target.value)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="ship-spec">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Bar({ kind, current, max, label }: { kind: "hull" | "shield"; current: number; max: number; label: string }) {
  return (
    <div className={`health-bar-track ${kind}-bar-track`}>
      <div className="point-bar-fill" style={{ width: `${max > 0 ? (current / max) * 100 : 0}%` }} />
      <div className="health-bar-label">
        {current} / {max} {label}
      </div>
    </div>
  );
}
