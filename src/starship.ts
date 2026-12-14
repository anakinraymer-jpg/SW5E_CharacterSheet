// Starship rules (stage 1): derived numbers, damage, dice and rests. No React here.
import type { ShipCrew } from "./crew";
import { modEffects, type ShipMod } from "./shipMods";

// Role stats and feature text come from data/starships.ts; the size tables below are from the
// Starships of the Galaxy chapters (see docs/STARSHIP_RULES_NOTES.md).

export type ShipSize = "Tiny" | "Small" | "Medium" | "Large" | "Huge" | "Gargantuan";
export type ShipAbility = "str" | "dex" | "con" | "int" | "wis" | "cha";
export type ShipArmor = "Lightweight" | "Deflection" | "Reinforced";
export type ShipShields = "None" | "Directional" | "Fortress" | "Quick-Charge";

export interface ShipRoleData {
  name: string;
  bonus: Partial<Record<ShipAbility, number>>;
  armor: string;
  shields: string;
  reactor: string;
  coupling: string;
  fly: number;
  turn: number;
}

export interface ShipFeatureData {
  tier: number;
  name: string;
  text: string;
  byRole?: Record<string, string>;
}

export interface ShipSizeData {
  name: string;
  roles: ShipRoleData[];
  features: ShipFeatureData[];
}

export interface ShipConditionData {
  name: string;
  text: string;
}

export interface Starship {
  name: string;
  size: ShipSize;
  role: string;
  tier: number;
  baseScores: Record<ShipAbility, number>; // the assigned array, before size, role and tiers
  increases: Record<ShipAbility, number>; // tier ability score increases
  saveChoice: ShipAbility[]; // the saves the size lets the builder pick
  armor: ShipArmor;
  shields: ShipShields;
  hullRolled: number | null; // total of the rolls for dice after the first; null = average
  shieldRolled: number | null;
  currentHull: number | null; // null = full
  currentShields: number | null;
  hullDiceSpent: number;
  shieldDiceSpent: number;
  systemDamage: number; // 0-6
  saveSuccesses: number; // destruction saves while at 0 hull
  destroyed: boolean;
  conditions: string[];
  slowedLevel: number;
  fuel: number | null; // null = full
  notes: string;
  // Stage 2. Missing on ships saved earlier: reactor and coupling then come from the role.
  reactor?: string;
  coupling?: string;
  hyperdrive: string; // class, "" = none
  weapons: ShipWeapon[];
  powerDice: Partial<Record<PowerStore, number>>; // dice held in each capacitor
  gunnerProficiency: number; // 0 without a deployment rank
  // Stage 3
  mods: ShipMod[];
  selfInstall?: boolean; // the crew does the work, at half cost
  // Stage 4
  crew: ShipCrew[];
}

export interface ShipWeapon {
  id: string;
  name: string;
  mount: "Fixed" | "Turret";
  ammoType: string;
  ammo: number;
  shots: number; // since last cooled
  gunnerId?: string; // crew member firing it; absent = the typed gunner bonus
}

export type PowerStore = "central" | "communications" | "engines" | "shields" | "sensors" | "weapons";

export const REACTORS: Record<string, { recovery: string; fuelUse: number }> = {
  "Fuel Cell": { recovery: "1", fuelUse: 1 },
  Ionization: { recovery: "1d2-1", fuelUse: 0.5 },
  "Power Core": { recovery: "1d2", fuelUse: 1.5 },
};
export const COUPLINGS: Record<string, { central: number; system: number }> = {
  Direct: { central: 4, system: 0 },
  Distributed: { central: 0, system: 2 },
  "Hub & Spoke": { central: 2, system: 1 },
};
export const POWER_SYSTEMS: PowerStore[] = ["communications", "engines", "shields", "sensors", "weapons"];
export const HYPERDRIVE_CLASSES = ["0.5", "0.75", "1.0", "1.5", "2", "3", "4", "5", "8", "12", "15"];

// Role Specialization (tier 2) and Role Mastery (tier 4) bonuses that change a number on the sheet.
interface RoleBonus {
  attack?: number; // attack rolls and save DCs of ship weapons
  damage?: number;
  fly?: number;
  turn?: number;
  regenTimes?: number;
  hullPerDie?: number;
  fuelTimes?: number;
}
const ROLE_BONUSES: Record<string, { tier: number; bonus: RoleBonus }[]> = {
  "Small/Attack Fighter": [{ tier: 2, bonus: { attack: 1 } }, { tier: 4, bonus: { regenTimes: 2 } }],
  "Small/Bomber": [{ tier: 2, bonus: { damage: 1 } }],
  "Small/Superiority Fighter": [{ tier: 2, bonus: { fly: 50 } }, { tier: 4, bonus: { turn: -50 } }],
  "Medium/Courier": [{ tier: 2, bonus: { fly: 50 } }],
  "Medium/Gunship": [{ tier: 2, bonus: { damage: 1 } }],
  "Large/Corvette": [{ tier: 2, bonus: { damage: 1 } }, { tier: 4, bonus: { fly: 50 } }],
  "Huge/Battleship": [{ tier: 2, bonus: { damage: 1 } }],
  "Huge/Colonizer": [{ tier: 4, bonus: { fuelTimes: 2 } }],
  "Huge/Juggernaut": [{ tier: 2, bonus: { hullPerDie: 2 } }],
  "Gargantuan/Blockade Ship": [{ tier: 4, bonus: { regenTimes: 2 } }],
  "Gargantuan/Mobile Metropolis": [{ tier: 4, bonus: { fuelTimes: 2 } }],
  "Gargantuan/Warship": [{ tier: 2, bonus: { damage: 1 } }],
};

export const SHIP_ABILITIES: ShipAbility[] = ["str", "dex", "con", "int", "wis", "cha"];
export const SHIP_ABILITY_LABELS: Record<ShipAbility, string> = {
  str: "STR",
  dex: "DEX",
  con: "CON",
  int: "INT",
  wis: "WIS",
  cha: "CHA",
};
export const SHIP_SIZES: ShipSize[] = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];
export const SHIP_ARMORS: ShipArmor[] = ["Lightweight", "Deflection", "Reinforced"];
export const SHIP_SHIELDS: ShipShields[] = ["None", "Directional", "Fortress", "Quick-Charge"];
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

interface SizeStats {
  adjust: Partial<Record<ShipAbility, number>>;
  die: number;
  dice: number; // at tier 0
  perTier: number;
  average: number; // fixed value per die after the first
  modSlots: number;
  maxSuites: (con: number) => number;
  fixedSaves: ShipAbility[];
  saveOptions: ShipAbility[];
  savePicks: number;
  capAbility: ShipAbility | null; // may pass 20 through tier increases
  cap: number;
  fuel: number;
  fuelCost: number;
  hardpoint: number; // Fire actions per round = max(1, Str mod) x this
  reload: number; // ammunition capacity, as a multiple of the listed reload
  cargo: string;
  costMultiplier: number; // refit cost per missing hull die is 100 cr x this
  refitTime: string;
  crew: number[] | null; // minimum crew by Int modifier, -2 to +7
}

export const SIZE_STATS: Record<ShipSize, SizeStats> = {
  Tiny: {
    adjust: { dex: 4, con: -4 }, die: 4, dice: 1, perTier: 1, average: 3, modSlots: 10,
    maxSuites: () => 0, fixedSaves: ["dex", "int"], saveOptions: [], savePicks: 0,
    capAbility: "dex", cap: 24, fuel: 5, fuelCost: 25, cargo: "None", costMultiplier: 0.5,
    refitTime: "4 hours", hardpoint: 1, reload: 0.5, crew: null,
  },
  Small: {
    adjust: { dex: 2, con: -2 }, die: 6, dice: 3, perTier: 1, average: 4, modSlots: 20,
    maxSuites: (con) => -1 + con, fixedSaves: ["str", "dex"], saveOptions: [], savePicks: 0,
    capAbility: "dex", cap: 22, fuel: 10, fuelCost: 50, cargo: "2 tons", costMultiplier: 1,
    refitTime: "8 hours", hardpoint: 1, reload: 1, crew: null,
  },
  Medium: {
    adjust: {}, die: 8, dice: 5, perTier: 1, average: 5, modSlots: 30,
    maxSuites: (con) => 3 + con, fixedSaves: [], saveOptions: SHIP_ABILITIES, savePicks: 2,
    capAbility: null, cap: 20, fuel: 30, fuelCost: 100, cargo: "25 tons", costMultiplier: 2,
    refitTime: "1 day", hardpoint: 1.5, reload: 2, crew: [6, 5, 4, 3, 2, 1, 1, 1, 1],
  },
  Large: {
    adjust: { dex: -2, con: 2 }, die: 10, dice: 7, perTier: 1, average: 6, modSlots: 50,
    maxSuites: (con) => 3 + 2 * con, fixedSaves: ["wis"], saveOptions: ["str", "con"], savePicks: 1,
    capAbility: "con", cap: 22, fuel: 300, fuelCost: 1000, cargo: "500 tons", costMultiplier: 10,
    refitTime: "3 days", hardpoint: 2.5, reload: 4, crew: [800, 600, 400, 200, 120, 64, 32, 16, 8],
  },
  Huge: {
    adjust: { dex: -4, con: 4 }, die: 12, dice: 9, perTier: 2, average: 7, modSlots: 60,
    maxSuites: (con) => 6 + 3 * con, fixedSaves: ["wis"], saveOptions: ["str", "con"], savePicks: 1,
    capAbility: "con", cap: 24, fuel: 600, fuelCost: 10000, cargo: "10,000 tons", costMultiplier: 100,
    refitTime: "1 week", hardpoint: 2, reload: 1, crew: [10000, 8000, 7000, 6000, 5000, 4000, 3000, 2000, 1000],
  },
  Gargantuan: {
    adjust: { dex: -6, con: 6 }, die: 20, dice: 11, perTier: 2, average: 11, modSlots: 70,
    maxSuites: (con) => 10 + 4 * con, fixedSaves: ["wis"], saveOptions: ["str", "con"], savePicks: 1,
    capAbility: "con", cap: 26, fuel: 1800, fuelCost: 100000, cargo: "200,000 tons", costMultiplier: 1000,
    refitTime: "1 month", hardpoint: 3, reload: 2, crew: [120000, 100000, 80000, 70000, 60000, 50000, 40000, 30000, 20000, 10000],
  },
};

const TIER_AC = [0, 0, 1, 2, 3, 4];
const POWER_DIE = ["1", "d4", "d6", "d8", "d10", "d12"];
const ARMOR_STATS: Record<ShipArmor, { maxDex: number; reduction: number; note: string }> = {
  Lightweight: { maxDex: Infinity, reduction: 0, note: "" },
  Deflection: { maxDex: 2, reduction: 3, note: "" },
  Reinforced: { maxDex: 0, reduction: 6, note: "Disadvantage on stealth" },
};
const SHIELD_STATS: Record<Exclude<ShipShields, "None">, { capacity: [number, number]; regen: [number, number] }> = {
  Directional: { capacity: [1, 1], regen: [1, 1] },
  Fortress: { capacity: [3, 2], regen: [2, 3] },
  "Quick-Charge": { capacity: [2, 3], regen: [3, 2] },
};

const times = (n: number, [num, den]: [number, number]) => Math.floor((n * num) / den);
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
export const shipMod = (score: number) => Math.floor((score - 10) / 2);
export const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function newStarship(): Starship {
  return {
    name: "",
    size: "Small",
    role: "Attack Fighter",
    tier: 0,
    baseScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    increases: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    saveChoice: [],
    armor: "Reinforced",
    shields: "None",
    hullRolled: null,
    shieldRolled: null,
    currentHull: null,
    currentShields: null,
    hullDiceSpent: 0,
    shieldDiceSpent: 0,
    systemDamage: 0,
    saveSuccesses: 0,
    destroyed: false,
    conditions: [],
    slowedLevel: 0,
    fuel: null,
    notes: "",
    hyperdrive: "",
    weapons: [],
    powerDice: {},
    gunnerProficiency: 0,
    mods: [],
    crew: [],
  };
}

// Fills in anything missing or unknown in a saved or imported ship.
export function normalizeStarship(raw: Partial<Starship>): Starship {
  const base = newStarship();
  const ship = { ...base, ...raw };
  return {
    ...ship,
    size: SHIP_SIZES.includes(ship.size) ? ship.size : base.size,
    armor: SHIP_ARMORS.includes(ship.armor) ? ship.armor : base.armor,
    shields: SHIP_SHIELDS.includes(ship.shields) ? ship.shields : base.shields,
    tier: clamp(Math.floor(Number(ship.tier) || 0), 0, 5),
    baseScores: { ...base.baseScores, ...raw.baseScores },
    increases: { ...base.increases, ...raw.increases },
    saveChoice: Array.isArray(ship.saveChoice) ? ship.saveChoice : [],
    conditions: Array.isArray(ship.conditions) ? ship.conditions : [],
    weapons: Array.isArray(ship.weapons) ? ship.weapons : [],
    powerDice: { ...ship.powerDice },
    mods: Array.isArray(ship.mods) ? ship.mods : [],
    crew: Array.isArray(ship.crew) ? ship.crew : [],
  };
}

export function shipStats(ship: Starship, sizes: ShipSizeData[]) {
  const size = SIZE_STATS[ship.size];
  const data = sizes.find((s) => s.name === ship.size)!;
  const role = data.roles.find((r) => r.name === ship.role) ?? data.roles[0];

  const effects = modEffects(ship.mods, ship.armor);
  const scores = {} as Record<ShipAbility, number>;
  for (const a of SHIP_ABILITIES) {
    const before = ship.baseScores[a] + (size.adjust[a] ?? 0) + (role.bonus[a] ?? 0);
    const cap = (a === size.capAbility ? size.cap : 20) + effects.caps[a];
    scores[a] = Math.max(before, Math.min(cap, before + ship.increases[a] + effects.scores[a])) - effects.penalties[a];
  }
  const mods = {} as Record<ShipAbility, number>;
  for (const a of SHIP_ABILITIES) mods[a] = shipMod(scores[a]);

  const saves = [...size.fixedSaves, ...ship.saveChoice.filter((a) => size.saveOptions.includes(a)).slice(0, size.savePicks)];
  const armor = ARMOR_STATS[ship.armor];
  const ac = 10 + Math.min(mods.dex, armor.maxDex) + TIER_AC[ship.tier] + effects.ac;

  const diceCount = size.dice + ship.tier * size.perTier;
  const bonus: Required<RoleBonus> = { attack: 0, damage: 0, fly: 0, turn: 0, regenTimes: 1, hullPerDie: 0, fuelTimes: 1 };
  for (const entry of ROLE_BONUSES[`${ship.size}/${role.name}`] ?? []) {
    if (ship.tier >= entry.tier) Object.assign(bonus, entry.bonus);
  }
  const reactorName = ship.reactor ?? role.reactor;
  const couplingName = ship.coupling ?? role.coupling;
  const reactor = REACTORS[reactorName] ?? REACTORS["Fuel Cell"];
  const coupling = COUPLINGS[couplingName] ?? COUPLINGS.Direct;
  const halved = ship.systemDamage >= 4;
  const half = (n: number) => (halved ? Math.floor(n / 2) : n);
  const dieTotal = (rolled: number | null, abilityMod: number) =>
    Math.max(1, size.die + (rolled ?? (diceCount - 1) * size.average) + diceCount * abilityMod);

  const hullMax = half(dieTotal(ship.hullRolled, mods.con) + diceCount * bonus.hullPerDie);
  const shield = ship.shields === "None" ? null : SHIELD_STATS[ship.shields];
  const shieldMax = shield ? half(times(dieTotal(ship.shieldRolled, mods.str), shield.capacity)) : 0;
  const shieldRegen = shield ? half(times(size.die, shield.regen) * bonus.regenTimes) : 0;
  const fly = Math.max(0, role.fly + bonus.fly + effects.fly);
  const fuelMax = Math.floor(size.fuel * bonus.fuelTimes * (1 + effects.tankFraction));
  const cargoTons = Number(size.cargo.replace(/[^0-9]/g, ""));
  const crew = size.crew ? size.crew[clamp(mods.int + 2, 0, size.crew.length - 1)] : null;

  return {
    size,
    role,
    data,
    scores,
    mods,
    saves,
    ac,
    damageReduction: effects.damageReduction ?? armor.reduction,
    armorNote: armor.note,
    die: size.die,
    diceCount,
    hullMax,
    hull: clamp(ship.currentHull ?? hullMax, 0, hullMax),
    shieldMax,
    shields: clamp(ship.currentShields ?? shieldMax, 0, shieldMax),
    shieldRegen,
    hullDiceLeft: clamp(diceCount - ship.hullDiceSpent, 0, diceCount),
    shieldDiceLeft: shield ? clamp(diceCount - ship.shieldDiceSpent, 0, diceCount) : 0,
    fly,
    turn: Math.max(0, role.turn + bonus.turn + effects.turn),
    attackBonus: bonus.attack,
    damageBonus: bonus.damage,
    reactorName,
    couplingName,
    reactor,
    coupling,
    fireActions: Math.ceil(Math.max(1, mods.str) * size.hardpoint),
    powerDie: POWER_DIE[ship.tier],
    fuelMax,
    fuel: clamp(ship.fuel ?? fuelMax, 0, fuelMax),
    modSlots: size.modSlots + effects.slots,
    modsUsed: ship.mods.filter((m) => m.source !== "granted").length,
    suitesUsed: ship.mods.filter((m) => m.source !== "granted" && m.type === "Suite").length,
    maxSuites: Math.max(0, size.maxSuites(mods.con)),
    minimumCrew: effects.droidBrain ? 0 : crew && Math.max(1, Math.floor(crew / effects.crewDivisor)),
    cargo: cargoTons ? `${(cargoTons * effects.cargoTimes).toLocaleString("en-US")} tons` : size.cargo,
    reserveFuel: size.fuel * 5 * effects.reserveTanks,
    increasePointsUsed: SHIP_ABILITIES.reduce((sum, a) => sum + ship.increases[a], 0),
    increasePoints: ship.tier * 2,
    refitCost: ship.hullDiceSpent * 100 * size.costMultiplier,
  };
}

export type ShipStats = ReturnType<typeof shipStats>;

export interface ShipResult {
  ship: Starship;
  message: string;
}

// Shields soak first; what is left hits the hull. Dropping to 0 disables (1 system damage) unless the
// spill is at least the hull maximum, which destroys the ship. Hits at 0 hull add system damage.
export function damageShip(ship: Starship, stats: ShipStats, amount: number, critical: boolean): ShipResult {
  const absorbed = Math.min(stats.shields, amount);
  const rest = amount - absorbed;
  const next: Starship = { ...ship, currentShields: stats.shields - absorbed };
  const parts = absorbed ? [`Shields took ${absorbed}.`] : [];
  if (rest <= 0) return { ship: next, message: parts.join(" ") };

  const system = (n: number) => Math.min(6, ship.systemDamage + n);
  if (stats.hull === 0) {
    if (rest >= stats.hullMax) return { ship: { ...next, currentHull: 0, destroyed: true }, message: "The ship is destroyed." };
    const levels = critical ? 2 : 1;
    parts.push(`Hit at 0 hull: ${levels} more system damage.`);
    return { ship: { ...next, currentHull: 0, saveSuccesses: 0, systemDamage: system(levels) }, message: parts.join(" ") };
  }

  if (rest < stats.hull) {
    parts.push(`Hull took ${rest}.`);
    return { ship: { ...next, currentHull: stats.hull - rest }, message: parts.join(" ") };
  }
  if (rest - stats.hull >= stats.hullMax) {
    return { ship: { ...next, currentHull: 0, destroyed: true }, message: "The ship is destroyed." };
  }
  parts.push("Hull at 0: the ship is disabled and takes 1 system damage.");
  return { ship: { ...next, currentHull: 0, saveSuccesses: 0, systemDamage: system(1) }, message: parts.join(" ") };
}

export function repairShip(ship: Starship, stats: ShipStats, amount: number): Starship {
  if (amount <= 0) return ship;
  return { ...ship, currentHull: Math.min(stats.hullMax, stats.hull + amount), saveSuccesses: 0, destroyed: false };
}

// The free regeneration once per ship turn: spends a shield die without rolling it.
export function regenShields(ship: Starship, stats: ShipStats): Starship {
  if (stats.shields <= 0 || stats.shields >= stats.shieldMax || stats.shieldDiceLeft <= 0) return ship;
  return {
    ...ship,
    currentShields: Math.min(stats.shieldMax, stats.shields + stats.shieldRegen),
    shieldDiceSpent: ship.shieldDiceSpent + 1,
  };
}

// Patch (hull, adds the ship's Con modifier) and Regenerate Shields spend one rolled die.
export function spendShipDie(ship: Starship, stats: ShipStats, kind: "hull" | "shield", roll: number): Starship {
  if (kind === "hull") {
    if (stats.hullDiceLeft <= 0) return ship;
    const healed = Math.max(0, roll + stats.mods.con);
    return { ...repairShip(ship, stats, healed), hullDiceSpent: ship.hullDiceSpent + 1 };
  }
  if (stats.shieldDiceLeft <= 0) return ship;
  return {
    ...ship,
    currentShields: Math.min(stats.shieldMax, stats.shields + roll),
    shieldDiceSpent: ship.shieldDiceSpent + 1,
  };
}

// Fills an empty ship's capacitors up to what the coupling can store.
export function powerCapacity(stats: ShipStats, store: PowerStore): number {
  return store === "central" ? stats.coupling.central : stats.coupling.system;
}

// Recharge (1 hour): full shields and half the Shield Dice back.
export function rechargeShip(ship: Starship, stats: ShipStats): Starship {
  const back = Math.max(1, Math.floor(stats.diceCount / 2));
  return { ...ship, currentShields: null, shieldDiceSpent: Math.max(0, ship.shieldDiceSpent - back) };
}

// Refit (in port): everything restored and system damage down one level. Fuel is bought separately.
export function refitShip(ship: Starship): Starship {
  return {
    ...ship,
    currentHull: null,
    currentShields: null,
    hullDiceSpent: 0,
    shieldDiceSpent: 0,
    systemDamage: Math.max(0, ship.systemDamage - 1),
    saveSuccesses: 0,
    destroyed: false,
  };
}
