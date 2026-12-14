// Starship equipment, power dice and weapons (stage 2), shown on the Starship page.
import { useState } from "react";
import {
  COUPLINGS,
  HYPERDRIVE_CLASSES,
  POWER_SYSTEMS,
  REACTORS,
  powerCapacity,
  signed,
  type PowerStore,
  type ShipStats,
  type ShipWeapon,
  type Starship,
} from "../starship";
import { addWeapon, ammoCapacity, ammoFor, weaponCatalog, weaponNumbers, type ShipWeaponData } from "../shipWeapons";
import { countMods } from "../shipMods";
import NumberInput from "./NumberInput";

interface Props {
  ship: Starship;
  stats: ShipStats;
  onChange: (ship: Starship) => void;
}

const STORE_LABELS: Record<PowerStore, string> = {
  central: "Central",
  communications: "Communications",
  engines: "Engines",
  shields: "Shields",
  sensors: "Sensors",
  weapons: "Weapons",
};

export function ShipEquipment({ ship, stats, onChange }: Props) {
  const [recovered, setRecovered] = useState<number | null>(null);
  const stores = (["central", ...POWER_SYSTEMS] as PowerStore[]).filter((s) => powerCapacity(stats, s) > 0);
  const held = (s: PowerStore) => Math.min(ship.powerDice[s] ?? 0, powerCapacity(stats, s));
  const setDice = (s: PowerStore, n: number) => onChange({ ...ship, powerDice: { ...ship.powerDice, [s]: n } });

  function recover() {
    const d2 = () => 1 + Math.floor(Math.random() * 2);
    const rule = stats.reactor.recovery;
    setRecovered(rule === "1" ? 1 : rule === "1d2" ? d2() : d2() - 1);
  }

  return (
    <>
      <div className="field-grid">
        <div className="field">
          <label htmlFor="ship-reactor">Reactor</label>
          <select id="ship-reactor" value={stats.reactorName} onChange={(e) => onChange({ ...ship, reactor: e.target.value })}>
            {Object.keys(REACTORS).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ship-coupling">Power coupling</label>
          <select id="ship-coupling" value={stats.couplingName} onChange={(e) => onChange({ ...ship, coupling: e.target.value })}>
            {Object.keys(COUPLINGS).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ship-hyperdrive">Hyperdrive</label>
          <select id="ship-hyperdrive" value={ship.hyperdrive} onChange={(e) => onChange({ ...ship, hyperdrive: e.target.value })}>
            <option value="">None</option>
            {HYPERDRIVE_CLASSES.map((c) => (
              <option key={c} value={c}>
                Class {c}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="section-hint">
        Fuel use x{stats.reactor.fuelUse}. {ship.hyperdrive && `Hyperspace travel takes the base time x${ship.hyperdrive}.`}
      </p>
      {ship.hyperdrive && !ship.mods.some((m) => m.name === "Hyperdrive Slot") && (
        <p className="ship-alert">No Hyperdrive Slot modification installed.</p>
      )}

      <h3 className="ship-subheading">
        Power dice ({stats.powerDie === "1" ? "each worth 1" : stats.powerDie})
      </h3>
      {stores.map((s) => (
        <div key={s} className="ship-row ship-power">
          <span>
            {STORE_LABELS[s]} {held(s)} / {powerCapacity(stats, s)}
          </span>
          <button type="button" className="btn btn-secondary btn-small" aria-label={`Use a ${STORE_LABELS[s]} power die`} disabled={held(s) <= 0} onClick={() => setDice(s, held(s) - 1)}>
            −1
          </button>
          <button type="button" className="btn btn-secondary btn-small" aria-label={`Add a ${STORE_LABELS[s]} power die`} disabled={held(s) >= powerCapacity(stats, s)} onClick={() => setDice(s, held(s) + 1)}>
            +1
          </button>
        </div>
      ))}
      <div className="ship-row">
        <button type="button" className="btn btn-secondary" onClick={recover}>
          Start of ship turn ({stats.reactor.recovery})
        </button>
        {recovered !== null && (
          <span role="status">
            Recover {recovered} {recovered === 1 ? "die" : "dice"}: add with +1 where the crew wants them.
          </span>
        )}
      </div>
    </>
  );
}

export function ShipWeapons({ ship, stats, onChange }: Props) {
  const catalog = weaponCatalog(ship);
  const categories = [...new Set(catalog.map((w) => w.category))];
  const hardpoints = countMods(ship.mods, "Hardpoint");
  const turretMounts = countMods(ship.mods, "Turret Mounting");
  const turrets = ship.weapons.filter((w) => w.mount === "Turret").length;
  const patch = (id: string, change: Partial<ShipWeapon>) =>
    onChange({ ...ship, weapons: ship.weapons.map((w) => (w.id === id ? { ...w, ...change } : w)) });
  const remove = (id: string) => onChange({ ...ship, weapons: ship.weapons.filter((w) => w.id !== id) });

  return (
    <>
      <div className="field">
        <label htmlFor="ship-gunner">Gunner's proficiency bonus (0 without a deployment rank)</label>
        <NumberInput id="ship-gunner" min={0} max={6} value={ship.gunnerProficiency} onValue={(n) => n >= 0 && n <= 6 && onChange({ ...ship, gunnerProficiency: n })} />
      </div>
      <p className="section-hint">
        Up to {stats.fireActions} Fire {stats.fireActions === 1 ? "action" : "actions"} per round, normally one per weapon.
        Each weapon needs a hardpoint (a modification that takes 1 slot). A turret mounting takes another. Installed:{" "}
        {hardpoints} {hardpoints === 1 ? "Hardpoint" : "Hardpoints"}, {turretMounts} turret {turretMounts === 1 ? "mounting" : "mountings"}.
      </p>
      {ship.weapons.length > hardpoints && <p className="ship-alert">More weapons than Hardpoints. Add one under Modifications.</p>}
      {turrets > turretMounts && <p className="ship-alert">More turrets than Turret Mounting modifications.</p>}

      {ship.weapons.map((w) => {
        const data = catalog.find((d) => d.name === w.name);
        if (!data) {
          return (
            <div key={w.id} className="ship-weapon">
              <strong>{w.name}</strong>
              <p className="section-hint">Not made for a ship of this size.</p>
              <button type="button" className="btn btn-danger btn-small" onClick={() => remove(w.id)}>
                Remove
              </button>
            </div>
          );
        }
        return <WeaponCard key={w.id} ship={ship} stats={stats} weapon={w} data={data} patch={patch} remove={remove} />;
      })}

      <div className="field">
        <label htmlFor="ship-add-weapon">Add a weapon</label>
        <select id="ship-add-weapon" value="" onChange={(e) => e.target.value && onChange(addWeapon(ship, stats, e.target.value))}>
          <option value="">Choose...</option>
          {categories.map((category) => (
            <optgroup key={category} label={category}>
              {catalog
                .filter((w) => w.category === category)
                .map((w) => (
                  <option key={w.name} value={w.name}>
                    {w.name} ({w.cost.toLocaleString()} cr)
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>
    </>
  );
}

function WeaponCard({
  ship,
  stats,
  weapon,
  data,
  patch,
  remove,
}: {
  ship: Starship;
  stats: ShipStats;
  weapon: ShipWeapon;
  data: ShipWeaponData;
  patch: (id: string, change: Partial<ShipWeapon>) => void;
  remove: (id: string) => void;
}) {
  const n = weaponNumbers(ship, stats, data, weapon.ammoType);
  const capacity = ammoCapacity(stats, data);
  const hot = data.overheat > 0 && weapon.shots >= data.overheat;
  const empty = capacity > 0 && weapon.ammo <= 0;
  const id = weapon.id;

  // Burst and rapid spend several shots' worth of heat (or ammunition) at once.
  function fire(shots: number) {
    if (capacity > 0) patch(id, { ammo: Math.max(0, weapon.ammo - shots) });
    else patch(id, { shots: weapon.shots + shots });
  }

  return (
    <div className="ship-weapon">
      <div className="ship-row">
        <strong>{data.name}</strong>
        <select aria-label={`${data.name} mount`} value={weapon.mount} onChange={(e) => patch(id, { mount: e.target.value as ShipWeapon["mount"] })}>
          <option value="Fixed">Fixed (limited arc)</option>
          <option value="Turret">Turret (all round)</option>
        </select>
      </div>
      <p>
        <strong>{n.usesSave ? `DC ${n.dc} Dex save` : `${signed(n.toHit)} to hit`}</strong>
        {n.damage && ` · ${n.damage}`}
        {n.range && ` · ${n.range} ft`}
      </p>
      <p className="section-hint">
        {data.properties}
        {(data.burst > 0 || data.rapid > 0) && ` · burst or rapid save DC ${n.dc}`}
      </p>
      {n.weakFrame > 0 && (
        <p className="ship-alert">Needs Constitution {n.weakFrame}: attacks have disadvantage.</p>
      )}

      {capacity > 0 && (
        <>
          <div className="field">
            <label htmlFor={`ammo-${id}`}>Ammunition</label>
            <select id={`ammo-${id}`} value={weapon.ammoType} onChange={(e) => patch(id, { ammoType: e.target.value, ammo: capacity })}>
              {ammoFor(data).map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          {n.ammoText && <p className="section-hint">{n.ammoText}</p>}
        </>
      )}

      <div className="ship-row">
        {capacity > 0 ? (
          <span>
            Loaded {Math.min(weapon.ammo, capacity)} / {capacity}
          </span>
        ) : (
          data.overheat > 0 && (
            <span>
              Heat {weapon.shots} / {data.overheat}
              {hot ? " (cool it)" : ""}
            </span>
          )
        )}
        <button type="button" className="btn btn-primary btn-small" disabled={hot || empty} onClick={() => fire(1)}>
          Fire
        </button>
        {[
          ["Burst", data.burst],
          ["Rapid", data.rapid],
        ].map(([label, cost]) =>
          Number(cost) > 0 ? (
            <button
              key={label}
              type="button"
              className="btn btn-secondary btn-small"
              disabled={capacity > 0 ? weapon.ammo < Number(cost) : data.overheat > 0 && weapon.shots + Number(cost) > data.overheat}
              onClick={() => fire(Number(cost))}
            >
              {label} ({cost})
            </button>
          ) : null
        )}
        {capacity > 0 ? (
          <button type="button" className="btn btn-secondary btn-small" disabled={weapon.ammo >= capacity} onClick={() => patch(id, { ammo: capacity })}>
            Reload
          </button>
        ) : (
          <button type="button" className="btn btn-secondary btn-small" disabled={weapon.shots <= 0} onClick={() => patch(id, { shots: 0 })}>
            Cool
          </button>
        )}
        <button type="button" className="btn btn-danger btn-small" onClick={() => remove(id)}>
          Remove
        </button>
      </div>
    </div>
  );
}
