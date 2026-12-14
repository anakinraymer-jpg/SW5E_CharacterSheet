import { classLevel, classViewOf } from "./multiclass";
import type { Character, Weapon } from "./types";
import { WEAPON_CATALOG } from "./data/weapons";
import { MONK_WEAPON_NAMES } from "./data/classes";
import { MONK_MARTIAL_ARTS_DIE_BY_LEVEL } from "./data/classFeatureChoices";
import { allChosenSubChoiceOptions, monkRetainsUnarmoredBenefits } from "./classFeatureLogic";
import { ABILITY_LABEL } from "./speciesLogic";
import { meleeForceAbilitySubstitute } from "./activeEffects";
import { abilityModifier, formatModifier } from "./utils";
import { armorEntryFor, customArmor, weaponEntryFor } from "./customItems";

export const WEAPON_LOOKUP = new Map(WEAPON_CATALOG.map((w) => [w.name.toLowerCase(), w]));
// Refreshes the custom weapon/armor lookups from the open character's custom item rows.
const registeredCustomWeapons = new Set<string>();
export function syncCustomRegistry(c: Character): void {
  for (const key of registeredCustomWeapons) WEAPON_LOOKUP.delete(key);
  registeredCustomWeapons.clear();
  customArmor.clear();
  for (const w of c.weapons) {
    const key = w.name.trim().toLowerCase();
    if (w.custom?.kind !== "weapon" || !key || WEAPON_LOOKUP.has(key)) continue;
    WEAPON_LOOKUP.set(key, weaponEntryFor(w.custom, w.name));
    registeredCustomWeapons.add(key);
  }
  for (const e of c.equipment) {
    const entry = e.custom ? armorEntryFor(e.custom, e.name) : null;
    if (entry) customArmor.set(e.name.trim().toLowerCase(), entry);
  }
}

const MONK_WEAPON_NAME_SET = new Set(MONK_WEAPON_NAMES.map((n) => n.toLowerCase()));

// The only two ammo tokens the weapon catalog's property text actually encodes (e.g. "Power cell
// (range 90/360)"); every other ammo-consuming weapon in the catalog leaves ammo unspecified.
const KNOWN_AMMO_TOKENS = ["Power cell", "Slug cartridge"];

// The GEAR_CATALOG ammunition name a weapon's property text implies, if any (e.g. a blaster
// pistol's "Power cell (range 50/200)" implies "Power cell"). Used to auto-fill a weapon's Ammo
// Type and to auto-stock a starting supply of that ammo in Equipment.
export function weaponAmmoType(property: string): string | null {
  return KNOWN_AMMO_TOKENS.find((token) => property.includes(token)) ?? null;
}

// Blasters use Dexterity; melee weapons use Strength unless Finesse allows the better of the two.
// Monk unarmed strikes/monk weapons additionally gain Martial Arts' finesse while the Monk is
// unarmored and shieldless, and Vow of Spirit replaces Str/Dex with Wis/Cha entirely (no armor
// requirement) — both are class/state-aware, so they're computed here rather than stored on the
// catalog entry itself, which is shared by every class. Shared by WeaponsSection and CombatSection.
export function toHitAbilityInfo(character: Character, weaponName: string): { mod: number; label: string } {
  const base = baseToHitAbility(character, weaponName);
  // A stance letting melee attacks use Wisdom or Charisma (Way of the Rancor), when that's higher.
  const entry = WEAPON_LOOKUP.get(weaponName.trim().toLowerCase());
  const isRanged = entry ? /blaster/i.test(entry.type) : false;
  const sub = isRanged ? null : meleeForceAbilitySubstitute(character);
  return sub && sub.mod > base.mod ? sub : base;
}

function baseToHitAbility(character: Character, weaponName: string): { mod: number; label: string } {
  const strMod = abilityModifier(character.abilities.str);
  const dexMod = abilityModifier(character.abilities.dex);
  const entry = WEAPON_LOOKUP.get(weaponName.trim().toLowerCase());
  if (!entry) return { mod: strMod, label: "Strength" };
  const isRanged = /blaster/i.test(entry.type);
  const isMonk = classViewOf(character, "Monk") !== undefined;
  const isMonkWeapon = entry.name === "Unarmed Strike" || MONK_WEAPON_NAME_SET.has(entry.name.toLowerCase());

  // Vow of Spirit is scoped to unarmed strikes/monk weapons specifically (its own text), but
  // Martial Arts' finesse grant applies to any weapon the Monk wields while unarmored/shieldless.
  if (isMonk && isMonkWeapon && !isRanged) {
    const hasVowOfSpirit = allChosenSubChoiceOptions(character).some((o) => o.name === "Vow of Spirit");
    if (hasVowOfSpirit) {
      const ability = character.monkUnarmoredDefenseAbility;
      return { mod: abilityModifier(character.abilities[ability]), label: `${ABILITY_LABEL[ability]} (Vow of Spirit)` };
    }
  }

  const monkFinesse = isMonk && !isRanged && monkRetainsUnarmoredBenefits(character);
  const naturalWeaponFinesse = entry.name === "Unarmed Strike" && Boolean(character.speciesNaturalWeapon?.finesse);
  const isCatalogFinesse = /finesse/i.test(entry.property);
  const isFinesse = monkFinesse || naturalWeaponFinesse || isCatalogFinesse;
  if (isRanged) return { mod: dexMod, label: "Dexterity" };
  if (isFinesse && dexMod > strMod) {
    const label = isCatalogFinesse
      ? "Dexterity (Finesse)"
      : monkFinesse
        ? "Dexterity (Martial Arts)"
        : `Dexterity (${character.speciesNaturalWeapon?.sourceLabel})`;
    return { mod: dexMod, label };
  }
  return { mod: strMod, label: "Strength" };
}

// Sneak Attack (Operative) requires a finesse or ranged weapon — independent of which ability
// the attack actually uses, so this checks the catalog entry directly rather than reusing
// toHitAbilityInfo's Str/Dex resolution.
export function isFinesseOrRangedWeapon(weaponName: string): boolean {
  const entry = WEAPON_LOOKUP.get(weaponName.trim().toLowerCase());
  if (!entry) return false;
  return /blaster/i.test(entry.type) || /finesse/i.test(entry.property);
}

// Guardian's (Improved) Force-Empowered Strikes only applies to melee weapon attacks.
export function isMeleeWeapon(weaponName: string): boolean {
  const entry = WEAPON_LOOKUP.get(weaponName.trim().toLowerCase());
  if (!entry) return true; // Unarmed Strike and unrecognized names default to melee
  return !/blaster/i.test(entry.type);
}

// Unarmed Strike has no legitimate manual damage override (unlike other weapons, which can carry
// homebrew/magical bonuses) — its damage is fully determined by Martial Arts die (if any) plus the
// applicable ability modifier, so this is computed live rather than stored on the weapon row.
export function weaponDamageDisplay(character: Character, weapon: Weapon): { display: string; lines: string[] } {
  const { mod: abilityMod, label: abilityLabel } = toHitAbilityInfo(character, weapon.name);
  if (weapon.name.trim().toLowerCase() === "unarmed strike") {
    const hasMartialArts = monkRetainsUnarmoredBenefits(character);
    const idx = Math.max(1, Math.min(20, classLevel(character, "Monk") || 1)) - 1;
    const martialArtsDie = MONK_MARTIAL_ARTS_DIE_BY_LEVEL[idx];
    const naturalWeapon = character.speciesNaturalWeapon;
    if (hasMartialArts) {
      return {
        display: `1${martialArtsDie}${formatModifier(abilityMod)} Kinetic`,
        lines: [`Martial Arts die: 1${martialArtsDie}`, `${abilityLabel} modifier: ${formatModifier(abilityMod)}`],
      };
    }
    if (naturalWeapon) {
      return {
        display: `${naturalWeapon.damage}${formatModifier(abilityMod)} ${naturalWeapon.damageType}`,
        lines: [
          `${naturalWeapon.sourceLabel}: ${naturalWeapon.damage} ${naturalWeapon.damageType}`,
          `${abilityLabel} modifier: ${formatModifier(abilityMod)}`,
        ],
      };
    }
    return {
      display: `1${formatModifier(abilityMod)} Kinetic`,
      lines: ["Base unarmed strike damage: 1", `${abilityLabel} modifier: ${formatModifier(abilityMod)}`],
    };
  }
  return { display: weapon.damage, lines: [] };
}
