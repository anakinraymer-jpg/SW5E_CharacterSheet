// The ship's worked-out numbers, added to a starship export so other tools (the galaxy map, a battle
// map) don't have to repeat the rules. Read by SW_Galaxy_Map's state/shipImport.ts.
import type { ShipCrew } from "./crew";
import { countMods } from "./shipMods";
import type { ShipStats, Starship } from "./starship";
import { weaponCatalog, weaponNumbers } from "./shipWeapons";

export function shipSummary(ship: Starship, stats: ShipStats, crew: ShipCrew[]) {
  const catalog = weaponCatalog(ship);
  return {
    name: ship.name.trim() || `${ship.size} ${stats.role.name}`,
    size: ship.size,
    role: stats.role.name,
    tier: ship.tier,
    hyperdrive: ship.hyperdrive ? Number(ship.hyperdrive) : null,
    backupHyperdrive: countMods(ship.mods, "Hyperdrive, Backup") ? 15 : null,
    fuel: stats.fuel,
    fuelMax: stats.fuelMax,
    fuelUse: stats.reactor.fuelUse,
    speed: stats.fly,
    turning: stats.turn,
    ac: stats.ac,
    damageReduction: stats.damageReduction,
    hull: stats.hull,
    hullMax: stats.hullMax,
    shields: stats.shields,
    shieldMax: stats.shieldMax,
    weapons: ship.weapons.flatMap((w) => {
      const data = catalog.find((d) => d.name === w.name);
      if (!data) return [];
      const gunner = crew.find((m) => m.id === w.gunnerId);
      const n = weaponNumbers(stats, data, w.ammoType, {
        ship,
        proficiency: gunner ? gunner.proficiency : ship.gunnerProficiency,
        gunningStyles: gunner?.gunningStyles ?? [],
      });
      return [{ name: w.name, mount: w.mount, toHit: n.usesSave ? null : n.toHit, saveDc: n.usesSave ? n.dc : null, damage: n.damage, range: n.range }];
    }),
  };
}
