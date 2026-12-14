import type {
  AbilityKey,
  AbilityScores,
  AbilityScoreIncreaseGrant,
  ArchetypeEntry,
  Character,
  ClassEntry,
  ClassFeature,
  ClassSelections,
  EquipmentItem,
  SkillName,
  Weapon,
} from "./types";
import { emptyAbilities0, isSkillName } from "./types";
import { ABILITY_LABEL } from "./speciesLogic";
import { resolveEquipmentParts } from "./equipmentLogic";
import { applicableClassResources, effectiveMaxHp, forcePointsAbilityBonus, monkSubstituteAbility } from "./classFeatureLogic";
import { CLASS_SUB_CHOICES_BY_CLASS } from "./data/classFeatureChoices";
import { blankClassSlot, classViews, isMulticlass, withSlot } from "./multiclass";
import { abilityModifier } from "./utils";
import { revokeSkill, saveGrantedByOther } from "./grantOwnership";
import { removeFeat } from "./featLogic";
import { formatHitDicePools, hitDiceStatus, parseHitDicePools } from "./hp";
import { archetypeSavingThrows } from "./archetypeEffects";

export interface UnarmoredDefenseBonus {
  modifier: number; // the class's secondary ability modifier, added on top of 10 + Dex
  allowShield: boolean; // whether wearing a shield still permits this formula
  sourceLabel: string; // e.g. "Berserker Unarmored Defense"
  abilityLabel: string; // e.g. "Constitution"
}

// Class/archetype-granted alternatives to the flat "10 + Dex" unarmored AC. A second class can't
// grant another one, so the first class that has one wins.
export function computeUnarmoredDefenseBonus(character: Character): UnarmoredDefenseBonus | null {
  for (const view of classViews(character)) {
    const bonus = unarmoredDefenseFor(view);
    if (bonus) return bonus;
  }
  return null;
}

function unarmoredDefenseFor(character: Character): UnarmoredDefenseBonus | null {
  if (character.classAppliedName === "Berserker") {
    return {
      modifier: abilityModifier(character.abilities.con),
      allowShield: true,
      sourceLabel: "Berserker Unarmored Defense",
      abilityLabel: "Constitution",
    };
  }
  if (character.classAppliedName === "Monk") {
    const substitute = monkSubstituteAbility(character);
    const ability = substitute ?? character.monkUnarmoredDefenseAbility;
    return {
      modifier: abilityModifier(character.abilities[ability]),
      allowShield: false,
      sourceLabel: substitute ? "Monk Unarmored Defense (Vow of the Focused)" : "Monk Unarmored Defense",
      abilityLabel: ABILITY_LABEL[ability],
    };
  }
  if (
    character.classAppliedName === "Fighter" &&
    character.archetypeAppliedName === "Blademaster Specialist" &&
    character.level >= 3
  ) {
    return {
      modifier: abilityModifier(character.abilities.str),
      allowShield: false,
      sourceLabel: "Blademaster Unarmored Defense",
      abilityLabel: "Strength",
    };
  }
  return null;
}

export function classNeedsChoices(classEntry: ClassEntry): boolean {
  return classEntry.skillChoice.count > 0 || classEntry.toolChoices.length > 0;
}

// Parses a "(a) X or (b) Y" / "(a) X, (b) Y, or (c) Z" equipment line into its lettered options.
export function parseEquipmentOptions(line: string): string[] {
  return line
    .split(/\([a-z]\)\s*/i)
    .filter(Boolean)
    .map((part) =>
      part
        .replace(/\s+(or|and)\s*$/i, "")
        .replace(/,\s*$/, "")
        .trim()
    );
}

export interface StartingFundsFormula {
  count: number;
  sides: number;
  multiplier: number;
}

// Parses a "5d4 x 100 cr" starting-funds string into its roll formula.
export function parseStartingFunds(text: string): StartingFundsFormula | null {
  const m = text.match(/(\d+)d(\d+)\s*x\s*(\d+)/i);
  if (!m) return null;
  return { count: Number(m[1]), sides: Number(m[2]), multiplier: Number(m[3]) };
}

export function rollStartingFunds(formula: StartingFundsFormula): number {
  let total = 0;
  for (let i = 0; i < formula.count; i++) {
    total += 1 + Math.floor(Math.random() * formula.sides);
  }
  return total * formula.multiplier;
}

// Resolves every chosen equipmentText branch for a class into real inventory rows.
function resolveClassEquipmentGrants(
  classEntry: ClassEntry,
  selections: ClassSelections
): { weapons: Weapon[]; equipment: EquipmentItem[] } {
  const weapons: Weapon[] = [];
  const equipment: EquipmentItem[] = [];
  selections.equipmentChoice.forEach((branchKey, lineIndex) => {
    const parts = classEntry.equipmentGrants[branchKey];
    if (!parts) return;
    const itemChoices = selections.equipmentItemChoices[lineIndex] ?? [];
    const resolved = resolveEquipmentParts(parts, itemChoices, selections.toolChoice);
    weapons.push(...resolved.weapons);
    equipment.push(...resolved.equipment);
  });
  return { weapons, equipment };
}

// Saving throw proficiencies granted by a level threshold rather than at class-apply time
// (e.g. Operative's Slippery Mind, level 15: proficiency in Wisdom saving throws) — re-evaluated
// on every level change via recalcClassForLevel, distinct from the fixed base saves in
// classSavingThrowsApplied.
const ALL_ABILITIES: AbilityKey[] = ["str", "dex", "con", "int", "wis", "cha"];

function levelGrantedSavingThrows(className: string, level: number): AbilityKey[] {
  if (className === "Operative" && level >= 15) return ["wis"];
  if (className === "Monk" && level >= 14) return ALL_ABILITIES; // Diamond Soul
  return [];
}

// --- Capstone ability score increases (e.g. Monk's Perfect Self, Guardian's "Master of X" forms) ---
// A capstone feature's abilityScoreIncrease slots that have only one option are fixed and always
// apply once the feature's level is reached; slots with multiple options need a player pick, which
// is what `choice[i]` holds. Auto-fills fixed slots and leaves choice-slots as-is (null if unset).
function fillCapstoneChoice(
  grant: AbilityScoreIncreaseGrant[] | undefined,
  choice: (AbilityKey | null)[]
): (AbilityKey | null)[] {
  if (!grant) return [];
  return grant.map((slot, i) => {
    if (slot.options.length === 1) return slot.options[0];
    const existing = choice[i];
    return existing && slot.options.includes(existing) ? existing : null;
  });
}

function capstoneBonusFromChoice(
  grant: AbilityScoreIncreaseGrant[] | undefined,
  choice: (AbilityKey | null)[]
): AbilityScores {
  const bonus = emptyAbilities0();
  if (!grant) return bonus;
  grant.forEach((slot, i) => {
    const ability = choice[i];
    if (ability) bonus[ability] += slot.amount;
  });
  return bonus;
}

function applyAbilityBonusDiff(abilities: AbilityScores, oldBonus: AbilityScores, newBonus: AbilityScores): AbilityScores {
  const next = { ...abilities };
  (Object.keys(next) as AbilityKey[]).forEach((k) => {
    next[k] += newBonus[k] - oldBonus[k];
  });
  return next;
}

function abilityScoresEqual(a: AbilityScores, b: AbilityScores): boolean {
  return (Object.keys(a) as AbilityKey[]).every((k) => a[k] === b[k]);
}

function capstoneChoicesEqual(a: (AbilityKey | null)[], b: (AbilityKey | null)[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

// The class's own capstone feature (if any) reached at the current level — there is at most one
// per class in the catalog today, but this scans the full features list rather than assuming a
// fixed index.
function classCapstoneFeature(classEntry: ClassEntry, level: number): ClassFeature | undefined {
  return classEntry.features.find((f) => f.abilityScoreIncrease && f.level <= level);
}

function archetypeCapstoneFeature(archetypeEntry: ArchetypeEntry, level: number): ClassFeature | undefined {
  return archetypeEntry.features.find((f) => f.abilityScoreIncrease && f.level <= level);
}

// Recomputes the class capstone's applied bonus for the current level, auto-filling any
// fixed (single-option) slots. Leaves choice-slots null until the player picks via
// applyClassCapstoneChoice — pendingClassCapstone() surfaces that as a dialog trigger.
// Returns `character` unchanged (same reference) when nothing actually needs to change — critical
// here, not just an optimization: this runs inside the level-reactive effect, which watches
// character.abilities, so producing a fresh (even if value-identical) abilities object on every
// call would retrigger that effect forever.
function recalcClassCapstone(character: Character, classEntry: ClassEntry): Character {
  const level = Math.max(1, Math.min(20, character.level || 1));
  const feature = classCapstoneFeature(classEntry, level);
  const choice = fillCapstoneChoice(feature?.abilityScoreIncrease, character.classCapstoneChoice);
  const bonus = capstoneBonusFromChoice(feature?.abilityScoreIncrease, choice);
  if (capstoneChoicesEqual(choice, character.classCapstoneChoice) && abilityScoresEqual(bonus, character.classCapstoneBonus)) {
    return character;
  }
  return {
    ...character,
    abilities: applyAbilityBonusDiff(character.abilities, character.classCapstoneBonus, bonus),
    classCapstoneChoice: choice,
    classCapstoneBonus: bonus,
  };
}

function recalcArchetypeCapstone(character: Character, archetypeEntry: ArchetypeEntry): Character {
  const level = Math.max(1, Math.min(20, character.level || 1));
  const feature = archetypeCapstoneFeature(archetypeEntry, level);
  const choice = fillCapstoneChoice(feature?.abilityScoreIncrease, character.archetypeCapstoneChoice);
  const bonus = capstoneBonusFromChoice(feature?.abilityScoreIncrease, choice);
  if (capstoneChoicesEqual(choice, character.archetypeCapstoneChoice) && abilityScoresEqual(bonus, character.archetypeCapstoneBonus)) {
    return character;
  }
  return {
    ...character,
    abilities: applyAbilityBonusDiff(character.abilities, character.archetypeCapstoneBonus, bonus),
    archetypeCapstoneChoice: choice,
    archetypeCapstoneBonus: bonus,
  };
}

// The class capstone feature is visible (level reached) but has at least one choice-slot the
// player hasn't picked yet — used to trigger the ability-choice dialog, same shape as pendingAsiLevel.
export function pendingClassCapstone(character: Character, classEntry: ClassEntry): ClassFeature | null {
  const level = Math.max(1, Math.min(20, character.level || 1));
  const feature = classCapstoneFeature(classEntry, level);
  if (!feature?.abilityScoreIncrease) return null;
  const choice = fillCapstoneChoice(feature.abilityScoreIncrease, character.classCapstoneChoice);
  return choice.some((c) => c === null) ? feature : null;
}

export function pendingArchetypeCapstone(character: Character, archetypeEntry: ArchetypeEntry): ClassFeature | null {
  const level = Math.max(1, Math.min(20, character.level || 1));
  const feature = archetypeCapstoneFeature(archetypeEntry, level);
  if (!feature?.abilityScoreIncrease) return null;
  const choice = fillCapstoneChoice(feature.abilityScoreIncrease, character.archetypeCapstoneChoice);
  return choice.some((c) => c === null) ? feature : null;
}

// `picks` is index-aligned with the feature's abilityScoreIncrease slots; entries for fixed
// (single-option) slots are ignored (recalcClassCapstone re-fills them regardless).
export function applyClassCapstoneChoice(character: Character, classEntry: ClassEntry, picks: (AbilityKey | null)[]): Character {
  return recalcClassCapstone({ ...character, classCapstoneChoice: picks }, classEntry);
}

export function applyArchetypeCapstoneChoice(character: Character, archetypeEntry: ArchetypeEntry, picks: (AbilityKey | null)[]): Character {
  return recalcArchetypeCapstone({ ...character, archetypeCapstoneChoice: picks }, archetypeEntry);
}

export function revertClass(original: Character): Character {
  if (!original.classAppliedName) return original;
  // An archetype and the ability score improvements both belong to the class being removed.
  const character = revertAsisAboveLevel(
    { ...revertArchetype(original), archetype: original.archetypeAppliedName ? "" : original.archetype },
    0
  );
  const savingThrows = { ...character.savingThrows };
  for (const key of [...character.classSavingThrowsApplied, ...character.classLevelSavingThrowsApplied]) {
    if (!saveGrantedByOther(character, key, { except: "class" })) savingThrows[key] = false;
  }
  const skills = { ...character.skills };
  for (const skillName of character.classGrantedSkills) {
    revokeSkill(skills, skillName, character, { except: "class" });
  }
  for (const skillName of character.classSubChoiceGrantedSkills) {
    revokeSkill(skills, skillName, character, { except: "subChoice" });
  }
  // With other classes, their picks, charges, points, hit dice and HP stay; the recalc adjusts them.
  const multi = Boolean(character.otherClasses?.length);
  const ownDefKeys = new Set((CLASS_SUB_CHOICES_BY_CLASS.get(character.classAppliedName) ?? []).map((d) => d.key));
  const ownResourceKeys = new Set(applicableClassResources(character).map((d) => d.key));
  const otherPicks = <T,>(record: Record<string, T>): Record<string, T> =>
    multi ? Object.fromEntries(Object.entries(record).filter(([k]) => !ownDefKeys.has(k))) : {};
  const grantedEquipmentIds = new Set(character.classGrantedEquipmentIds);
  const grantedWeaponIds = new Set(character.classGrantedWeaponIds);
  const abilities = applyAbilityBonusDiff(character.abilities, character.classCapstoneBonus, emptyAbilities0());
  return {
    ...character,
    abilities,
    savingThrows,
    skills,
    credits: character.credits - character.classCreditsApplied,
    equipment: character.equipment.filter((item) => !grantedEquipmentIds.has(item.id)),
    weapons: character.weapons.filter((w) => !grantedWeaponIds.has(w.id)),
    // Class-driven numbers go back to a blank character's; HP is only reset if still untouched.
    ...(multi
      ? {}
      : {
          maxHp: character.maxHp === character.classGrantedBaseHp ? 10 : character.maxHp,
          maxHpByLevel: {},
          maxHpTrackedLevel: 1,
          classGrantedBaseHp: null,
          forcePoints: { current: 0, max: 0 },
          techPoints: { current: 0, max: 0 },
          hitDiceTotal: "1d8",
          hitDiceRemaining: "1d8",
        }),
    classSubChoicePicks: otherPicks(character.classSubChoicePicks),
    classSubChoiceDetails: otherPicks(character.classSubChoiceDetails),
    classSubChoiceGrantedSkills: [],
    classResources: multi ? character.classResources.filter((r) => !ownResourceKeys.has(r.key)) : [],
    isRaging: false,
    classAppliedName: "",
    classSavingThrowsApplied: [],
    classLevelSavingThrowsApplied: [],
    classGrantedSkills: [],
    classGrantedProficiencies: [],
    classCapstoneChoice: [],
    classCapstoneBonus: emptyAbilities0(),
    classTraitsText: "",
    classEquipmentText: [],
    classGrantedEquipmentIds: [],
    classGrantedWeaponIds: [],
    classCreditsApplied: 0,
  };
}

export function applyClass(
  character: Character,
  classEntry: ClassEntry,
  selections: ClassSelections
): Character {
  const base = character.classAppliedName ? revertClass(character) : character;

  const savingThrows = { ...base.savingThrows };
  for (const key of classEntry.savingThrows) {
    savingThrows[key] = true;
  }
  const levelSavingThrows = levelGrantedSavingThrows(classEntry.name, Math.max(1, Math.min(20, base.level || 1)));
  for (const key of levelSavingThrows) {
    savingThrows[key] = true;
  }

  const skills = { ...base.skills };
  const grantedSkills: SkillName[] = [];
  for (const skillName of selections.skillChoice) {
    const sk = skillName as SkillName;
    skills[sk] = { ...skills[sk], proficient: true };
    grantedSkills.push(sk);
  }

  const level = Math.max(1, Math.min(20, base.level || 1));
  const row = classEntry.levels[level - 1];

  const creditsApplied = selections.useStartingFunds ? selections.rolledFunds : 0;
  const equipmentText = selections.useStartingFunds ? [] : selections.equipmentChoice;

  const grantedProficiencies = [...classEntry.fixedToolProficiencies];
  classEntry.toolChoices.forEach((choiceDef, i) => {
    const chosen = (selections.toolChoice[i] ?? []).filter(Boolean);
    chosen.forEach((val) => grantedProficiencies.push(`${val} (${choiceDef.label})`));
  });

  const grantedItems = selections.useStartingFunds
    ? { weapons: [], equipment: [] }
    : resolveClassEquipmentGrants(classEntry, selections);

  const forceMod = forcePointsAbilityBonus(base);
  const techMod = abilityModifier(base.abilities.int);

  const next: Character = {
    ...base,
    characterClass: classEntry.name,
    savingThrows,
    skills,
    credits: base.credits + creditsApplied,
    hitDiceTotal: `${level}d${classEntry.hitDie}`,
    hitDiceRemaining: `${level}d${classEntry.hitDie}`,
    forcePoints:
      row?.forcePoints !== undefined
        ? { current: row.forcePoints + forceMod, max: row.forcePoints + forceMod }
        : base.forcePoints,
    techPoints:
      row?.techPoints !== undefined
        ? { current: row.techPoints + techMod, max: row.techPoints + techMod }
        : base.techPoints,
    classAppliedName: classEntry.name,
    classSavingThrowsApplied: [...classEntry.savingThrows],
    classLevelSavingThrowsApplied: levelSavingThrows,
    classGrantedSkills: grantedSkills,
    classGrantedProficiencies: grantedProficiencies,
    classEquipmentText: equipmentText,
    classGrantedEquipmentIds: grantedItems.equipment.map((i) => i.id),
    classGrantedWeaponIds: grantedItems.weapons.map((w) => w.id),
    classCreditsApplied: creditsApplied,
    equipment: [...base.equipment, ...grantedItems.equipment],
    weapons: [...base.weapons, ...grantedItems.weapons],
  };
  next.classTraitsText = buildClassTraitsText(classEntry, next);
  return next;
}

// Remember the Max HP the player had at each level they've visited, so lowering the level puts
// back the HP they had there (and raising it again restores what they entered before).
function hpForLevel(character: Character, level: number) {
  const maxHpByLevel = { ...character.maxHpByLevel };
  const trackedLevel = character.maxHpTrackedLevel || 1;
  let currentMaxHp = character.maxHp;
  if (level !== trackedLevel) {
    maxHpByLevel[trackedLevel] = character.maxHp;
    if (maxHpByLevel[level] !== undefined) currentMaxHp = maxHpByLevel[level];
  }
  return { maxHpByLevel, currentMaxHp };
}

export function recalcClassForLevel(character: Character, classEntry: ClassEntry): Character {
  const level = Math.max(1, Math.min(20, character.level || 1));
  const row = classEntry.levels[level - 1];
  const forceMod = forcePointsAbilityBonus(character);
  const techMod = abilityModifier(character.abilities.int);

  // Level 1 HP is fixed by the rules: max hit die (+ Con modifier, which activeHpBonusSources adds
  // automatically for every level). Auto-fill the hit-die part non-destructively — only while still
  // at level 1 and only if the player hasn't typed their own value — since HP is otherwise fully
  // player-tracked (rolled/averaged Hit Dice) from level 2 on.
  const level1BaseHp = classEntry.hitDie;

  const { maxHpByLevel, currentMaxHp } = hpForLevel(character, level);
  const maxHpUntouched = currentMaxHp === 10 || currentMaxHp === character.classGrantedBaseHp;
  const maxHp = level === 1 && maxHpUntouched ? level1BaseHp : currentMaxHp;
  const classGrantedBaseHp = level === 1 ? level1BaseHp : character.classGrantedBaseHp;

  // Hit dice: one die is gained/lost per level, and Force/Tech points keep the same offset from
  // their new maximum, so leveling down never leaves more remaining than the new total allows.
  const prevTotal = parseHitDice(character.hitDiceTotal);
  const prevRemaining = parseHitDice(character.hitDiceRemaining);
  const multiclassDice = parseHitDicePools(character.hitDiceTotal).length > 1;
  const hitDiceRemaining =
    !multiclassDice &&
    prevTotal && prevRemaining && prevRemaining.sides === classEntry.hitDie
      ? `${Math.max(0, Math.min(level, prevRemaining.count + (level - prevTotal.count)))}d${classEntry.hitDie}`
      : character.hitDiceRemaining;
  const adjustPoints = (pts: { current: number; max: number }, newMax: number) => ({
    max: newMax,
    current: Math.max(0, Math.min(newMax, pts.current + (newMax - pts.max))),
  });

  const savingThrows = { ...character.savingThrows };
  for (const key of character.classLevelSavingThrowsApplied) {
    // Don't strip a save that's independently granted by the class's fixed base saves —
    // only unset it if this level-granted feature (e.g. Diamond Soul) was its sole source.
    if (!character.classSavingThrowsApplied.includes(key) && !character.feats.some((f) => f.savingThrowGranted === key)) {
      savingThrows[key] = false;
    }
  }
  // Archetype features granting a save at their level (e.g. Praetorian's Resilient Retainer) ride
  // along with the class's level-granted saves, so a level or archetype change re-evaluates both.
  const levelSavingThrows = [
    ...new Set([...levelGrantedSavingThrows(classEntry.name, level), ...archetypeSavingThrows(character)]),
  ];
  for (const key of levelSavingThrows) {
    savingThrows[key] = true;
  }

  const next: Character = {
    ...character,
    savingThrows,
    classLevelSavingThrowsApplied: levelSavingThrows,
    hitDiceTotal: multiclassDice ? character.hitDiceTotal : `${level}d${classEntry.hitDie}`,
    hitDiceRemaining,
    maxHp,
    maxHpByLevel,
    maxHpTrackedLevel: level,
    classGrantedBaseHp,
    forcePoints:
      row?.forcePoints !== undefined
        ? adjustPoints(character.forcePoints, row.forcePoints + forceMod)
        : character.forcePoints,
    techPoints:
      row?.techPoints !== undefined
        ? adjustPoints(character.techPoints, row.techPoints + techMod)
        : character.techPoints,
  };
  next.currentHp = Math.min(next.currentHp, effectiveMaxHp(next));
  next.classTraitsText = buildClassTraitsText(classEntry, next);
  return recalcClassCapstone(next, classEntry);
}

function parseHitDice(text: string): { count: number; sides: number } | null {
  const m = text.trim().match(/^(\d+)d(\d+)$/i);
  return m ? { count: Number(m[1]), sides: Number(m[2]) } : null;
}

function buildClassTraitsText(classEntry: ClassEntry, character: Character): string {
  const level = Math.max(1, Math.min(20, character.level || 1));
  const row = classEntry.levels[level - 1];
  const lines: string[] = [];
  const isExtra = character.classSavingThrowsApplied.length === 0 && Boolean(character.otherClasses?.length);
  const saves = isExtra
    ? "No new saving throws (multiclass)"
    : `Saving Throws: ${classEntry.savingThrows.map((k) => ABILITY_LABEL[k]).join(", ")}`;
  lines.push(`Hit Die: 1d${classEntry.hitDie} per level. ${saves}.`);
  const toolsText =
    character.classGrantedProficiencies.length > 0
      ? character.classGrantedProficiencies.join(", ")
      : isExtra
        ? "none from this class"
        : classEntry.toolProficiency;
  lines.push(`Tools: ${toolsText}.`);
  if (row?.extra) lines.push(`Level ${level} resources — ${row.extra}`);
  lines.push(`Archetype (chosen at ${classEntry.archetypeLevel}rd level) — see the Archetype field for the full list of options, including Echoes of the Force archetypes.`);

  for (const feature of classEntry.features) {
    if (feature.level <= level) {
      lines.push(`${feature.name} (${classEntry.name} ${feature.level}). ${feature.text}`);
    }
  }
  return lines.join("\n\n");
}

export function revertArchetype(character: Character): Character {
  if (!character.archetypeAppliedName) return character;
  const skills = { ...character.skills };
  for (const sk of character.archetypeFeatureGrantedSkills) {
    revokeSkill(skills, sk, character, { except: "archetype" });
  }
  const abilities = applyAbilityBonusDiff(character.abilities, character.archetypeCapstoneBonus, emptyAbilities0());
  return {
    ...character,
    abilities,
    skills,
    archetypeAppliedName: "",
    archetypeTraitsText: "",
    archetypeFeatureChoiceSelections: {},
    archetypeFeatureGrantedSkills: [],
    archetypeCapstoneChoice: [],
    archetypeCapstoneBonus: emptyAbilities0(),
  };
}

export function applyArchetype(character: Character, archetypeEntry: ArchetypeEntry): Character {
  // Switching archetypes undoes the old one's skills, capstone bonus and feature choices first.
  const cleared =
    character.archetypeAppliedName && character.archetypeAppliedName !== archetypeEntry.name
      ? revertArchetype(character)
      : character;
  const base: Character = {
    ...cleared,
    archetype: archetypeEntry.name,
    archetypeAppliedName: archetypeEntry.name,
  };
  const next = resyncArchetypeFeatureGrantedSkills(base, archetypeEntry);
  next.archetypeTraitsText = buildArchetypeTraitsText(archetypeEntry, next);
  return recalcArchetypeCapstone(next, archetypeEntry);
}

export function recalcArchetypeForLevel(character: Character, archetypeEntry: ArchetypeEntry): Character {
  const next = { ...character, archetypeTraitsText: buildArchetypeTraitsText(archetypeEntry, character) };
  return recalcArchetypeCapstone(next, archetypeEntry);
}

function buildArchetypeTraitsText(archetypeEntry: ArchetypeEntry, character: Character): string {
  const level = Math.max(1, Math.min(20, character.level || 1));
  const lines: string[] = [];
  for (const feature of archetypeEntry.features) {
    if (feature.level > level) continue;
    let text = feature.text;
    const selections = character.archetypeFeatureChoiceSelections[feature.name];
    if (selections && feature.choices?.length) {
      const extras = feature.choices.map((choiceDef, i) => {
        const chosen = selections[i] ?? [];
        return chosen.length ? `${choiceDef.label}: ${chosen.join(", ")}` : `${choiceDef.label}: (unset)`;
      });
      text = `${text} [${extras.join("; ")}]`;
    }
    lines.push(`${feature.name} (${archetypeEntry.name} ${feature.level}). ${text}`);
  }
  return lines.join("\n\n");
}

// Preview text for an archetype's features unlocked up to (and including) the given level.
// Used both for the applied character's feature panel and the archetype choice dialog.
export function archetypeFeaturesText(archetypeEntry: ArchetypeEntry, level: number): string {
  const lines: string[] = [];
  for (const feature of archetypeEntry.features) {
    if (feature.level <= level) {
      lines.push(`${feature.name} (${archetypeEntry.name} ${feature.level}). ${feature.text}`);
    }
  }
  return lines.join("\n\n");
}

// Whether the character has just reached (or already passed) the class's archetype level
// without having chosen one yet — used to trigger the archetype choice popup.
export function pendingArchetypeChoice(character: Character, classEntry: ClassEntry): boolean {
  return (character.level || 1) >= classEntry.archetypeLevel && !character.archetypeAppliedName;
}

// --- Archetype feature choices (e.g. Silver Tongue's languages+skill, Gambler's Aptitude's skill) ---

// The next archetype feature (at or below current level) whose choices haven't been resolved yet.
export function pendingArchetypeFeatureChoice(
  character: Character,
  archetypeEntry: ArchetypeEntry
): ClassFeature | null {
  const level = Math.max(1, Math.min(20, character.level || 1));
  for (const feature of archetypeEntry.features) {
    if (feature.level > level) continue;
    if (!feature.choices || feature.choices.length === 0) continue;
    if (character.archetypeFeatureChoiceSelections[feature.name]) continue;
    return feature;
  }
  return null;
}

export function applyArchetypeFeatureChoice(
  character: Character,
  archetypeEntry: ArchetypeEntry,
  featureName: string,
  selections: string[][]
): Character {
  const next: Character = {
    ...character,
    archetypeFeatureChoiceSelections: {
      ...character.archetypeFeatureChoiceSelections,
      [featureName]: selections.map((arr) => arr.filter(Boolean)),
    },
  };
  const synced = resyncArchetypeFeatureGrantedSkills(next, archetypeEntry);
  return { ...synced, archetypeTraitsText: buildArchetypeTraitsText(archetypeEntry, synced) };
}

// Un-proficients the previously tracked archetype-feature skill grants, then re-proficients
// whatever archetypeFeatureChoiceSelections currently holds — same revert-then-reapply shape
// used for class sub-choices, kept in sync as selections are added/pruned across levels.
function resyncArchetypeFeatureGrantedSkills(character: Character, archetypeEntry: ArchetypeEntry): Character {
  const skills = { ...character.skills };
  for (const sk of character.archetypeFeatureGrantedSkills) {
    revokeSkill(skills, sk, character, { except: "archetype" });
  }
  const level = Math.max(1, Math.min(20, character.level || 1));
  const granted: SkillName[] = [];
  for (const feature of archetypeEntry.features) {
    if (feature.level <= level && feature.grantsSkills) {
      granted.push(...feature.grantsSkills);
    }
    const selections = character.archetypeFeatureChoiceSelections[feature.name];
    if (!selections) continue;
    feature.choices?.forEach((choiceDef, i) => {
      if (choiceDef.kind !== "skill" && choiceDef.kind !== "skillOrTool" && choiceDef.kind !== "skillOrLanguage") return;
      const chosen = selections[i] ?? [];
      chosen.forEach((val) => {
        if (isSkillName(val)) granted.push(val);
      });
    });
  }
  for (const sk of granted) {
    skills[sk] = { ...skills[sk], proficient: true };
  }
  return { ...character, skills, archetypeFeatureGrantedSkills: granted };
}

// Prunes selections for features whose level requirement is no longer met (e.g. leveling down),
// and resyncs the skills they grant. No-op if no archetype is applied.
export function recalcArchetypeFeatureChoices(character: Character, archetypeEntry: ArchetypeEntry | undefined): Character {
  if (!archetypeEntry) return character;
  const level = Math.max(1, Math.min(20, character.level || 1));
  const validNames = new Set(archetypeEntry.features.filter((f) => f.level <= level).map((f) => f.name));
  const selections: Record<string, string[][]> = {};
  for (const [name, sel] of Object.entries(character.archetypeFeatureChoiceSelections)) {
    if (validNames.has(name)) selections[name] = sel;
  }
  const synced = resyncArchetypeFeatureGrantedSkills(
    { ...character, archetypeFeatureChoiceSelections: selections },
    archetypeEntry
  );
  return { ...synced, archetypeTraitsText: buildArchetypeTraitsText(archetypeEntry, synced) };
}

export function grantedLanguagesFromArchetypeFeatures(character: Character, archetypeEntry: ArchetypeEntry | undefined): string[] {
  if (!archetypeEntry) return [];
  const out: string[] = [];
  for (const feature of archetypeEntry.features) {
    const selections = character.archetypeFeatureChoiceSelections[feature.name];
    if (!selections) continue;
    feature.choices?.forEach((choiceDef, i) => {
      if (choiceDef.kind === "language") {
        out.push(...(selections[i] ?? []));
      } else if (choiceDef.kind === "skillOrLanguage") {
        (selections[i] ?? []).forEach((val) => {
          if (!isSkillName(val)) out.push(val);
        });
      }
    });
  }
  return out;
}

export function grantedProficienciesFromArchetypeFeatures(character: Character, archetypeEntry: ArchetypeEntry | undefined): string[] {
  if (!archetypeEntry) return [];
  const level = Math.max(1, Math.min(20, character.level || 1));
  const out: string[] = [];
  for (const feature of archetypeEntry.features) {
    if (feature.level > level) continue;
    if (feature.grantsProficiency) out.push(feature.grantsProficiency);
    const selections = character.archetypeFeatureChoiceSelections[feature.name];
    if (!selections) continue;
    feature.choices?.forEach((choiceDef, i) => {
      if (choiceDef.kind === "skill" || choiceDef.kind === "language") return;
      const chosen = selections[i] ?? [];
      chosen.forEach((val) => {
        if (choiceDef.kind === "skillOrTool" && isSkillName(val)) return;
        if (choiceDef.kind === "skillOrLanguage") return;
        out.push(`${val} (${choiceDef.label})`);
      });
    });
  }
  return out;
}

// --- Ability Score Improvement engine ---

export function pendingAsiLevel(character: Character, classEntry: ClassEntry): number | null {
  const level = character.level || 1;
  for (const asiLevel of classEntry.asiLevels) {
    if (asiLevel <= level && !character.asiChoices[asiLevel]) {
      return asiLevel;
    }
  }
  return null;
}

export function applyAsi(character: Character, level: number, abilities: AbilityKey[]): Character {
  const bonus = { ...character.classAbilityBonus };
  const scores = { ...character.abilities };
  const amount = abilities.length === 1 ? 2 : 1;
  for (const a of abilities) {
    bonus[a] += amount;
    scores[a] += amount;
  }
  return {
    ...character,
    abilities: scores,
    classAbilityBonus: bonus,
    asiChoices: { ...character.asiChoices, [level]: abilities },
  };
}

// Takes the feat that was just added (last in `feats`) in place of the ASI at `level`.
export function markAsiFeat(character: Character, level: number): Character {
  const feat = character.feats[character.feats.length - 1];
  if (!feat) return character;
  return {
    ...character,
    asiChoices: { ...character.asiChoices, [level]: [] },
    asiFeatIds: { ...(character.asiFeatIds ?? {}), [level]: feat.id },
  };
}

// If this feat was taken instead of an ASI, frees that ASI so it can be chosen again.
export function releaseAsiFeat(character: Character, featId: string): Character {
  return classViews(character).reduce(
    (result, _, slot) => withSlot(result, slot, (v) => releaseAsiFeatInClass(v, featId)),
    character
  );
}

function releaseAsiFeatInClass(character: Character, featId: string): Character {
  const entry = Object.entries(character.asiFeatIds ?? {}).find(([, id]) => id === featId);
  if (!entry) return character;
  const level = Number(entry[0]);
  const asiChoices = { ...character.asiChoices };
  const asiFeatIds = { ...character.asiFeatIds };
  delete asiChoices[level];
  delete asiFeatIds[level];
  return { ...character, asiChoices, asiFeatIds };
}

export function revertAsisAboveLevel(character: Character, newLevel: number): Character {
  const toRevert = Object.keys(character.asiChoices)
    .map(Number)
    .filter((lvl) => lvl > newLevel);
  if (toRevert.length === 0) return character;

  // Feats taken instead of an ASI go first (removeFeat undoes their own bonuses).
  let result = character;
  for (const lvl of toRevert) {
    const featId = character.asiFeatIds?.[lvl];
    if (featId) result = releaseAsiFeat(removeFeat(result, featId), featId);
  }

  const bonus = { ...result.classAbilityBonus };
  const scores = { ...result.abilities };
  const asiChoices = { ...result.asiChoices };
  for (const lvl of toRevert) {
    const abilities = asiChoices[lvl] ?? [];
    const amount = abilities.length === 1 ? 2 : 1;
    for (const a of abilities) {
      bonus[a] -= amount;
      scores[a] -= amount;
    }
    delete asiChoices[lvl];
  }
  return { ...result, abilities: scores, classAbilityBonus: bonus, asiChoices };
}

export function emptyClassAbilityBonus() {
  return emptyAbilities0();
}

// --- Multiclassing ---

// Hit dice, Force/Tech points, level-granted saves and each class's text for a multiclassed
// character. `entries` lists the catalog entry of each class, in slot order.
export function recalcMulticlass(character: Character, entries: ClassEntry[]): Character {
  const level = Math.max(1, Math.min(20, character.level || 1));
  const views = classViews(character);
  const rows = views.map((v, i) => entries[i].levels[Math.max(1, Math.min(20, v.level)) - 1]);
  const { maxHpByLevel, currentMaxHp } = hpForLevel(character, level);

  // One hit dice pool per class, in slot order; spent dice stay spent.
  const before = hitDiceStatus(character.hitDiceTotal, character.hitDiceRemaining);
  const total = views.map((v, i) => ({ sides: entries[i].hitDie, count: v.level }));
  const unspent = total.map((p, i) => {
    const old = before[i]?.sides === p.sides ? before[i] : undefined;
    return { sides: p.sides, count: Math.max(0, p.count - (old ? old.total - old.left : 0)) };
  });

  // Points from every class add up; the ability modifier counts once.
  const points = (key: "forcePoints" | "techPoints", mod: number) => {
    const granted = rows.map((r) => r?.[key]).filter((n): n is number => n !== undefined);
    const current = character[key];
    if (granted.length === 0) return current;
    const max = granted.reduce((a, b) => a + b, 0) + mod;
    return { max, current: Math.max(0, Math.min(max, current.current + (max - current.max))) };
  };

  const savingThrows = { ...character.savingThrows };
  for (const view of views) {
    for (const key of view.classLevelSavingThrowsApplied) {
      if (!character.classSavingThrowsApplied.includes(key) && !character.feats.some((f) => f.savingThrowGranted === key)) {
        savingThrows[key] = false;
      }
    }
  }
  const levelSaves = [
    ...new Set([
      ...views.flatMap((v) => levelGrantedSavingThrows(v.classAppliedName, v.level)),
      ...archetypeSavingThrows(character),
    ]),
  ];
  for (const key of levelSaves) savingThrows[key] = true;

  let next: Character = {
    ...character,
    savingThrows,
    classLevelSavingThrowsApplied: levelSaves,
    extraClasses: character.extraClasses!.map((s) => ({ ...s, classLevelSavingThrowsApplied: [] })),
    hitDiceTotal: formatHitDicePools(total),
    hitDiceRemaining: formatHitDicePools(unspent),
    maxHp: currentMaxHp,
    maxHpByLevel,
    maxHpTrackedLevel: level,
    forcePoints: points("forcePoints", forcePointsAbilityBonus(character)),
    techPoints: points("techPoints", abilityModifier(character.abilities.int)),
  };
  next.currentHp = Math.min(next.currentHp, effectiveMaxHp(next));
  entries.forEach((entry, slot) => {
    next = withSlot(next, slot, (view) =>
      recalcClassCapstone({ ...view, classTraitsText: buildClassTraitsText(entry, view) }, entry)
    );
  });
  return next;
}

export interface NewClassSelections {
  skills: SkillName[];
  tool: string; // "" when the class grants no tool
}

// Takes 1st level in another class: no saving throws or starting gear.
export function addClass(
  character: Character,
  classEntry: ClassEntry,
  selections: NewClassSelections,
  hpGain: number
): Character {
  if (!character.classAppliedName || character.level >= 20) return character;
  if (classViews(character).some((v) => v.classAppliedName === classEntry.name)) return character;
  const skills = { ...character.skills };
  for (const sk of selections.skills) skills[sk] = { ...skills[sk], proficient: true };
  const slot = {
    ...blankClassSlot(),
    characterClass: classEntry.name,
    classAppliedName: classEntry.name,
    classGrantedSkills: selections.skills,
    classGrantedProficiencies: selections.tool ? [`${selections.tool} (Tool)`] : [],
  };
  const next = gainLevels({ ...character, skills, extraClasses: [...(character.extraClasses ?? []), slot] }, 1, hpGain);
  return recordHpRoll(next, classEntry.name, 1, hpGain);
}

// Moves the total level and Max HP together. A single-class character's old Max HP is remembered,
// so lowering the level puts it back.
function gainLevels(character: Character, levels: number, hp: number): Character {
  const level = character.level + levels;
  return {
    ...character,
    level,
    maxHp: Math.max(1, character.maxHp + hp),
    maxHpByLevel: isMulticlass(character) ? {} : { ...character.maxHpByLevel, [character.level]: character.maxHp },
    maxHpTrackedLevel: level,
  };
}

function recordHpRoll(character: Character, className: string, level: number, hp: number): Character {
  const others = (character.hpRolls ?? []).filter((r) => r.className !== className || r.level !== level);
  return { ...character, hpRolls: [...others, { className, level, hp }] };
}

// Takes back the hit points entered for a class's levels above `level`.
function dropHpRolls(character: Character, className: string, level: number): Character {
  const dropped = (character.hpRolls ?? []).filter((r) => r.className === className && r.level > level);
  if (!dropped.length) return character;
  return {
    ...character,
    maxHp: Math.max(1, character.maxHp - dropped.reduce((n, r) => n + r.hp, 0)),
    hpRolls: character.hpRolls!.filter((r) => !dropped.includes(r)),
  };
}

// One level up in a class the character already has; the roll is added to the Rolled HP total.
export function levelUp(character: Character, slot: number, hpGain: number): Character {
  const view = classViews(character)[slot];
  if (character.level >= 20 || !view) return character;
  const extraClasses = character.extraClasses?.map((s, i) => (i === slot - 1 ? { ...s, level: s.level + 1 } : s));
  const next = gainLevels({ ...character, extraClasses }, 1, hpGain);
  return recordHpRoll(next, view.classAppliedName, view.level + 1, hpGain);
}

// Corrects one class's level on a multiclassed character. Raising it this way adds no HP; lowering
// it takes back what was entered for those levels.
export function setClassLevel(character: Character, slot: number, wanted: number): Character {
  if (!isMulticlass(character)) return character;
  const view = classViews(character)[slot];
  if (!view) return character;
  const target = Math.max(1, Math.min(20 - (character.level - view.level), wanted));
  if (target === view.level) return character;
  const extraClasses = character.extraClasses!.map((s, i) => (i === slot - 1 ? { ...s, level: target } : s));
  const next = dropHpRolls(character, view.classAppliedName, target);
  return gainLevels({ ...next, extraClasses }, target - view.level, 0);
}

// Drops an extra class with everything it granted, its levels and their average HP. `entries` is in
// slot order.
export function removeClass(character: Character, slot: number, entries: ClassEntry[]): Character {
  const removed = character.extraClasses?.[slot - 1];
  if (!removed) return character;
  const entry = entries[slot];
  const remaining = entries.filter((_, i) => i !== slot);
  const casts = (key: "forcePoints" | "techPoints", e: ClassEntry) => e.levels.some((r) => r[key] !== undefined);
  // Drop this class's hit dice pool so the others keep their own spent dice.
  const dice = hitDiceStatus(character.hitDiceTotal, character.hitDiceRemaining).filter((_, i) => i !== slot);
  const reverted = dropHpRolls(withSlot(character, slot, revertClass), removed.classAppliedName, 0);
  const level = reverted.level - removed.level;
  const rest = reverted.extraClasses!.filter((_, i) => i !== slot - 1);
  let next: Character = {
    ...reverted,
    extraClasses: rest.length ? rest : undefined,
    level,
    hitDiceTotal: formatHitDicePools(dice.map((d) => ({ sides: d.sides, count: d.total }))),
    hitDiceRemaining: formatHitDicePools(dice.map((d) => ({ sides: d.sides, count: d.left }))),
    maxHpByLevel: {},
    maxHpTrackedLevel: level,
  };
  for (const key of ["forcePoints", "techPoints"] as const) {
    if (casts(key, entry) && !remaining.some((e) => casts(key, e))) next = { ...next, [key]: { current: 0, max: 0 } };
  }
  if (rest.length) return recalcMulticlass(next, remaining);
  const primary = remaining[0];
  return recalcClassForLevel(
    {
      ...next,
      hitDiceTotal: `${level}d${primary.hitDie}`,
      hitDiceRemaining: `${Math.min(level, dice[0]?.left ?? level)}d${primary.hitDie}`,
    },
    primary
  );
}
