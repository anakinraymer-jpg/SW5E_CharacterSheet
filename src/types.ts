import type { CrewRole } from "./crew";
import type { Starship } from "./starship";
export type AbilityKey = "str" | "dex" | "con" | "int" | "wis" | "cha";

export interface AbilityScores {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export interface SkillState {
  proficient: boolean;
  expertise: boolean;
}

export type SkillName =
  | "Athletics"
  | "Acrobatics"
  | "Sleight of Hand"
  | "Stealth"
  | "Lore"
  | "Piloting"
  | "Investigation"
  | "Nature"
  | "Technology"
  | "Animal Handling"
  | "Insight"
  | "Medicine"
  | "Perception"
  | "Survival"
  | "Deception"
  | "Intimidation"
  | "Performance"
  | "Persuasion";

export type PowerAlignment = "Light" | "Dark" | "Universal";

export type SpeciesChoiceKind =
  | "skill"
  | "language"
  | "instrument"
  | "tool"
  | "kit"
  | "weapon"
  | "other"
  | "skillOrTool" // a single pick that may be either a skill or a tool (e.g. Practiced)
  | "skillOrLanguage"; // a single pick that may be either a skill or a language (e.g. Bonus Proficiency)

export interface SpeciesTraitChoice {
  kind: SpeciesChoiceKind;
  label: string;
  count: number;
  options: string[];
}

export interface SpeciesTrait {
  name: string;
  text: string;
  grantsSkills?: SkillName[];
  grantsProficiency?: string; // fixed non-skill proficiency this trait grants (armor/weapon/tool)
  grantsCreditsMultiplier?: number; // e.g. Wealthy: bonus credits = level * proficiency bonus * this multiplier
  grantsVision?: string; // display text auto-filled into Combat's Vision field (e.g. "Darkvision 60 ft."), non-destructively — see applySpecies
  naturalArmor?: { base: number; addDex?: boolean; allowLightArmor?: boolean; allowAnyArmor?: boolean }; // e.g. Wookiee's Hide: "AC is 13 + Dex modifier while unarmored or wearing light armor" — addDex/allowLightArmor default true; allowAnyArmor for the rare case (Colicoid) that gets no benefit from armor of any kind, so natural armor always wins
  naturalWeapon?: { damage: string; damageType: string; finesse?: boolean }; // e.g. Wookiee's Claws: "unarmed strikes deal 1d4 kinetic damage" — replaces the flat 1-point Unarmed Strike catalog damage
  speeds?: { climb?: number | "walking"; swim?: number | "walking"; fly?: number | "walking" }; // extra movement modes beyond the base walking speed; "walking" for e.g. Toydarian's Flight ("equal to your walking speed")
  grantsResistance?: string; // display text auto-filled into Combat's Advantages/Resistances/Immunities field (e.g. "Resistance to poison damage."), non-destructively — see applySpecies
  hpBonusPerLevel?: number; // e.g. Gamorrean/Zabrak Toughness: "+1 max HP, and again every level" — total bonus = this * character.level, shown as an "Effective Max HP" overlay (Max HP itself stays player-editable)
  choices?: SpeciesTraitChoice[];
}

export interface SpeciesNaturalArmor {
  base: number;
  addDex: boolean;
  allowLightArmor: boolean;
  allowAnyArmor: boolean;
  sourceLabel: string; // e.g. "Wookiee Hide", shown in the Defense breakdown tooltip
}

export interface SpeciesNaturalWeapon {
  damage: string;
  damageType: string;
  finesse: boolean;
  sourceLabel: string; // e.g. "Wookiee Claws", shown in the Unarmed Strike hover breakdown
}

export interface SpeciesHpBonus {
  perLevel: number;
  sourceLabel: string; // e.g. "Gamorrean Toughness", shown in the Max HP hover breakdown
}

export interface AbilityChoiceIncrease {
  amount: number;
  count: number;
  options: AbilityKey[];
}

export interface AbilityIncrease {
  fixed: Partial<Record<AbilityKey, number>>;
  choices: AbilityChoiceIncrease[];
  humanVariant?: boolean;
}

export interface SpeciesEntry {
  name: string;
  size: string;
  speed: number;
  abilityIncrease: AbilityIncrease;
  knownLanguages: string[];
  languageChoice?: { count: number; options?: string[] };
  traits: SpeciesTrait[];
}

export interface SpeciesSelections {
  abilityChoices: AbilityKey[][]; // one array of chosen abilities per AbilityChoiceIncrease
  humanFixedTwo?: AbilityKey; // Human variant A: the +2 ability
  humanFixedOnes?: AbilityKey[]; // Human variant A: the two +1 abilities
  humanFourOnes?: AbilityKey[]; // Human variant B: four +1 abilities
  languageChoice: string[];
  traitChoices: Record<string, string[][]>; // trait name -> per-choice selected options
}

export interface ClassLevelRow {
  level: number;
  features: string; // raw "Features" column text, "-" if none
  forcePoints?: number;
  techPoints?: number;
  extra?: string; // other per-level resource columns, formatted for display
}

// A single "slot" of a level-based ability score increase (e.g. a class/archetype capstone like
// Monk's Perfect Self or Guardian's "Master of X" forms). `options.length === 1` means the ability
// is fixed (no player choice); more than one means the player picks which of these gets the bonus.
export interface AbilityScoreIncreaseGrant {
  amount: number;
  options: AbilityKey[];
}

export interface ClassFeature {
  name: string;
  level: number;
  text: string;
  grantsProficiency?: string; // fixed proficiency this feature grants once its level is reached
  grantsSkills?: SkillName[]; // fixed skill proficiencies this feature grants once its level is reached
  choices?: SpeciesTraitChoice[]; // reused choice structure (skill/language/tool/weapon picks)
  abilityScoreIncrease?: AbilityScoreIncreaseGrant[]; // one-time permanent ability score increase(s) once this level is reached (e.g. capstone features)
}

export interface ClassEntry {
  name: string;
  hitDie: number;
  primaryAbility: string;
  savingThrows: [AbilityKey, AbilityKey];
  armorProficiency: string;
  weaponProficiency: string;
  armorProficiencies: string[];
  weaponProficiencies: { label: string; note?: string }[];
  toolProficiency: string;
  fixedToolProficiencies: string[];
  toolChoices: SpeciesTraitChoice[];
  skillChoice: { count: number; options: string[] };
  equipmentText: string[];
  equipmentGrants: Record<string, EquipmentPart[]>; // keyed by the exact parseEquipmentOptions() branch string (or full line text for unlettered lines)
  startingFunds: string;
  archetypeLevel: number;
  archetypeNames: string[];
  asiLevels: number[];
  levels: ClassLevelRow[];
  features: ClassFeature[];
}

export interface BackgroundSkillChoice {
  count: number;
  options: SkillName[];
}

export interface BackgroundLanguageGrant {
  fixed: string[];
  choiceCount: number;
}

export interface BackgroundEntry {
  name: string;
  skillChoice: BackgroundSkillChoice;
  toolProficienciesText: string;
  fixedToolProficiencies: string[];
  toolChoices: SpeciesTraitChoice[];
  languages: BackgroundLanguageGrant;
  equipmentText: string;
  equipmentGrants: EquipmentPart[];
  startingCredits: number;
  featureName: string;
  featureText: string;
}

export interface BackgroundSelections {
  skillChoice: string[];
  languageChoice: string[];
  toolChoice: string[][];
  feat?: string; // picked from the background's feat table; added after the background applies
}

export interface ArchetypeEntry {
  name: string;
  className: string;
  features: ClassFeature[];
}

export interface ClassSelections {
  skillChoice: string[];
  toolChoice: string[][];
  equipmentChoice: string[];
  equipmentItemChoices: string[][]; // indexed [lineIndex][partIndex], one entry per EquipmentPart with choiceLabel in that line's equipmentGrants
  useStartingFunds: boolean;
  rolledFunds: number;
}

export type ClassResourceRefresh = "Short Rest" | "Long Rest";

export interface ClassResourceDef {
  key: string;
  label: string;
  className: string;
  refresh: ClassResourceRefresh;
  maxByLevel: number[]; // length 20, index 0 = level 1
  dieByLevel?: (string | null)[]; // parallel die-size text, e.g. "d4"
  requiresSubChoicePick?: { defKey: string; optionName: string }; // only shown once this specific sub-choice option is picked (e.g. Fyrnock's Instinct)
  archetypeName?: string; // when set, only applies if character.archetypeAppliedName matches
}

export interface ClassResourceState {
  key: string;
  current: number;
  max: number;
}

export interface ClassSubChoiceOption {
  name: string;
  text: string;
  prerequisite?: string;
  grantsProficiency?: string; // fixed proficiency this option grants (e.g. "Medium armor"), if any
  languageChoiceCount?: number; // e.g. Scholar's Ambassador discovery: pick this many languages
  skillChoice?: boolean; // grants one skill of the player's choice (e.g. Monk's Vow of the Open Mind)
  skillOrToolFork?: boolean; // "a skill and a tool, or two tools" pattern (Learner's Exploit, etc.)
  weaponChoiceCount?: number; // e.g. Operative's Weaponmaster's Exploit: pick this many weapons
  fightingStyleChoice?: boolean; // nested pick of one FIGHTING_STYLES option (e.g. Berserker's Fighter's Instinct)
  fightingMasteryChoice?: boolean; // nested pick of one FIGHTING_MASTERIES option (e.g. Fighter's Mastery Strategist)
  lightsaberFormChoiceCount?: number; // e.g. Formfighting Style/Mastery: learn this many LIGHTSABER_FORMS
  repeatable?: boolean; // option text explicitly allows choosing it again for a fresh grant
  damageTypeChoiceCount?: number; // e.g. Dewback's Instinct: pick this many damage types for its resistance
  rageBuffText?: string; // shown as a chip only while raging (e.g. Berserker Instinct effects that require raging)
  passiveBuffText?: string; // shown as a chip whenever this option is picked, regardless of raging
  speedBonus?: number; // flat bonus to walking speed while this option is picked (e.g. Predator's Instinct)
  carryingCapacityMultiplier?: number; // multiplies carrying-capacity figures (e.g. Bantha's Instinct)
  travelPaceMultiplier?: number; // multiplies travel-pace speeds (e.g. Blurrg's Instinct)
  actionChoiceCount?: number; // e.g. Fighter's Cunning Strategist: pick this many actions usable as a bonus action
  allowsManeuverSwap?: boolean; // e.g. Fighter's Maneuver Strategist: lets the player swap a known maneuver for another
  abilitySubstituteOptions?: AbilityKey[]; // e.g. Monk's Vow of the Focused: pick one of these to replace Wis/Cha on monk features
  hpBonusPerLevel?: number; // max HP bonus × character level while picked (e.g. Geneticist's Mutagenic Hardiness)
  group?: string; // where the option comes from when a def mixes lists (e.g. "Archaeologist Pursuit" discoveries)
}

export interface ClassSubChoiceDef {
  key: string;
  label: string;
  className: string;
  archetypeName?: string; // when set, only applies if character.archetypeAppliedName matches
  countByLevel: number[]; // length 20, index 0 = level 1
  options: ClassSubChoiceOption[];
  // Adds `bonus` to this def's effective count-by-level once `optionName` has been picked under
  // `defKey` (e.g. Fighter's Maneuver Strategist grants 2 extra known maneuvers).
  countBonusFrom?: { defKey: string; optionName: string; bonus: number };
  // Picked from its own panel instead of the level-up prompt (Engineer modifications: slots can be left
  // empty, and filling past your proficiency bonus costs tech points).
  managedInPanel?: boolean;
}

// Player-chosen detail for one entry of classSubChoicePicks[key], at the same array index.
// Empty ({}) for picks that don't need any further detail.
export interface ClassSubChoicePickDetail {
  languages?: string[];
  skill?: SkillName;
  tools?: string[];
  weapons?: string[];
  fightingStyle?: string;
  fightingMastery?: string;
  lightsaberForms?: string[];
  damageTypes?: string[];
  actions?: string[];
  substituteAbility?: AbilityKey;
  modItemId?: string; // Engineer modification: which modified item (Weapon/EquipmentItem id) it's installed on
}

export interface FeatEntry {
  name: string;
  prerequisite: string | null;
  text: string;
  abilityOptions: AbilityKey[]; // [] = no ASI; 1 = fixed auto +1; 2+ = player picks one of these for +1
  grantsSkill?: SkillName; // fixed skill proficiency (upgrades to expertise if already proficient)
  grantsSavingThrow?: AbilityKey; // fixed saving throw proficiency (e.g. Titan's Power)
  grantsSavingThrowForAbilityChoice?: boolean; // Resilient: proficiency in the saving throw of the chosen ability
  grantsProficiency?: string; // fixed non-skill proficiency (armor/weapon/tool), if any (e.g. Weapon Expert)
  speedBonus?: number; // flat bonus to walking speed while this feat is known (e.g. Mobile, Tiny Terror)
  hpBonusPerLevel?: number; // e.g. Durable: "+2x level" total bonus (2x level when taken, +2/level after — always equals 2*current level), shown as an "Effective Max HP" overlay
  grantsResistance?: string; // display text non-destructively appended to Combat's Advantages/Resistances/Immunities field when this feat is added, and removed again if the feat is removed — see addFeat/removeFeat
  choices?: SpeciesTraitChoice[]; // reused choice structure (tool/instrument/kit/skill/other picks)
}

export interface CharacterFeat {
  id: string;
  name: string;
  abilityChosen: AbilityKey[]; // 0 or 1 entries: the ability that got +1 for this feat instance
  skillProficiencyGranted?: SkillName;
  skillExpertiseGranted?: SkillName;
  savingThrowGranted?: AbilityKey;
  choiceSkillsGranted?: SkillName[]; // skills this feat's choices newly made proficient (not ones already held)
  choiceSelections: string[][]; // per feat.choices index -> selected options
}

export interface Power {
  id: string;
  name: string;
  level: number; // 0 = at-will, 1-9
  type: "Force" | "Tech";
  alignment: PowerAlignment;
  castingTime: string;
  range: string;
  duration: string;
  description: string;
  prepared: boolean;
}

// One concrete grant produced by resolving a class/background equipmentText branch into real inventory.
export interface EquipmentPart {
  quantity?: number; // default 1
  item?: string; // exact catalog name (WEAPON_CATALOG / ARMOR_CATALOG / GEAR_CATALOG)
  choiceLabel?: string; // present => player must pick one of choiceOptions via a nested select
  choiceOptions?: string[]; // concrete catalog names offered for the choiceLabel select
  proficientTool?: boolean; // resolve to one of the entry's own already-chosen toolChoice selections
  proficientToolChoiceIndex?: number; // which toolChoices[] def to read from; default 0
  proficientToolPickIndex?: number; // which pick within that def's selections; default 0
  freeText?: string; // literal display name when no catalog entry exists (e.g. a named starting pack)
}

export type ItemLocation = "Donned" | "Backpack" | "Pouch" | "Storage";

// Crafting (see crafting.ts). Tool proficiency itself comes from the rest of the sheet; this only holds
// what the Crafting section adds: tool expertise, known blueprints, extra tools, and items in progress.
export interface CraftingToolState {
  expertise: boolean;
  blueprints: string[]; // enhanced item names
}

export interface CraftingProject {
  id: string;
  name: string;
  tool: string;
  kind: "weapon" | "armor" | "gear" | "enhanced" | "custom"; // where the finished item goes and what it looks up
  enhanced: boolean;
  rarity: string; // enhanced items only
  value: number; // credits; set by the GM for enhanced items
  weight: number;
  workers: number;
  daysWorked: number;
  rareMaterial: boolean; // enhanced items: the rare material has been found
  checkTotal: number | null; // Intelligence check with the tool
  d100: number | null;
}

export interface CraftingState {
  tools: Record<string, CraftingToolState>;
  addedTools: string[]; // tools added by hand in the Crafting section
  projects: CraftingProject[];
}

export type CustomItemKind = "weapon" | "armor" | "shield" | "gear";

// A homebrew item (see customItems.ts). Bonuses count only while the item is equipped, except a
// weapon's own attack/damage bonus.
// An ability an item grants: passive ones are always on while it is equipped, activated ones get a
// toggle in Class Features' Stances box. The numbers are optional.
export interface CustomItemAbility {
  id: string;
  name: string;
  text: string;
  active: boolean;
  acBonus?: number;
  speedBonus?: number;
  uses?: number; // limited uses; 0 or absent = unlimited
  refresh?: RefreshType; // rest that refills them (Long Rest when absent)
}

export interface CustomItem {
  id: string;
  name: string;
  kind: CustomItemKind;
  weight: number;
  notes: string;
  weaponStyle?: "melee" | "ranged";
  damage?: string;
  range?: string;
  property?: string;
  attackBonus?: number;
  damageBonus?: number;
  armorType?: "Light" | "Medium" | "Heavy";
  baseAc?: number; // armor's base AC, or a shield's AC bonus
  dexMode?: "none" | "full" | "max";
  dexMax?: number;
  acBonus?: number;
  speedBonus?: number;
  abilityBonus?: Partial<Record<AbilityKey, number>>;
  forceDcBonus?: number;
  forceAttackBonus?: number;
  techDcBonus?: number;
  techAttackBonus?: number;
  powers?: { name: string; type: "Force" | "Tech" }[]; // powers usable while the item is equipped
  abilities?: CustomItemAbility[];
}

export interface EquipmentItem {
  id: string;
  name: string;
  quantity: number;
  weight: number;
  notes: string;
  location: ItemLocation;
  equipped: boolean;
  custom?: CustomItem; // set for items added from the Custom Items library
}

export interface Weapon {
  id: string;
  name: string;
  proficient: boolean; // whether to add proficiency bonus to the computed To Hit Bonus
  damage: string;
  range: string;
  weight: number;
  ammoCount: number;
  ammoType: string;
  equipped: boolean; // shown (with computed stats) in Combat's Equipped Weapons block
  custom?: CustomItem; // set for weapons added from the Custom Items library
}

export type RefreshType = "Short Rest" | "Long Rest" | "At Will";

export interface CombatFeature {
  id: string;
  name: string;
  refresh: RefreshType;
  used: boolean;
}

export interface Valuable {
  id: string;
  where: string;
  howMuch: string;
  when: string;
}

export interface DeathSaves {
  successes: number; // 0-3
  failures: number; // 0-3
}

// ---- Companions (Expanded Content: Customization Options) ----
export type CompanionNature = "Beast" | "Droid" | "Humanoid" | "Tracker Droid" | "Turret";

export interface CompanionTraitDef {
  name: string;
  text: string; // may start with a "Prerequisite: ..." line
}

export interface CompanionVariantDef {
  name: string; // droid class / humanoid size; the nature's own name when it has no variants
  summary: string;
  hitDie: number;
  lines: string[]; // variant-specific "Label: text" feature lines
}

export interface CompanionNatureDef {
  nature: CompanionNature;
  prerequisite: string;
  summary: string;
  commonLines: string[]; // "Label: text" feature lines shared by every variant
  variantLabel: string; // "" when the nature has a single variant
  variants: CompanionVariantDef[];
  traits: CompanionTraitDef[];
}

export interface CompanionClassFeatureDef {
  name: string;
  level: number;
  text: string;
}

export interface CompanionClassDef {
  name: string;
  prerequisite: string; // "In order to become a ..., your companion must have ..."
  proficiencies: string[];
  features: CompanionClassFeatureDef[];
}

export interface Companion {
  name: string;
  nature: CompanionNature;
  variant: string;
  appearance: string;
  abilities: Record<AbilityKey, number>;
  traits: string[]; // chosen trait names
  className: string; // companion class, chosen at 3rd level
  asi: Record<string, AbilityKey[]>; // by level ("4", "8", ... "20"): one ability = +2, two = +1 each (the 20th-level capstone is +2 each)
  expertise: string[]; // skill/tool expertise picked at 6th and 14th level
  feat: string; // the feat gained at 10th level; its effects apply to the companion only
  featAbilityChoice: AbilityKey | ""; // the ability a choice-of-ability feat raised
  featChoices: string[][]; // the feat's other picks (skills, tools, languages...), by choice index
  skillPicks: { nature: string[]; class: string[] }; // skills chosen for the nature/variant and the class
  traitPicks: Record<string, string>; // skill/tool named for a trait that grants one, keyed "Trait name#copy"
  resourceUsed: Record<string, number>; // class resource uses spent so far, by resource key
  currentHp: number;
  tempHp: number;
  notes: string;
}

// Bumped whenever a new kind of derived/tracked data needs old characters repaired (see characterMigrations.ts).
export const CURRENT_DATA_VERSION = 1;

// The class-specific fields, held once more for each extra class (see multiclass.ts).
export type ClassSlot = { level: number } & Pick<
  Character,
  | "characterClass"
  | "classAppliedName"
  | "classSavingThrowsApplied"
  | "classLevelSavingThrowsApplied"
  | "classGrantedSkills"
  | "classGrantedProficiencies"
  | "classEquipmentText"
  | "classGrantedEquipmentIds"
  | "classGrantedWeaponIds"
  | "classCreditsApplied"
  | "asiChoices"
  | "asiFeatIds"
  | "classCapstoneChoice"
  | "classCapstoneBonus"
  | "classTraitsText"
  | "archetype"
  | "archetypeAppliedName"
  | "archetypeTraitsText"
  | "archetypeFeatureChoiceSelections"
  | "archetypeFeatureGrantedSkills"
  | "archetypeCapstoneChoice"
  | "archetypeCapstoneBonus"
>;

export interface Character {
  id: string;
  createdAt: string;
  updatedAt: string;

  // Identity
  name: string;
  playerName: string;
  species: string;
  characterClass: string;
  archetype: string;
  background: string;
  backgroundAppliedName: string;
  backgroundGrantedSkills: SkillName[];
  backgroundGrantedLanguages: string[];
  backgroundGrantedProficiencies: string[];
  backgroundGrantedEquipmentIds: string[]; // EquipmentItem ids created by applyBackground, so revert only removes background-granted items
  backgroundGrantedWeaponIds: string[]; // Weapon ids created by applyBackground, so revert only removes background-granted weapons
  backgroundCreditsApplied: number;
  backgroundGrantedFeature: string; // exact feature text last auto-filled into backgroundFeature, cleared on revert if untouched
  backgroundGrantedFeat: string; // name of the feat picked from the background's feat table, removed on revert
  level: number;
  alignment: string;
  allegiance: string;
  homeworld: string;
  placeOfBirth: string;
  experiencePoints: number;
  xpNextLevel: number;
  age: string;
  gender: string;
  height: string;
  size: string;

  // Species trait application state
  speciesAppliedName: string;
  speciesAbilityBonus: AbilityScores;
  speciesGrantedSkills: SkillName[];
  speciesGrantedLanguages: string[];
  speciesGrantedProficiencies: string[];
  speciesGrantedVision: string; // exact text last auto-filled into Combat's Vision field, so revert can tell a player edit from an untouched grant
  speciesNaturalArmor: SpeciesNaturalArmor | null;
  speciesNaturalWeapon: SpeciesNaturalWeapon | null;
  speciesHpBonus: SpeciesHpBonus | null;
  speciesSpeeds: { climb?: number | "walking"; swim?: number | "walking"; fly?: number | "walking" } | null;
  speciesGrantedSpecialMovement: string; // exact text last auto-filled into Combat's Special Movement field, mirrors speciesGrantedVision's non-destructive pattern
  speciesGrantedResistances: string; // exact text last auto-filled into Combat's Advantages/Resistances/Immunities field; removed by substring on revert since feats/the player share that field
  dataVersion: number; // which repairs this character has had; missing (0) on characters saved before versioning
  companion: Companion | null;
  speciesBaseline: { size: string; speed: number; prevSize: string; prevSpeed: number } | null; // what the species set vs what was there before, so revert can restore it
  speciesTraitsText: string;
  speciesCreditsApplied: number; // bonus credits from traits like Wealthy, so revert/relevel can cleanly adjust

  // Class/archetype trait application state
  classAppliedName: string;
  extraClasses?: ClassSlot[]; // classes beyond the first; absent when single-classed. `level` above is the total
  // Hit points entered at each level-up, so lowering or removing a class takes the same ones back.
  hpRolls?: { className: string; level: number; hp: number }[];
  otherClasses?: ClassSlot[]; // never saved: the other classes while a rule runs on one class (multiclass.ts)
  classSavingThrowsApplied: AbilityKey[];
  classLevelSavingThrowsApplied: AbilityKey[]; // saves granted by a level threshold (e.g. Operative's Slippery Mind), re-evaluated every level change rather than fixed at class-apply time
  classGrantedSkills: SkillName[];
  classGrantedProficiencies: string[];
  classAbilityBonus: AbilityScores;
  asiChoices: Record<number, AbilityKey[]>;
  itemUsesSpent?: Record<string, number>; // charge key (see itemCharges) -> uses spent since the refilling rest
  itemAbilityBonus?: AbilityScores; // ability points currently added to `abilities` by equipped custom items (reconciled in CharacterSheet)
  asiFeatIds?: Record<number, string>; // ASI level -> id of the CharacterFeat taken instead (that level's asiChoices entry is then []); absent on older saves
  classCapstoneChoice: (AbilityKey | null)[]; // player's pick for each choice-slot of the class's abilityScoreIncrease feature (if any), index-aligned; fixed (single-option) slots auto-fill
  classCapstoneBonus: AbilityScores; // currently-applied bonus from that feature, tracked for clean revert/relevel
  classTraitsText: string;
  classEquipmentText: string[];
  classGrantedEquipmentIds: string[]; // EquipmentItem ids created by applyClass, so revert only removes class-granted items
  classGrantedWeaponIds: string[]; // Weapon ids created by applyClass, so revert only removes class-granted weapons
  classCreditsApplied: number;
  archetypeAppliedName: string;
  archetypeTraitsText: string;
  archetypeFeatureChoiceSelections: Record<string, string[][]>; // keyed by feature name
  archetypeFeatureGrantedSkills: SkillName[]; // tracked so revert/relevel can cleanly un-proficient
  archetypeCapstoneChoice: (AbilityKey | null)[]; // same as classCapstoneChoice, but for the applied archetype's own abilityScoreIncrease feature (e.g. Guardian's "Master of X" forms)
  archetypeCapstoneBonus: AbilityScores;
  classResources: ClassResourceState[];
  classSubChoicePicks: Record<string, string[]>;
  classSubChoiceDetails: Record<string, ClassSubChoicePickDetail[]>; // parallel to classSubChoicePicks[key]
  classSubChoiceGrantedSkills: SkillName[]; // tracked so revert/relevel can cleanly un-proficient

  // Feats
  feats: CharacterFeat[];
  featAbilityBonus: AbilityScores;

  // Abilities
  abilities: AbilityScores;

  // Skills
  skills: Record<SkillName, SkillState>;
  savingThrows: Record<AbilityKey, boolean>;

  // Combat
  maxHp: number;
  maxHpByLevel: Record<number, number>; // Max HP the player had at each level visited, restored when the level changes back
  maxHpTrackedLevel: number; // the level maxHp currently belongs to
  classGrantedBaseHp: number | null; // last level-1 baseline (class hit die + Con modifier) auto-filled into maxHp — see recalcClassForLevel; maxHp is player-owned from level 2 on
  currentHp: number;
  tempHp: number;
  defense: number;
  monkUnarmoredDefenseAbility: "wis" | "cha"; // Monk's Unarmored Defense: Wisdom or Charisma (player's choice)
  isRaging: boolean; // Berserker's Rage: toggles the advantage/resistance/damage buffs on and off
  activeEffects: string[]; // keys of stances/short buffs switched on (activeEffects.ts); cleared by any rest
  concentratingOn: string; // power name being concentrated on ("" = none); cleared by rests and rage
  concentrationSelf: boolean; // that power affects this character (Self-range powers always do)
  modRestChanges: { added: string[]; removed: string[] }; // Engineer modifications installed/removed since the last long rest (limited to Int mod)
  maneuverPhysicalAbility: "str" | "dex" | "con"; // Fighter/Scholar Combat/Academic Superiority: ability for Physical maneuvers
  maneuverMentalAbility: "int" | "wis" | "cha"; // Fighter/Scholar Combat/Academic Superiority: ability for Mental maneuvers
  armorNotes: string;
  infusedItemId: string; // Engineer's Infuse Item: id of the Weapon or EquipmentItem currently infused ("" = none) — see infuseItem.ts
  modifiedItemIds: string[]; // Engineer discipline's modified item(s) (armor/shield, weapon, lightsaber rows), max 2 — see modifications.ts
  crafting: CraftingState; // see crafting.ts
  resistances: string;
  hitDiceTotal: string;
  hitDiceRemaining: string;
  deathSaves: DeathSaves;
  speedBase: number;
  speedHour: number;
  speedDay: number;
  specialMovement: string;
  vision: string;
  weapons: Weapon[];
  combatFeatures: CombatFeature[];

  starship?: Starship; // the ship this character keeps, on its own page of the sheet
  deployments?: CrewRole; // ship crew role; absent until the player sets one

  // Force / Tech
  forcePoints: { current: number; max: number };
  techPoints: { current: number; max: number };
  forceDie: string;
  forceCastingAbility: "wis" | "cha"; // light side (Wisdom) vs dark side (Charisma); used for Universal-alignment powers too
  powers: Power[];

  // Equipment
  credits: number;
  equipment: EquipmentItem[];
  gemsAndTreasure: string;
  valuables: Valuable[];

  // Features / Notes
  proficiencies: string;
  languages: string;
  featsAndFeatures: string;
  appearance: string;
  portrait: string; // downscaled JPEG data URL of the character's picture, "" if none
  personalityTraits: string;
  ideals: string;
  bonds: string;
  flaws: string;
  backgroundFeature: string;
  backstory: string;
  notes: string;
}

export const emptyAbilities = (): AbilityScores => ({
  str: 10,
  dex: 10,
  con: 10,
  int: 10,
  wis: 10,
  cha: 10,
});

export const emptyAbilities0 = (): AbilityScores => ({
  str: 0,
  dex: 0,
  con: 0,
  int: 0,
  wis: 0,
  cha: 0,
});

export const SKILL_LIST: SkillName[] = [
  "Athletics",
  "Acrobatics",
  "Sleight of Hand",
  "Stealth",
  "Lore",
  "Piloting",
  "Investigation",
  "Nature",
  "Technology",
  "Animal Handling",
  "Insight",
  "Medicine",
  "Perception",
  "Survival",
  "Deception",
  "Intimidation",
  "Performance",
  "Persuasion",
];

export function isSkillName(v: string): v is SkillName {
  return (SKILL_LIST as readonly string[]).includes(v);
}

export const SKILL_ABILITY: Record<SkillName, AbilityKey> = {
  Athletics: "str",
  Acrobatics: "dex",
  "Sleight of Hand": "dex",
  Stealth: "dex",
  Lore: "int",
  Piloting: "int",
  Investigation: "int",
  Nature: "int",
  Technology: "int",
  "Animal Handling": "wis",
  Insight: "wis",
  Medicine: "wis",
  Perception: "wis",
  Survival: "wis",
  Deception: "cha",
  Intimidation: "cha",
  Performance: "cha",
  Persuasion: "cha",
};

// Skills that suffer an armor check penalty (stealth in light/med/heavy armor with str requirement not met, etc.)
export const ARMOR_PENALTY_SKILLS: SkillName[] = ["Stealth"];

export const emptySkills = (): Record<SkillName, SkillState> => {
  const skills = {} as Record<SkillName, SkillState>;
  for (const s of SKILL_LIST) {
    skills[s] = { proficient: false, expertise: false };
  }
  return skills;
};

export const emptySavingThrows = (): Record<AbilityKey, boolean> => ({
  str: false,
  dex: false,
  con: false,
  int: false,
  wis: false,
  cha: false,
});

export function createBlankCharacter(): Character {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    name: "New Character",
    playerName: "",
    species: "",
    characterClass: "",
    archetype: "",
    background: "",
    backgroundAppliedName: "",
    backgroundGrantedFeat: "",
    backgroundGrantedSkills: [],
    backgroundGrantedLanguages: [],
    backgroundGrantedProficiencies: [],
    backgroundGrantedEquipmentIds: [],
    backgroundGrantedWeaponIds: [],
    backgroundCreditsApplied: 0,
    backgroundGrantedFeature: "",
    level: 1,
    alignment: "",
    allegiance: "",
    homeworld: "",
    placeOfBirth: "",
    experiencePoints: 0,
    xpNextLevel: 300,
    age: "",
    gender: "",
    height: "",
    size: "Medium",
    speciesAppliedName: "",
    speciesAbilityBonus: emptyAbilities0(),
    speciesGrantedSkills: [],
    speciesGrantedLanguages: [],
    speciesGrantedProficiencies: [],
    speciesGrantedVision: "",
    speciesNaturalArmor: null,
    speciesNaturalWeapon: null,
    speciesHpBonus: null,
    speciesSpeeds: null,
    speciesGrantedSpecialMovement: "",
    speciesGrantedResistances: "",
    dataVersion: CURRENT_DATA_VERSION,
    companion: null,
    speciesBaseline: null,
    speciesTraitsText: "",
    speciesCreditsApplied: 0,
    classAppliedName: "",
    classSavingThrowsApplied: [],
    classLevelSavingThrowsApplied: [],
    classGrantedSkills: [],
    classGrantedProficiencies: [],
    classAbilityBonus: emptyAbilities0(),
    asiChoices: {},
    classCapstoneChoice: [],
    classCapstoneBonus: emptyAbilities0(),
    classTraitsText: "",
    classEquipmentText: [],
    classGrantedEquipmentIds: [],
    classGrantedWeaponIds: [],
    classCreditsApplied: 0,
    archetypeAppliedName: "",
    archetypeTraitsText: "",
    archetypeFeatureChoiceSelections: {},
    archetypeFeatureGrantedSkills: [],
    archetypeCapstoneChoice: [],
    archetypeCapstoneBonus: emptyAbilities0(),
    classResources: [],
    classSubChoicePicks: {},
    classSubChoiceDetails: {},
    classSubChoiceGrantedSkills: [],
    feats: [],
    featAbilityBonus: emptyAbilities0(),
    abilities: emptyAbilities(),
    skills: emptySkills(),
    savingThrows: emptySavingThrows(),
    maxHp: 10,
    maxHpByLevel: {},
    maxHpTrackedLevel: 1,
    classGrantedBaseHp: null,
    currentHp: 10,
    tempHp: 0,
    defense: 10,
    monkUnarmoredDefenseAbility: "wis",
    isRaging: false,
    activeEffects: [],
    modRestChanges: { added: [], removed: [] },
    concentratingOn: "",
    concentrationSelf: true,
    maneuverPhysicalAbility: "str",
    maneuverMentalAbility: "int",
    armorNotes: "",
    infusedItemId: "",
    modifiedItemIds: [],
    crafting: { tools: {}, addedTools: [], projects: [] },
    resistances: "",
    hitDiceTotal: "1d8",
    hitDiceRemaining: "1d8",
    deathSaves: { successes: 0, failures: 0 },
    speedBase: 30,
    speedHour: 3,
    speedDay: 24,
    specialMovement: "",
    vision: "",
    weapons: [],
    combatFeatures: [],
    forcePoints: { current: 0, max: 0 },
    techPoints: { current: 0, max: 0 },
    forceDie: "d6",
    forceCastingAbility: "wis",
    powers: [],
    credits: 0,
    equipment: [],
    gemsAndTreasure: "",
    valuables: [],
    proficiencies: "",
    languages: "",
    featsAndFeatures: "",
    appearance: "",
    portrait: "",
    personalityTraits: "",
    ideals: "",
    bonds: "",
    flaws: "",
    backgroundFeature: "",
    backstory: "",
    notes: "",
  };
}
