// Multiclassing (PHB chapter 6). `character.level` stays the TOTAL level (proficiency bonus, Con HP,
// species traits). The first class lives in the ordinary class fields; the rest in `extraClasses`.
// Slot 0 is the first class, slot 1 onward are the extra ones. Each class can be taken only once.
//
// Class rules are written for a single class, so they run on a "class view": a copy of the character
// whose class fields and level belong to one of its classes. A view has no `extraClasses`; the other
// classes are kept in `otherClasses` so shared proficiencies aren't revoked. No data imports here:
// storage and the character list may use this file.

import type { AbilityKey, Character, ClassSlot } from "./types";
import { emptyAbilities0 } from "./types";

const SLOT_KEYS = [
  "characterClass",
  "classAppliedName",
  "classSavingThrowsApplied",
  "classLevelSavingThrowsApplied",
  "classGrantedSkills",
  "classGrantedProficiencies",
  "classEquipmentText",
  "classGrantedEquipmentIds",
  "classGrantedWeaponIds",
  "classCreditsApplied",
  "asiChoices",
  "asiFeatIds",
  "classCapstoneChoice",
  "classCapstoneBonus",
  "classTraitsText",
  "archetype",
  "archetypeAppliedName",
  "archetypeTraitsText",
  "archetypeFeatureChoiceSelections",
  "archetypeFeatureGrantedSkills",
  "archetypeCapstoneChoice",
  "archetypeCapstoneBonus",
] as const satisfies readonly (keyof ClassSlot)[];

export function blankClassSlot(): ClassSlot {
  return {
    level: 1,
    characterClass: "",
    classAppliedName: "",
    classSavingThrowsApplied: [],
    classLevelSavingThrowsApplied: [],
    classGrantedSkills: [],
    classGrantedProficiencies: [],
    classEquipmentText: [],
    classGrantedEquipmentIds: [],
    classGrantedWeaponIds: [],
    classCreditsApplied: 0,
    asiChoices: {},
    asiFeatIds: {},
    classCapstoneChoice: [],
    classCapstoneBonus: emptyAbilities0(),
    classTraitsText: "",
    archetype: "",
    archetypeAppliedName: "",
    archetypeTraitsText: "",
    archetypeFeatureChoiceSelections: {},
    archetypeFeatureGrantedSkills: [],
    archetypeCapstoneChoice: [],
    archetypeCapstoneBonus: emptyAbilities0(),
  };
}

function takeSlot(c: Character, level: number): ClassSlot {
  const slot = { level } as Record<string, unknown>;
  for (const k of SLOT_KEYS) slot[k] = c[k];
  return slot as unknown as ClassSlot;
}

export type SlotIndex = number;

export function isMulticlass(c: Character): boolean {
  return Boolean(c.extraClasses?.length);
}

export function primaryLevel(c: Character): number {
  const extra = (c.extraClasses ?? []).reduce((n, s) => n + s.level, 0);
  return extra ? Math.max(1, c.level - extra) : c.level;
}

function allSlots(c: Character): ClassSlot[] {
  return [takeSlot(c, primaryLevel(c)), ...(c.extraClasses ?? [])];
}

function viewOf(c: Character, slot: SlotIndex): Character {
  const slots = allSlots(c);
  return { ...c, ...slots[slot], extraClasses: undefined, otherClasses: slots.filter((_, i) => i !== slot) };
}

// One view per class (just the character itself when single-classed). Read-only use.
export function classViews(c: Character): Character[] {
  return isMulticlass(c) ? allSlots(c).map((_, i) => viewOf(c, i)) : [c];
}

export function classViewOf(c: Character, className: string): Character | undefined {
  return classViews(c).find((v) => v.classAppliedName === className);
}

// Levels in that class, 0 if the character doesn't have it.
export function classLevel(c: Character, className: string): number {
  return classViewOf(c, className)?.level ?? 0;
}

export function slotOfClass(c: Character, className: string): SlotIndex {
  return 1 + (c.extraClasses ?? []).findIndex((s) => s.classAppliedName === className);
}

export function viewForSlot(c: Character, slot: SlotIndex): Character {
  return isMulticlass(c) ? viewOf(c, slot) : c;
}

// Runs a single-class rule on one class and writes the result back. Returns `c` itself when the
// rule changed nothing.
export function withSlot(c: Character, slot: SlotIndex, fn: (view: Character) => Character): Character {
  if (!isMulticlass(c)) return slot === 0 ? fn(c) : c;
  const view = viewOf(c, slot);
  const out = fn(view);
  if (out === view) return c;
  if (slot === 0) {
    return { ...out, level: c.level, extraClasses: c.extraClasses, otherClasses: undefined };
  }
  const primary = takeSlot(c, primaryLevel(c)) as unknown as Record<string, unknown>;
  const restored = { ...out } as unknown as Record<string, unknown>;
  for (const k of SLOT_KEYS) restored[k] = primary[k];
  return {
    ...(restored as unknown as Character),
    level: c.level,
    extraClasses: c.extraClasses!.map((s, i) => (i === slot - 1 ? takeSlot(out, s.level) : s)),
    otherClasses: undefined,
  };
}

export function classSummary(c: Character): string {
  if (!isMulticlass(c)) return c.characterClass;
  return allSlots(c)
    .map((s) => `${s.characterClass} ${s.level}`)
    .join(" / ");
}

// --- Multiclass rules tables (PHB chapter 6) ---

// Each inner list is "one of these must be 13+"; every list must be satisfied.
export const MULTICLASS_PREREQUISITES: Record<string, AbilityKey[][]> = {
  Berserker: [["str"]],
  Consular: [["wis", "cha"]],
  Engineer: [["int"]],
  Fighter: [["str", "dex"]],
  Guardian: [["con"], ["wis", "cha"]],
  Monk: [["dex"], ["wis", "cha"]],
  Operative: [["dex"]],
  Scholar: [["int"]],
  Scout: [["str", "dex"], ["int"]],
  Sentinel: [["dex"], ["wis", "cha"]],
};

const ABILITY_NAMES: Record<AbilityKey, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

// Text for each unmet prerequisite of a class, e.g. "Guardian needs Constitution 13".
export function unmetPrerequisites(c: Character, className: string): string[] {
  return (MULTICLASS_PREREQUISITES[className] ?? [])
    .filter((group) => !group.some((a) => c.abilities[a] >= 13))
    .map((group) => `${className} needs ${group.map((a) => ABILITY_NAMES[a]).join(" or ")} 13`);
}

export interface MulticlassGrant {
  armor: string[];
  weapons: { label: string; note?: string }[];
  skills: number; // skill picks
  anySkill?: boolean; // Operative: any skill, not just the class list
  tool?: boolean; // one tool from the class's list
}

const LIGHT = "Light Armor";
const MEDIUM = "Medium Armor";

export const MULTICLASS_GRANTS: Record<string, MulticlassGrant> = {
  Berserker: { armor: [LIGHT], weapons: [{ label: "All Vibroweapons" }], skills: 0 },
  Consular: { armor: [], weapons: [{ label: "Simple Lightweapons" }], skills: 0 },
  Engineer: { armor: [LIGHT], weapons: [], skills: 1, tool: true },
  Fighter: { armor: [LIGHT, MEDIUM], weapons: [{ label: "All Blasters" }, { label: "All Vibroweapons" }], skills: 0 },
  Guardian: { armor: [LIGHT, MEDIUM], weapons: [{ label: "All Lightweapons" }, { label: "All Vibroweapons" }], skills: 0 },
  Monk: { armor: [], weapons: [{ label: "Techblades" }], skills: 0 },
  Operative: { armor: [LIGHT], weapons: [], skills: 1, anySkill: true, tool: true },
  Scholar: { armor: [LIGHT], weapons: [], skills: 1 },
  Scout: { armor: [LIGHT, MEDIUM], weapons: [{ label: "All Blasters" }, { label: "All Vibroweapons" }], skills: 1 },
  Sentinel: { armor: [LIGHT], weapons: [{ label: "Simple Lightweapons" }], skills: 1 },
};

// Highest power level each casting class reaches at 20th, for the multiclass Max Power Level table.
const CASTER_CLASSES: Record<string, { type: "Force" | "Tech"; max: number }> = {
  Consular: { type: "Force", max: 9 },
  Engineer: { type: "Tech", max: 9 },
  Guardian: { type: "Force", max: 5 },
  Sentinel: { type: "Force", max: 7 },
  Scout: { type: "Tech", max: 5 },
};

const ORDINAL = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"];

// Highest power level a multiclassed character can cast, 0 if no casting class of that type.
export function multiclassMaxPowerLevel(c: Character, type: "Force" | "Tech"): number {
  if (!isMulticlass(c)) return 0;
  const sum = classViews(c).reduce((n, v) => {
    const caster = CASTER_CLASSES[v.classAppliedName];
    return caster?.type === type ? n + (caster.max / 9) * v.level : n;
  }, 0);
  return Math.min(9, Math.ceil(Math.floor(sum + 0.001) / 2));
}

// "Force 3rd, Tech 1st" for a multiclassed character with any casting class; "" otherwise.
export function multiclassMaxPowerText(c: Character): string {
  return (["Force", "Tech"] as const)
    .map((type) => {
      const level = multiclassMaxPowerLevel(c, type);
      return level > 0 ? `${type} ${ORDINAL[level]}` : "";
    })
    .filter(Boolean)
    .join(", ");
}
