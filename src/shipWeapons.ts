// Ship weapons: attack, save DC, damage, ammunition and heat. Catalog in data/starshipWeapons.ts.
import { HUGE_SHIP_WEAPONS, SHIP_AMMUNITION, SMALL_SHIP_WEAPONS } from "./data/starshipWeapons";
import type { ShipStats, ShipWeapon, Starship } from "./starship";

export interface ShipWeaponData {
  name: string;
  category: string; // Primary, Secondary, Tertiary or Quaternary
  cost: number;
  damage: string; // "2d6 energy"; empty for launchers
  properties: string;
  overheat: number;
  burst: number;
  rapid: number;
  reload: number;
}

export interface ShipAmmoData {
  name: string;
  launcher: string;
  cost: number;
  damage: string; // "3d6 (6d6) kinetic": the bracketed dice are for Huge and Gargantuan
  properties: string;
  text: string;
}

const isHuge = (ship: Starship) => ship.size === "Huge" || ship.size === "Gargantuan";

export const weaponCatalog = (ship: Starship): ShipWeaponData[] => (isHuge(ship) ? HUGE_SHIP_WEAPONS : SMALL_SHIP_WEAPONS);

// The assault launchers and bomb layer of big ships take the same ammunition as the small ones.
export function ammoFor(weapon: ShipWeaponData): ShipAmmoData[] {
  const launcher = weapon.name === "Bomb layer" ? "Bomb deployer" : weapon.name.replace(/^Assault (\w)/, (_, c: string) => c.toUpperCase());
  return SHIP_AMMUNITION.filter((a) => a.launcher === launcher);
}

export function addWeapon(ship: Starship, stats: ShipStats, name: string): Starship {
  const data = weaponCatalog(ship).find((w) => w.name === name);
  if (!data) return ship;
  const weapon: ShipWeapon = {
    id: Math.random().toString(36).slice(2, 10),
    name,
    mount: "Fixed",
    ammoType: ammoFor(data)[0]?.name ?? "",
    ammo: ammoCapacity(stats, data),
    shots: 0,
  };
  return { ...ship, weapons: [...ship.weapons, weapon] };
}

export function ammoCapacity(stats: ShipStats, weapon: ShipWeaponData): number {
  return weapon.reload ? Math.floor(weapon.reload * stats.size.reload) : 0;
}

// What one crew member needs to fire this weapon.
export function weaponNumbers(
  stats: ShipStats,
  weapon: ShipWeaponData,
  ammoType: string,
  gunner: { proficiency: number; gunningStyles: string[]; ship: Starship }
) {
  const { ship } = gunner;
  // Gunning styles: Cannoneer (primary) adds to damage and DC, Heavy Gunner (secondary) to attack and DC.
  const cannoneer = weapon.category === "Primary" && gunner.gunningStyles.includes("Cannoneer") ? 2 : 0;
  const heavy = weapon.category === "Secondary" && gunner.gunningStyles.includes("Heavy Gunner") ? 2 : 0;
  const usesSave = weapon.category === "Tertiary" || weapon.category === "Quaternary";
  const saturate = /saturate/i.test(weapon.properties);
  const aim = saturate ? Math.max(stats.mods.str, stats.mods.wis) : stats.mods.wis;
  const toHit = gunner.proficiency + aim + stats.attackBonus + heavy;

  const ammo = usesSave ? SHIP_AMMUNITION.find((a) => a.name === ammoType) : undefined;
  let dice = weapon.damage;
  if (ammo?.damage) {
    const [, small, big, type] = ammo.damage.match(/^(\S+) \((\S+)\) (.+)$/) ?? [];
    dice = small ? `${isHuge(ship) ? big : small} ${type}` : ammo.damage;
  }

  let flat = stats.damageBonus + cannoneer;
  if (!usesSave) {
    flat += stats.mods.str;
    if (/\bheavy\b/i.test(weapon.properties)) flat += Math.max(1, Math.ceil(stats.mods.str / 2));
  }
  const damage = dice ? dice.replace(/^(\S+)/, (roll) => (flat ? `${roll} ${flat > 0 ? "+" : "-"} ${Math.abs(flat)}` : roll)) : "";

  const needs = Number(weapon.properties.match(/(?:constitution|con\.) (\d+)/i)?.[1] ?? 0);
  return {
    usesSave,
    toHit,
    dc: 8 + toHit + cannoneer,
    aim,
    damage,
    range: (ammo?.properties || weapon.properties).match(/range (\d+\/\d+)/i)?.[1] ?? "",
    ammoText: ammo ? [ammo.properties, ammo.text].filter(Boolean).join(" ") : "",
    weakFrame: needs > stats.scores.con ? needs : 0,
  };
}
