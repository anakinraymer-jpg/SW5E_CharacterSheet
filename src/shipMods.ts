// Starship modifications (stage 3): slots, costs, prerequisites and the effects that change a number.
// The catalog (data/starshipMods.ts) is large and loaded on demand, so nothing here imports it:
// each installed entry carries its own name, type and grade.

export type ShipModType = "Engineering" | "Operation" | "Suite" | "Universal" | "Weapon";
export const SHIP_MOD_TYPES: ShipModType[] = ["Engineering", "Operation", "Suite", "Universal", "Weapon"];

export interface ShipModData {
  name: string;
  type: ShipModType;
  grade: number;
  requires: string; // "" = none
  text: string;
}

// "stock" comes with the ship (no cost); "granted" is from a tier or role feature (no cost, slot or suite).
export type ShipModSource = "bought" | "stock" | "granted";

type Ability = "str" | "dex" | "con" | "int" | "wis" | "cha";
type Size = "Tiny" | "Small" | "Medium" | "Large" | "Huge" | "Gargantuan";

export interface ShipMod {
  id: string;
  name: string;
  type: ShipModType;
  grade: number;
  source: ShipModSource;
  penalty?: Ability; // Makeshift systems: the ability the GM lowers by 1
}

const SIZE_ORDER: Size[] = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];
const BASE_COST: Record<ShipModType, number> = { Engineering: 3500, Operation: 3500, Suite: 5000, Universal: 4000, Weapon: 3000 };
const COST_MULTIPLIER: Record<Size, number> = { Tiny: 0.5, Small: 1, Medium: 2, Large: 5, Huge: 50, Gargantuan: 500 };
const WORKFORCE: Record<Size, number> = { Tiny: 1, Small: 2, Medium: 4, Large: 10, Huge: 100, Gargantuan: 1000 };
// Install check DC by grade (row) and ship tier (column).
const INSTALL_DC = [
  [10, 9, 8, 7, 6, 5],
  [17, 12, 11, 10, 9, 8],
  [24, 19, 14, 13, 12, 11],
  [31, 26, 21, 16, 15, 14],
  [38, 33, 28, 23, 18, 17],
  [45, 40, 35, 30, 25, 20],
];

export const STOCK_ALLOWANCE: Record<Size, string> = {
  Tiny: "1 (Droid Brain or Remote Override, Makeshift)",
  Small: "2 that are not suites",
  Medium: "1 suite and 1 other",
  Large: "2 suites and 2 others",
  Huge: "5 suites and 3 others",
  Gargantuan: "10 suites and 6 others",
};
const STOCK_LIMIT: Record<Size, { suite: number; other: number }> = {
  Tiny: { suite: 0, other: 1 },
  Small: { suite: 0, other: 2 },
  Medium: { suite: 1, other: 1 },
  Large: { suite: 2, other: 2 },
  Huge: { suite: 5, other: 3 },
  Gargantuan: { suite: 10, other: 6 },
};

// Is there still a free stock place for a modification of this kind?
export function stockLeft(mods: ShipMod[], size: Size, type: ShipModType): boolean {
  const suite = type === "Suite";
  const used = mods.filter((m) => m.source === "stock" && (m.type === "Suite") === suite).length;
  return used < STOCK_LIMIT[size][suite ? "suite" : "other"];
}

export const newMod = (data: ShipModData, source: ShipModSource): ShipMod => ({
  id: Math.random().toString(36).slice(2, 10),
  name: data.name,
  type: data.type,
  grade: data.grade,
  source,
});

// Operation and Universal systems fit once; suites up to ten times; Engineering and Weapon any number.
export function repeatLimit(type: ShipModType): number {
  return type === "Operation" || type === "Universal" ? 1 : type === "Suite" ? 10 : Infinity;
}

export const countMods = (mods: ShipMod[], name: string) => mods.filter((m) => m.name === name).length;

const ABILITY_SYSTEMS: Record<string, Ability> = {
  Frame: "con",
  "Data Core": "int",
  Reactor: "str",
  "Sensor Array": "wis",
  Thrusters: "dex",
  Transmitters: "cha",
};

// The ability an ability system raises, and whether this is the Makeshift version with a penalty.
export function abilitySystem(name: string): { ability: Ability; makeshift: boolean; mark5: boolean } | null {
  const [, system, mark] = name.match(/^(Frame|Data Core|Reactor|Sensor Array|Thrusters|Transmitters), (Makeshift|Mk (?:I|II|III|IV|V))$/) ?? [];
  return system ? { ability: ABILITY_SYSTEMS[system], makeshift: mark === "Makeshift", mark5: mark === "Mk V" } : null;
}

export interface ModEffects {
  scores: Record<Ability, number>; // increases
  penalties: Record<Ability, number>;
  caps: Record<Ability, number>; // raised ability maximums (Mk V systems)
  fly: number;
  turn: number;
  ac: number;
  damageReduction: number | null; // replaces the armor's own value
  slots: number;
  tankFraction: number; // extra tank capacity, as a fraction of normal
  reserveTanks: number; // Fuel Storage suites, each 5x normal capacity
  cargoTimes: number;
  crewDivisor: number;
  droidBrain: boolean;
}

export function modEffects(mods: ShipMod[], armor: string): ModEffects {
  const zero = () => ({ str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 });
  const out: ModEffects = {
    scores: zero(), penalties: zero(), caps: zero(), fly: 0, turn: 0, ac: 0, damageReduction: null, slots: 0,
    tankFraction: 0, reserveTanks: 0, cargoTimes: 1, crewDivisor: 1, droidBrain: false,
  };
  const has = (name: string) => mods.some((m) => m.name === name);

  for (const mod of mods) {
    const system = abilitySystem(mod.name);
    if (system) {
      out.scores[system.ability] += system.mark5 ? 2 : 1;
      if (system.mark5) out.caps[system.ability] += 2;
      if (system.makeshift && mod.penalty) out.penalties[mod.penalty] += 1;
    }
    if (/^Sublight Drive, /.test(mod.name)) {
      out.fly += 50;
      if (mod.name.endsWith("Makeshift")) out.turn += 50;
    }
    if (/^Combat Thrusters, /.test(mod.name)) {
      out.turn -= 50;
      if (mod.name.endsWith("Makeshift")) out.fly -= 50;
    }
    if (mod.name === "Equipment Room") out.slots += 4;
    if (mod.name === "Fuel Storage") out.reserveTanks += 1;
    if (mod.name === "Storage Compartment") out.cargoTimes += 1;
  }

  // Armor plating only works with its own kind of armor.
  if (armor === "Deflection") {
    if (has("Plating, Deflection Mk I")) out.ac += 1;
    if (has("Plating, Deflection Mk II")) out.damageReduction = 4;
  }
  if (armor === "Lightweight") {
    if (has("Plating, Lightweight Mk I")) out.ac += 1;
    if (has("Plating, Lightweight Mk II")) out.ac += 1;
    if (has("Plating, Lightweight Mk III")) out.fly += 50;
  }
  if (armor === "Reinforced") {
    if (has("Plating, Reinforced Mk I")) out.damageReduction = 7;
    if (has("Plating, Reinforced Mk II")) out.damageReduction = 8;
  }

  if (has("Extra Fuel Tank")) out.tankFraction = 0.5;
  if (has("Slave Circuit")) out.crewDivisor = 2;
  if (has("Slave Circuit Automation")) out.crewDivisor = 4;
  if (has("Slave Circuit Independence")) out.crewDivisor = 8;
  out.droidBrain = mods.some((m) => /^(Droid Brain|Remote Override), /.test(m.name));
  return out;
}

export interface ModCost {
  cost: number; // full price installed by a shipyard
  days: number; // with the minimum workforce
  dc: number;
  over: number; // 0 = within slot capacity, else which extra slot this is
}

// Cost, time and check for each installed modification, in install order, so that only the ones
// added past the slot limit pay for the extra room.
export function modCosts(mods: ShipMod[], size: Size, tier: number, capacity: number): Map<string, ModCost> {
  const perExtra = SIZE_ORDER.indexOf(size) <= 2 ? 2 : 1;
  let used = 0;
  let extra = 0;
  return new Map(
    mods.map((mod) => {
      let over = 0;
      if (mod.source !== "granted") {
        used += 1;
        if (used > capacity) over = ++extra;
      }
      // Storage Compartment has its own, much lower base price.
      const base = (mod.name === "Storage Compartment" ? 500 : BASE_COST[mod.type]) * COST_MULTIPLIER[size] * (over ? 1.5 : 1);
      return [
        mod.id,
        {
          cost: mod.source === "bought" ? base * Math.max(1, mod.grade) : 0,
          days: mod.source === "bought" ? Math.ceil(base / (250 * WORKFORCE[size])) : 0,
          dc: INSTALL_DC[Math.min(5, mod.grade)][tier] + over * perExtra,
          over,
        },
      ];
    })
  );
}

export const modWorkforce = (size: Size) => WORKFORCE[size];

// What stops this ship from meeting a modification's prerequisite. Wording that names something the
// sheet does not track (a docking bay, a fire weapon) is left for the reader.
export function unmetRequirements(
  data: ShipModData,
  ship: { size: Size; armor: string; mods: ShipMod[] },
  scores: Record<Ability, number>,
  names: string[]
): string[] {
  const text = data.requires;
  if (!text) return [];
  const unmet: string[] = [];

  const size = text.match(/ship size (\w+)( or larger| or smaller)?/i);
  if (size) {
    const want = SIZE_ORDER.indexOf(size[1] as Size);
    const at = SIZE_ORDER.indexOf(ship.size);
    const dir = size[2]?.trim();
    if (dir === "or larger" ? at < want : dir === "or smaller" ? at > want : at !== want) unmet.push(size[0]);
  }

  const abilities: Record<string, Ability> = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
  for (const m of text.matchAll(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) (\d+)|(\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)/gi)) {
    const ability = abilities[(m[1] ?? m[4]).toLowerCase()];
    if (scores[ability] < Number(m[2] ?? m[3])) unmet.push(m[0]);
  }

  // Modifications named in the wording, longest first so "Mk II" is not also read as "Mk I".
  let rest = text.toLowerCase().replace(/\s+/g, " ").replace(/no droid brain modification/, "");
  if (/no droid brain/i.test(text) && ship.mods.some((m) => m.name.startsWith("Droid Brain"))) unmet.push("No Droid Brain");
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    // "Plating, Reinforced Mk II" is also written "Plating, Reinforced MK II" or "Reinforced Plating, Mk II".
    const forms = [name, name.replace(/^Plating, (\w+)/, "$1 Plating,")].map((f) => f.toLowerCase());
    const found = forms.find((f) => rest.includes(f));
    if (!found) continue;
    rest = rest.split(found).join(" ");
    const need = name === "Hardpoint" && /two hardpoints/i.test(text) ? 2 : 1;
    if (countMods(ship.mods, name) < need) unmet.push(need > 1 ? `${need} ${name}s` : name);
  }

  const armor = text.match(/(Lightweight|Deflection|Reinforced) Armor/i);
  if (armor && ship.armor.toLowerCase() !== armor[1].toLowerCase()) unmet.push(armor[0]);
  return unmet;
}
