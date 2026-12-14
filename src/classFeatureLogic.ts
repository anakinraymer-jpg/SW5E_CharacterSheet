import { restCrewRole } from "./crew";
import { refillItemCharges } from "./customItems";
import type {
  AbilityKey,
  Character,
  ClassResourceDef,
  ClassResourceState,
  ClassSubChoiceDef,
  ClassSubChoiceOption,
  ClassSubChoicePickDetail,
  SkillName,
  SkillState,
} from "./types";
import { isSkillName } from "./types";
import {
  CLASS_RESOURCES,
  CLASS_RESOURCES_BY_CLASS,
  CLASS_SUB_CHOICES_BY_CLASS,
  FIGHTING_STYLES,
  FIGHTING_MASTERIES,
  MONK_UNARMORED_MOVEMENT_BY_LEVEL,
} from "./data/classFeatureChoices";
import { FEATS_CATALOG } from "./data/feats";
import { PURSUIT_DISCOVERIES } from "./data/archetypeOptionLists";
import { restCompanion } from "./companionLogic";
import { abilityModifier, armorCatalogMatch } from "./utils";
import { revokeSkill } from "./grantOwnership";
import { effectiveTechPointMax, modSpeedSources } from "./modifications";
import { applicableArchetypeResources, archetypeResourceMaxBonus, hasArchetypeFeature } from "./archetypeEffects";
import { activeEffectSpeedSources } from "./activeEffects";
import { customSpeedSources } from "./customItems";
import { classViews, classViewOf } from "./multiclass";

const FEATS_BY_NAME = new Map(FEATS_CATALOG.map((f) => [f.name, f]));

const FIGHTING_STYLES_BY_NAME = new Map(FIGHTING_STYLES.map((s) => [s.name, s]));
const FIGHTING_MASTERIES_BY_NAME = new Map(FIGHTING_MASTERIES.map((m) => [m.name, m]));

function levelIndex(character: Character): number {
  return Math.max(1, Math.min(20, character.level || 1)) - 1;
}

// Maneuver-style prerequisite text is either "Proficiency in <Skill>" (hide the option unless the
// character has that skill proficiency) or "<Maneuver name> maneuver" / "<Maneuver name>
// (Improved) maneuver" (an Improved/Greater tier — hide unless the base tier is already known,
// and highlight+sort it to the top once it is). Every other prerequisite (casting ability,
// Companion, etc.) has no computed character state to check against, so it stays purely
// informational.
export function chainPrerequisiteName(prerequisite: string | undefined): string | null {
  if (!prerequisite) return null;
  const m = prerequisite.match(/^(.+) maneuver$/);
  return m ? m[1] : null;
}

export function skillPrerequisiteName(prerequisite: string | undefined): SkillName | null {
  if (!prerequisite) return null;
  const m = prerequisite.match(/^Proficiency in (.+)$/);
  return m && isSkillName(m[1]) ? m[1] : null;
}

// "9th level" or "12th level, Filling Meal": the level, and an earlier pick that must be known.
export function levelPrerequisite(prerequisite: string | undefined): { level: number; requires: string | null } | null {
  const m = prerequisite?.match(/^(\d+)(?:st|nd|rd|th) level(?:,\s*(.+))?$/);
  return m ? { level: Number(m[1]), requires: m[2] ?? null } : null;
}

export function isVisibleOption(
  option: ClassSubChoiceOption,
  knownNames: Set<string>,
  skills: Record<SkillName, SkillState>,
  level = 20
): boolean {
  const chainReq = chainPrerequisiteName(option.prerequisite);
  if (chainReq) return knownNames.has(chainReq);
  const skillReq = skillPrerequisiteName(option.prerequisite);
  if (skillReq) return skills[skillReq]?.proficient ?? false;
  const levelReq = levelPrerequisite(option.prerequisite);
  if (levelReq) return level >= levelReq.level && (!levelReq.requires || knownNames.has(levelReq.requires));
  return true;
}

// A def's count-by-level, plus any countBonusFrom bonus once its triggering option is picked
// (e.g. Fighter's Maneuver Strategist adds 2 to Maneuvers Known).
function subChoiceCountAt(character: Character, def: ClassSubChoiceDef, idx: number): number {
  let count = def.countByLevel[idx] ?? 0;
  if (def.countBonusFrom) {
    const { defKey, optionName, bonus } = def.countBonusFrom;
    if ((character.classSubChoicePicks[defKey] ?? []).includes(optionName)) count += bonus;
  }
  return count;
}

// A Scholar's pursuit adds its own discoveries to the Discoveries choice.
function withArchetypeOptions(character: Character, def: ClassSubChoiceDef): ClassSubChoiceDef {
  if (def.key !== "scholar-discoveries") return def;
  const pursuit = character.archetypeAppliedName.replace(/\s*\(Companion\)$/, "");
  const extra = PURSUIT_DISCOVERIES[pursuit];
  return extra ? { ...def, options: [...def.options, ...extra.map((o) => ({ ...o, group: pursuit }))] } : def;
}

export function applicableSubChoiceDefs(character: Character): ClassSubChoiceDef[] {
  return classViews(character).flatMap(subChoiceDefsForView);
}

function subChoiceDefsForView(character: Character): ClassSubChoiceDef[] {
  const defs = CLASS_SUB_CHOICES_BY_CLASS.get(character.classAppliedName) ?? [];
  return defs
    .filter((d) => !d.archetypeName || d.archetypeName === character.archetypeAppliedName)
    .map((d) => withArchetypeOptions(character, d));
}

// The level that counts for a def: its own class's.
function defIndex(character: Character, def: { className: string }): number {
  return levelIndex(classViewOf(character, def.className) ?? character);
}

// A class resource's max (before bonuses) and die size at that class's level.
export function resourceStats(character: Character, def: ClassResourceDef): { max: number; die: string | null | undefined } {
  const idx = defIndex(character, def);
  return { max: (def.maxByLevel[idx] ?? 0) + resourceMaxBonus(character, def.key), die: def.dieByLevel?.[idx] };
}

// Every option the character has picked across all applicable sub-choice defs (e.g. all chosen
// Berserker Instincts), used for generic effects like passiveBuffText/rageBuffText/speedBonus.
export function allChosenSubChoiceOptions(character: Character): ClassSubChoiceOption[] {
  const out: ClassSubChoiceOption[] = [];
  for (const def of applicableSubChoiceDefs(character)) {
    const chosen = character.classSubChoicePicks[def.key] ?? [];
    for (const name of chosen) {
      const option = def.options.find((o) => o.name === name);
      if (option) out.push(option);
    }
  }
  return out;
}

// Consular's Force Affinity "Bendu": both Wisdom and Charisma count instead of picking a side.
export function hasBenduAffinity(character: Character): boolean {
  return (
    classViewOf(character, "Consular") !== undefined &&
    allChosenSubChoiceOptions(character).some((o) => o.name === "Bendu")
  );
}

// Modifier added to maximum Force points: the chosen side's ability, or both (Bendu).
export function forcePointsAbilityBonus(character: Character): number {
  if (hasBenduAffinity(character)) {
    return abilityModifier(character.abilities.wis) + abilityModifier(character.abilities.cha);
  }
  return abilityModifier(character.abilities[character.forceCastingAbility]);
}

// Ability used for Force attack/save DC. Bendu has no single side, so the better of Wisdom/Charisma.
export function forceCastingAbilityKey(character: Character): "wis" | "cha" {
  if (hasBenduAffinity(character)) {
    return abilityModifier(character.abilities.cha) > abilityModifier(character.abilities.wis) ? "cha" : "wis";
  }
  return character.forceCastingAbility;
}

// True while a Monk keeps their Martial Arts/Unarmored Movement benefits: unarmored and
// shieldless, or (with Vow of the Sentry) in light/medium armor and still shieldless.
export function monkRetainsUnarmoredBenefits(character: Character): boolean {
  if (!classViewOf(character, "Monk")) return false;
  const equippedArmor = character.equipment
    .filter((i) => i.equipped)
    .map((i) => armorCatalogMatch(i.name))
    .filter((a): a is NonNullable<ReturnType<typeof armorCatalogMatch>> => Boolean(a));
  if (equippedArmor.some((a) => a.type === "Shield")) return false;
  const armor = equippedArmor.find((a) => a.type !== "Shield");
  if (!armor) return true;
  const hasVowOfSentry = allChosenSubChoiceOptions(character).some((o) => o.name === "Vow of the Sentry");
  return hasVowOfSentry && (armor.type === "Light" || armor.type === "Medium");
}

// The ability a Monk with Vow of the Focused has chosen to substitute for Wisdom/Charisma on
// monk class features (e.g. Unarmored Defense), or null if not applicable.
export function monkSubstituteAbility(character: Character): AbilityKey | null {
  for (const def of applicableSubChoiceDefs(character)) {
    const chosen = character.classSubChoicePicks[def.key] ?? [];
    const idx = chosen.indexOf("Vow of the Focused");
    if (idx === -1) continue;
    const detail = (character.classSubChoiceDetails[def.key] ?? [])[idx];
    if (detail?.substituteAbility) return detail.substituteAbility;
  }
  return null;
}

// Every source contributing to the character's effective walking speed bonus, for both the
// summed total (activeSpeedBonus) and a labeled breakdown (e.g. the Speed Base hover tooltip).
export function activeSpeedBonusSources(character: Character): { label: string; amount: number }[] {
  const sources: { label: string; amount: number }[] = [];
  for (const o of allChosenSubChoiceOptions(character)) {
    if (o.speedBonus) sources.push({ label: o.name, amount: o.speedBonus });
  }
  if (monkRetainsUnarmoredBenefits(character)) {
    const bonus = MONK_UNARMORED_MOVEMENT_BY_LEVEL[levelIndex(classViewOf(character, "Monk")!)] ?? 0;
    if (bonus > 0) sources.push({ label: "Unarmored Movement", amount: bonus });
  }
  for (const cf of character.feats) {
    const feat = FEATS_BY_NAME.get(cf.name);
    if (feat?.speedBonus) sources.push({ label: feat.name, amount: feat.speedBonus });
  }
  sources.push(...modSpeedSources(character));
  sources.push(...customSpeedSources(character));
  sources.push(...activeEffectSpeedSources(character, sources.reduce((sum, s) => sum + s.amount, 0)));
  return sources;
}

// Archetype features granting "+3 max HP at the level gained, +1 more per level thereafter" —
// since both are gained at level 3, that formula always simplifies to exactly character.level.
const HP_BONUS_ARCHETYPES: Record<string, { level: number; label: string }> = {
  "Path of Iron": { level: 3, label: "Physical Conditioning" },
  "Way of Endurance": { level: 3, label: "Upheld by the Force" },
};

// Every source contributing to the character's effective Max HP bonus, shown as a non-destructive
// "Effective Max HP" overlay (the Max HP field itself stays freely player-editable, since it's
// normally hand-tracked from rolled Hit Dice). Mirrors activeSpeedBonusSources' shape/pattern.
export function activeHpBonusSources(character: Character): { label: string; amount: number }[] {
  const sources: { label: string; amount: number }[] = [];
  const level = Math.max(1, Math.min(20, character.level || 1));
  // Every character gains their Constitution modifier in extra HP per level; the Max HP field itself
  // holds only the hit-die portion (max die at level 1, then whatever the player rolls/takes).
  const conMod = abilityModifier(character.abilities.con);
  if (conMod !== 0) {
    sources.push({ label: `Constitution modifier (${conMod >= 0 ? "+" : ""}${conMod}) × level ${level}`, amount: conMod * level });
  }
  if (character.speciesHpBonus) {
    sources.push({ label: character.speciesHpBonus.sourceLabel, amount: character.speciesHpBonus.perLevel * level });
  }
  for (const [archetype, hp] of Object.entries(HP_BONUS_ARCHETYPES)) {
    const view = classViews(character).find((v) => hasArchetypeFeature(v, archetype, hp.level));
    if (view) sources.push({ label: hp.label, amount: view.level });
  }
  for (const cf of character.feats) {
    const feat = FEATS_BY_NAME.get(cf.name);
    if (feat?.hpBonusPerLevel) sources.push({ label: feat.name, amount: feat.hpBonusPerLevel * level });
  }
  for (const view of classViews(character)) {
    for (const o of allChosenSubChoiceOptions(view)) {
      if (o.hpBonusPerLevel) sources.push({ label: o.name, amount: o.hpBonusPerLevel * view.level });
    }
  }
  return sources;
}

// Max HP including every automatic bonus (Con × level, Toughness, Durable, ...), never below 0.
export function effectiveMaxHp(character: Character): number {
  const bonus = activeHpBonusSources(character).reduce((sum, s) => sum + s.amount, 0);
  return Math.max(0, character.maxHp + bonus);
}

const CLASS_RESOURCES_BY_KEY = new Map(CLASS_RESOURCES.map((def) => [def.key, def]));

// A short rest refreshes everything marked "Short Rest" (class resource pools, and Combat Features'
// Used boxes), refills Tech points and ends a Berserker's rage. A long rest includes all of that,
// plus everything marked "Long Rest", full HP, cleared temp HP and death saves, and full Force points.
export function applyRest(character: Character, kind: "short" | "long"): Character {
  const refreshes = kind === "long" ? ["Short Rest", "Long Rest"] : ["Short Rest"];
  const classResources = character.classResources.map((r) => {
    const def = CLASS_RESOURCES_BY_KEY.get(r.key);
    return def && refreshes.includes(def.refresh) ? { ...r, current: r.max } : r;
  });
  const combatFeatures = character.combatFeatures.map((f) =>
    refreshes.includes(f.refresh) ? { ...f, used: false } : f
  );

  const crew = restCrewRole(character, kind);
  if (crew) character = { ...character, deployments: crew };

  if (kind === "short") {
    const techPoints = { ...character.techPoints, current: effectiveTechPointMax({ ...character, classResources }) };
    return restCompanion({ ...character, classResources, combatFeatures, techPoints, itemUsesSpent: refillItemCharges(character, "short"), isRaging: false, activeEffects: [], concentratingOn: "" }, "short");
  }

  return restCompanion(
    {
      ...character,
      classResources,
      combatFeatures,
      isRaging: false,
      activeEffects: [],
      concentratingOn: "",
      modRestChanges: { added: [], removed: [] },
      itemUsesSpent: refillItemCharges(character, "long"),
      currentHp: effectiveMaxHp(character),
      tempHp: 0,
      hitDiceRemaining: character.hitDiceTotal,
      deathSaves: { successes: 0, failures: 0 },
      forcePoints: { ...character.forcePoints, current: character.forcePoints.max },
      // Unstable Engineering's override penalty ends with this rest, so it's left out of the refill.
      techPoints: { ...character.techPoints, current: effectiveTechPointMax({ ...character, classResources }) },
    },
    "long"
  );
}

export function activeSpeedBonus(character: Character): number {
  return activeSpeedBonusSources(character).reduce((sum, s) => sum + s.amount, 0);
}

// Classes granting multiple attacks per Attack action, and the level each tier kicks in.
// Casting classes (Consular, Engineer, Operative, Scholar) don't get Extra Attack in SW5E.
const EXTRA_ATTACK_TIERS: Record<string, { level: number; attacks: number; label: string }[]> = {
  Berserker: [{ level: 5, attacks: 2, label: "Extra Attack" }],
  Fighter: [
    { level: 5, attacks: 2, label: "Extra Attack" },
    { level: 11, attacks: 3, label: "Greater Extra Attack" },
    { level: 20, attacks: 4, label: "Master of Combat" },
  ],
  Guardian: [{ level: 5, attacks: 2, label: "Extra Attack" }],
  Monk: [{ level: 5, attacks: 2, label: "Extra Attack" }],
  Scout: [{ level: 5, attacks: 2, label: "Extra Attack" }],
  Sentinel: [{ level: 5, attacks: 2, label: "Extra Attack" }],
};

// The highest Extra-Attack tier the character currently qualifies for, or null if none (attacks = 1, the default, isn't worth showing).
export function extraAttackInfo(character: Character): { attacks: number; label: string } | null {
  // Extra Attack from two classes doesn't add up: the better of the two counts.
  let best: { level: number; attacks: number; label: string } | null = null;
  for (const view of classViews(character)) {
    for (const tier of EXTRA_ATTACK_TIERS[view.classAppliedName] ?? []) {
      if (view.level >= tier.level && (!best || tier.attacks > best.attacks)) best = tier;
    }
  }
  return best;
}

export function activeCarryingCapacityMultiplier(character: Character): number {
  return allChosenSubChoiceOptions(character).reduce((mult, o) => mult * (o.carryingCapacityMultiplier ?? 1), 1);
}

export function activeTravelPaceMultiplier(character: Character): number {
  return allChosenSubChoiceOptions(character).reduce((mult, o) => mult * (o.travelPaceMultiplier ?? 1), 1);
}

// The stored damage-type pick(s) for a specific sub-choice option (e.g. Dewback's Instinct),
// found by scanning classSubChoiceDetails at the same index as the matching pick.
export function chosenDamageTypesFor(character: Character, optionName: string): string[] {
  for (const def of applicableSubChoiceDefs(character)) {
    const chosen = character.classSubChoicePicks[def.key] ?? [];
    const idx = chosen.indexOf(optionName);
    if (idx === -1) continue;
    const detail = (character.classSubChoiceDetails[def.key] ?? [])[idx];
    if (detail?.damageTypes) return detail.damageTypes;
  }
  return [];
}

// Class resources filtered to those the character currently qualifies for — either unconditional,
// or gated behind a specific sub-choice pick (e.g. Fyrnock's Leap only once that instinct is chosen).
// Archetype features with limited uses (archetypeEffects.ts) are appended once their level is reached.
export function applicableClassResources(character: Character): ClassResourceDef[] {
  return classViews(character).flatMap(classResourcesForView);
}

function classResourcesForView(character: Character): ClassResourceDef[] {
  const defs = CLASS_RESOURCES_BY_CLASS.get(character.classAppliedName) ?? [];
  const classDefs = defs.filter((def) => {
    if (def.archetypeName && def.archetypeName !== character.archetypeAppliedName) return false;
    if (!def.requiresSubChoicePick) return true;
    const { defKey, optionName } = def.requiresSubChoicePick;
    return (character.classSubChoicePicks[defKey] ?? []).includes(optionName);
  });
  return [...classDefs, ...applicableArchetypeResources(character)];
}

export function grantedProficienciesFromSubChoices(character: Character): string[] {
  const out: string[] = [];
  for (const def of applicableSubChoiceDefs(character)) {
    const chosen = character.classSubChoicePicks[def.key] ?? [];
    for (const name of chosen) {
      const option = def.options.find((o) => o.name === name);
      if (option?.grantsProficiency) out.push(option.grantsProficiency);
    }
    for (const detail of character.classSubChoiceDetails[def.key] ?? []) {
      for (const tool of detail.tools ?? []) out.push(tool);
      for (const weapon of detail.weapons ?? []) out.push(weapon);
      if (detail.fightingStyle) {
        const granted = FIGHTING_STYLES_BY_NAME.get(detail.fightingStyle)?.grantsProficiency;
        if (granted) out.push(granted);
      }
      if (detail.fightingMastery) {
        const granted = FIGHTING_MASTERIES_BY_NAME.get(detail.fightingMastery)?.grantsProficiency;
        if (granted) out.push(granted);
      }
    }
  }
  return out;
}

export function grantedLanguagesFromSubChoices(character: Character): string[] {
  const out: string[] = [];
  for (const detailsArr of Object.values(character.classSubChoiceDetails)) {
    for (const detail of detailsArr) out.push(...(detail.languages ?? []));
  }
  return out;
}

// Un-proficients the previously tracked sub-choice skill grants, then re-proficients whatever
// classSubChoiceDetails currently holds — same revert-then-reapply shape used for
// species/class/background, kept in sync here since picks/details grow and shrink over levels.
function resyncSubChoiceGrantedSkills(character: Character): Character {
  const skills = { ...character.skills };
  for (const sk of character.classSubChoiceGrantedSkills) {
    revokeSkill(skills, sk, character, { except: "subChoice" });
  }
  const granted: SkillName[] = [];
  for (const detailsArr of Object.values(character.classSubChoiceDetails)) {
    for (const detail of detailsArr) {
      if (detail.skill) granted.push(detail.skill);
    }
  }
  for (const sk of granted) {
    skills[sk] = { ...skills[sk], proficient: true };
  }
  return { ...character, skills, classSubChoiceGrantedSkills: granted };
}

// Rebuilds classResources from scratch for the character's current class, dropping resources
// from a previous class. When a resource's max grows (leveling up), current grows by the same
// delta (newly available uses start unspent); when max shrinks, current is clamped down.
// Monk's Vow of Serenity adds half the character's Wisdom/Charisma modifier (min +1) to their
// maximum focus points — a formula-based bonus, unlike the flat countBonusFrom mechanism, so it's
// special-cased here rather than added as a new generic ClassResourceDef field for one resource.
export function resourceMaxBonus(character: Character, defKey: string): number {
  if (defKey.startsWith("arch-")) return archetypeResourceMaxBonus(character, defKey);
  if (defKey !== "monk-focus-points") return 0;
  if (!allChosenSubChoiceOptions(character).some((o) => o.name === "Vow of Serenity")) return 0;
  const mod = abilityModifier(character.abilities[character.monkUnarmoredDefenseAbility]);
  return Math.max(1, Math.floor(mod / 2));
}

export function recalcClassResources(character: Character): Character {
  const defs = applicableClassResources(character);
  const existingByKey = new Map(character.classResources.map((r) => [r.key, r]));
  const next: ClassResourceState[] = defs.map((def) => {
    const { max } = resourceStats(character, def);
    const existing = existingByKey.get(def.key);
    if (!existing) return { key: def.key, current: max, max };
    const delta = max - existing.max;
    const current = Math.max(0, Math.min(max, existing.current + delta));
    return { key: def.key, current, max };
  });
  return { ...character, classResources: next };
}

// Truncates classSubChoicePicks (and the parallel classSubChoiceDetails) to the current level's
// allowed count per def, and drops picks belonging to a def that no longer applies (e.g. after
// a class change).
export function recalcClassSubChoices(character: Character): Character {
  const defs = applicableSubChoiceDefs(character);
  const validKeys = new Set(defs.map((d) => d.key));
  const picks: Record<string, string[]> = {};
  const details: Record<string, ClassSubChoicePickDetail[]> = {};
  for (const [key, chosen] of Object.entries(character.classSubChoicePicks)) {
    if (validKeys.has(key)) picks[key] = chosen;
  }
  for (const [key, detailsArr] of Object.entries(character.classSubChoiceDetails)) {
    if (validKeys.has(key)) details[key] = detailsArr;
  }
  for (const def of defs) {
    const max = subChoiceCountAt(character, def, defIndex(character, def));
    // Drop picks the def no longer offers (a previous pursuit's discoveries), keeping details aligned.
    const offered = new Set(def.options.map((o) => o.name));
    const kept = (picks[def.key] ?? []).map((name, i) => ({ name, detail: (details[def.key] ?? [])[i] })).filter((p) => offered.has(p.name));
    if (picks[def.key] && kept.length !== picks[def.key].length) {
      picks[def.key] = kept.map((p) => p.name);
      details[def.key] = kept.map((p) => p.detail ?? {});
    }
    const chosen = picks[def.key] ?? [];
    if (chosen.length > max) {
      picks[def.key] = chosen.slice(0, max);
      details[def.key] = (details[def.key] ?? []).slice(0, max);
    }
  }
  return resyncSubChoiceGrantedSkills({ ...character, classSubChoicePicks: picks, classSubChoiceDetails: details });
}

// The next sub-choice def (if any) that has fewer picks than the current level allows.
export function pendingSubChoice(character: Character): { def: ClassSubChoiceDef; needed: number } | null {
  const defs = applicableSubChoiceDefs(character);
  for (const def of defs) {
    if (def.managedInPanel) continue;
    const max = subChoiceCountAt(character, def, defIndex(character, def));
    const have = (character.classSubChoicePicks[def.key] ?? []).length;
    if (have < max) return { def, needed: max - have };
  }
  return null;
}

export function applySubChoicePicks(
  character: Character,
  defKey: string,
  newPicks: string[],
  newDetails: ClassSubChoicePickDetail[]
): Character {
  const existingPicks = character.classSubChoicePicks[defKey] ?? [];
  const existingDetails = character.classSubChoiceDetails[defKey] ?? [];
  return resyncSubChoiceGrantedSkills({
    ...character,
    classSubChoicePicks: { ...character.classSubChoicePicks, [defKey]: [...existingPicks, ...newPicks] },
    classSubChoiceDetails: { ...character.classSubChoiceDetails, [defKey]: [...existingDetails, ...newDetails] },
  });
}

export function updateClassResource(character: Character, key: string, current: number): Character {
  return {
    ...character,
    classResources: character.classResources.map((r) => (r.key === key ? { ...r, current } : r)),
  };
}

// The character's maneuvers def (e.g. "fighter-maneuvers"), if any applicable chosen sub-choice
// option grants the ability to swap a known maneuver (e.g. Fighter's Maneuver Strategist).
export function maneuverSwapDef(character: Character): ClassSubChoiceDef | null {
  const hasSwapPerk = allChosenSubChoiceOptions(character).some((o) => o.allowsManeuverSwap);
  if (!hasSwapPerk) return null;
  return applicableSubChoiceDefs(character).find((d) => d.key.endsWith("-maneuvers")) ?? null;
}

// Replaces one already-known pick (by index) within a sub-choice def with a different option,
// clearing any stored detail for that slot (maneuvers never need one).
export function swapSubChoicePick(character: Character, defKey: string, index: number, newName: string): Character {
  const picks = [...(character.classSubChoicePicks[defKey] ?? [])];
  const details = [...(character.classSubChoiceDetails[defKey] ?? [])];
  if (index < 0 || index >= picks.length) return character;
  picks[index] = newName;
  details[index] = {};
  return resyncSubChoiceGrantedSkills({
    ...character,
    classSubChoicePicks: { ...character.classSubChoicePicks, [defKey]: picks },
    classSubChoiceDetails: { ...character.classSubChoiceDetails, [defKey]: details },
  });
}
