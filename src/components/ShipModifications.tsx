// Starship modifications (stage 3), shown on the Starship page: what is installed, and a picker.
import { useEffect, useState } from "react";
import { SHIP_ABILITIES, SHIP_ABILITY_LABELS, type ShipAbility, type ShipStats, type Starship } from "../starship";
import {
  SHIP_MOD_TYPES,
  STOCK_ALLOWANCE,
  abilitySystem,
  countMods,
  modCosts,
  modWorkforce,
  newMod,
  repeatLimit,
  stockLeft,
  unmetRequirements,
  type ModCost,
  type ShipMod,
  type ShipModData,
  type ShipModSource,
} from "../shipMods";

interface Props {
  ship: Starship;
  stats: ShipStats;
  onChange: (ship: Starship) => void;
}

const SHOWN = 30;
const SOURCE_LABELS: Record<ShipModSource, string> = {
  bought: "Bought",
  stock: "Stock (free)",
  granted: "Tier or role grant (free, no slot)",
};

// The catalog is large, so it is fetched only once the Starship page is opened.
function useCatalog() {
  const [catalog, setCatalog] = useState<ShipModData[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    import("../data/starshipMods").then(
      (m) => setCatalog(m.SHIP_MODIFICATIONS),
      () => setFailed(true)
    );
  }, []);
  return { catalog, failed };
}

export default function ShipModifications({ ship, stats, onChange }: Props) {
  const { catalog, failed } = useCatalog();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");

  const costs = modCosts(ship.mods, ship.size, ship.tier, stats.modSlots);
  const half = ship.selfInstall ? 0.5 : 1;
  const total = [...costs.values()].reduce((sum, c) => sum + c.cost, 0) * half;
  const names = catalog?.map((m) => m.name) ?? [];

  const patch = (id: string, change: Partial<ShipMod>) =>
    onChange({ ...ship, mods: ship.mods.map((m) => (m.id === id ? { ...m, ...change } : m)) });

  function install(data: ShipModData) {
    const source = ship.tier === 0 && data.grade === 0 && stockLeft(ship.mods, ship.size, data.type) ? "stock" : "bought";
    onChange({ ...ship, mods: [...ship.mods, newMod(data, source)] });
  }

  const query = search.trim().toLowerCase();
  const matches =
    catalog && (query || type)
      ? catalog.filter((m) => (!type || m.type === type) && m.name.toLowerCase().includes(query))
      : [];

  return (
    <>
      <p className="section-hint">
        {stats.modsUsed} of {stats.modSlots} slots and {stats.suitesUsed} of {stats.maxSuites} suites used. Stock at tier 0:{" "}
        {STOCK_ALLOWANCE[ship.size]}.
      </p>
      {stats.modsUsed > stats.modSlots && (
        <p className="ship-alert">
          Over slot capacity by {stats.modsUsed - stats.modSlots}: the extra ones cost 50% more and are harder to install.
        </p>
      )}
      {stats.suitesUsed > stats.maxSuites && <p className="ship-alert">More suites than this ship can hold.</p>}

      {ship.mods.map((mod) => (
        <ModCard
          key={mod.id}
          ship={ship}
          stats={stats}
          mod={mod}
          data={catalog?.find((d) => d.name === mod.name)}
          cost={costs.get(mod.id)!}
          half={half}
          names={names}
          patch={patch}
          remove={(id) => onChange({ ...ship, mods: ship.mods.filter((m) => m.id !== id) })}
        />
      ))}

      {ship.mods.length > 0 && (
        <p>
          <strong>Bought modifications: {total.toLocaleString()} cr</strong>
        </p>
      )}
      <label className="ship-check ship-row">
        <input type="checkbox" checked={!!ship.selfInstall} onChange={(e) => onChange({ ...ship, selfInstall: e.target.checked })} />
        The crew does the work (half cost)
      </label>
      <p className="section-hint">
        Times assume the minimum workforce of {modWorkforce(ship.size).toLocaleString()}. The install check is Intelligence
        (Mechanic's Kit). Removing a modification costs half its price and takes half the time.
      </p>

      <h3 className="ship-subheading">Add a modification</h3>
      <div className="field-grid">
        <div className="field">
          <label htmlFor="ship-mod-search">Search by name</label>
          <input id="ship-mod-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="ship-mod-type">Kind</label>
          <select id="ship-mod-type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All kinds</option>
            {SHIP_MOD_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>
      {failed && <p className="ship-alert">Could not load the modification list. Check the connection and reload.</p>}
      {!catalog && !failed && <p className="section-hint">Loading modifications...</p>}
      {catalog && !query && !type && <p className="section-hint">Type a name or choose a kind to see the list.</p>}
      {catalog && (query || type) && matches.length === 0 && <p className="section-hint">Nothing matches.</p>}
      {matches.slice(0, SHOWN).map((data) => {
        const installed = countMods(ship.mods, data.name);
        const full = installed >= repeatLimit(data.type);
        const tooSmall = data.type === "Suite" && ship.size === "Tiny";
        const unmet = unmetRequirements(data, ship, stats.scores, names);
        return (
          <details key={data.name} className="ship-feature">
            <summary>
              {data.name}{" "}
              <small>
                ({data.type}, grade {data.grade}
                {installed ? `, installed ${installed}` : ""}
                {unmet.length ? ", missing prerequisite" : ""})
              </small>
            </summary>
            {data.requires && <p>Requires: {data.requires}</p>}
            {unmet.length > 0 && <p className="ship-alert">Not met: {unmet.join(", ")}</p>}
            {tooSmall && <p className="ship-alert">Suites need a ship of size Small or larger.</p>}
            <p>{data.text}</p>
            <button type="button" className="btn btn-primary btn-small" disabled={full} onClick={() => install(data)}>
              {full ? "Already installed" : `Install ${data.name}`}
            </button>
          </details>
        );
      })}
      {matches.length > SHOWN && (
        <p className="section-hint">
          Showing {SHOWN} of {matches.length}. Type more of the name to narrow it.
        </p>
      )}
    </>
  );
}

function ModCard({
  ship,
  stats,
  mod,
  data,
  cost,
  half,
  names,
  patch,
  remove,
}: {
  ship: Starship;
  stats: ShipStats;
  mod: ShipMod;
  data: ShipModData | undefined;
  cost: ModCost;
  half: number;
  names: string[];
  patch: (id: string, change: Partial<ShipMod>) => void;
  remove: (id: string) => void;
}) {
  const system = abilitySystem(mod.name);
  const unmet = data ? unmetRequirements(data, ship, stats.scores, names) : [];
  return (
    <div className="ship-weapon">
      <div className="ship-row">
        <strong>{mod.name}</strong>
        <small>
          {mod.type}, grade {mod.grade}
        </small>
      </div>
      <div className="ship-row">
        <select aria-label={`${mod.name} source`} value={mod.source} onChange={(e) => patch(mod.id, { source: e.target.value as ShipModSource })}>
          {Object.entries(SOURCE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {system?.makeshift && (
          <label>
            Lowered by 1
            <select value={mod.penalty ?? ""} onChange={(e) => patch(mod.id, { penalty: (e.target.value || undefined) as ShipAbility | undefined })}>
              <option value="">GM chooses...</option>
              {SHIP_ABILITIES.filter((a) => a !== system.ability).map((a) => (
                <option key={a} value={a}>
                  {SHIP_ABILITY_LABELS[a]}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {mod.source === "bought" && (
        <p className="section-hint">
          {(cost.cost * half).toLocaleString()} cr · {cost.days} {cost.days === 1 ? "day" : "days"} · check DC {cost.dc}
          {cost.over > 0 ? " · over capacity" : ""}
        </p>
      )}
      {mod.source === "stock" && mod.grade > 0 && <p className="ship-alert">Stock modifications must be grade 0.</p>}
      {unmet.length > 0 && <p className="ship-alert">Not met: {unmet.join(", ")}</p>}
      {data && (
        <details className="ship-feature">
          <summary>Rules</summary>
          {data.requires && <p>Requires: {data.requires}</p>}
          <p>{data.text}</p>
        </details>
      )}
      <div className="ship-row">
        <button type="button" className="btn btn-danger btn-small" onClick={() => remove(mod.id)}>
          Remove
        </button>
      </div>
    </div>
  );
}
