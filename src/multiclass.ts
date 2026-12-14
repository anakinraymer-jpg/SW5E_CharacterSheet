// Multiclassing (PHB chapter 6). `character.level` stays the TOTAL level (proficiency bonus, Con HP,
// species traits). The first class lives in the ordinary class fields; the second in `secondClass`.
//
// Class rules are written for a single class, so they run on a "class view": a copy of the character
// whose class fields and level belong to one of the two classes. A view has no `secondClass`; the
// other class is kept in `otherClass` so shared proficiencies aren't revoked. No data imports here:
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

export type SlotIndex = 0 | 1;

export function primaryLevel(c: Character): number {
  return c.secondClass ? Math.max(1, c.level - c.secondClass.level) : c.level;
}

function viewOf(c: Character, slot: SlotIndex): Character {
  const second = c.secondClass!;
  if (slot === 0) {
    return { ...c, level: primaryLevel(c), secondClass: undefined, otherClass: second };
  }
  return { ...c, ...second, level: second.level, secondClass: undefined, otherClass: takeSlot(c, primaryLevel(c)) };
}

// One view per class (just the character itself when single-classed). Read-only use.
export function classViews(c: Character): Character[] {
  return c.secondClass ? [viewOf(c, 0), viewOf(c, 1)] : [c];
}

export function classViewOf(c: Character, className: string): Character | undefined {
  return classViews(c).find((v) => v.classAppliedName === className);
}

// Levels in that class, 0 if the character doesn't have it.
export function classLevel(c: Character, className: string): number {
  return classViewOf(c, className)?.level ?? 0;
}

export function slotOfClass(c: Character, className: string): SlotIndex {
  return c.secondClass?.classAppliedName === className ? 1 : 0;
}

export function viewForSlot(c: Character, slot: SlotIndex): Character {
  return c.secondClass ? viewOf(c, slot) : c;
}

// Runs a single-class rule on one class and writes the result back. Returns `c` itself when the
// rule changed nothing.
export function withSlot(c: Character, slot: SlotIndex, fn: (view: Character) => Character): Character {
  if (!c.secondClass) return slot === 0 ? fn(c) : c;
  const view = viewOf(c, slot);
  const out = fn(view);
  if (out === view) return c;
  if (slot === 0) {
    return { ...out, level: c.level, secondClass: c.secondClass, otherClass: undefined };
  }
  const primary = takeSlot(c, primaryLevel(c)) as unknown as Record<string, unknown>;
  const restored = { ...out } as unknown as Record<string, unknown>;
  for (const k of SLOT_KEYS) restored[k] = primary[k];
  return {
    ...(restored as unknown as Character),
    level: c.level,
    secondClass: takeSlot(out, c.secondClass.level),
    otherClass: undefined,
  };
}

export function classSummary(c: Character): string {
  if (!c.secondClass) return c.characterClass;
  return `${c.characterClass} ${primaryLevel(c)} / ${c.secondClass.characterClass} ${c.secondClass.level}`;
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

// "Force 3rd, Tech 1st" for a two-class character with any casting class; "" otherwise.
export function multiclassMaxPowerText(c: Character): string {
  if (!c.secondClass) return "";
  return (["Force", "Tech"] as const)
    .map((type) => {
      const sum = classViews(c).reduce((n, v) => {
        const caster = CASTER_CLASSES[v.classAppliedName];
        return caster?.type === type ? n + (caster.max / 9) * v.level : n;
      }, 0);
      const casterLevel = Math.floor(sum + 0.001);
      return casterLevel > 0 ? `${type} ${ORDINAL[Math.min(9, Math.ceil(casterLevel / 2))]}` : "";
    })
    .filter(Boolean)
    .join(", ");
}
