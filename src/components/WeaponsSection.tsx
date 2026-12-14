import { classLevel, classViews, MULTICLASS_GRANTS } from "../multiclass";
import { useState } from "react";
import type { Character, CombatFeature, RefreshType, Weapon } from "../types";
import type { WeaponCatalogEntry } from "../data/weapons";
import { GEAR_CATALOG } from "../data/gear";
import { CLASSES_CATALOG, MONK_WEAPON_NAMES } from "../data/classes";
import {
  BERSERKER_RAGE_DAMAGE_BY_LEVEL,
  MONK_MARTIAL_ARTS_DIE_BY_LEVEL,
  OPERATIVE_SNEAK_ATTACK_DICE_BY_LEVEL,
  SCOUT_RANGERS_QUARRY_DIE_BY_LEVEL,
} from "../data/classFeatureChoices";
import { monkRetainsUnarmoredBenefits } from "../classFeatureLogic";
import { infusedWeaponBonus } from "../infuseItem";
import { modWeaponBonus } from "../modifications";
import { archetypeWeaponDamageBonus } from "../archetypeEffects";
import { activeEffectWeaponNotes } from "../activeEffects";
import { WEAPON_LOOKUP, isFinesseOrRangedWeapon, isMeleeWeapon, toHitAbilityInfo, weaponAmmoType, weaponDamageDisplay } from "../weaponLogic";
import { formatModifier, proficiencyBonus } from "../utils";
import { WEAPON_PROPERTY_DEFINITIONS } from "../data/legend";
import { WEAPON_OPTIONS, weaponDetails } from "../pickerCatalogs";
import SectionHeader from "./SectionHeader";
import HoverInfo from "./HoverInfo";
import PickerDialog from "./PickerDialog";
import PropertyTagList from "./PropertyTagList";
import NumberInput from "./NumberInput";

const MONK_WEAPON_NAME_SET = new Set(MONK_WEAPON_NAMES.map((n) => n.toLowerCase()));

function extractRange(property: string): string {
  const match = property.match(/\((?:range )?(\d+(?:\/\d+)?)\)/i);
  return match ? `${match[1]} ft` : "Melee";
}

const AMMO_TYPES = GEAR_CATALOG.filter((g) => g.category === "Ammunition").map((g) => g.name);

// Best-effort default for a newly-picked catalog weapon: does the applied class's broad
// proficiency list (e.g. "All Vibroweapons", "Simple Blasters") cover this weapon's type?
// Ignores per-entry exclusion notes (e.g. Monk's "lacking heavy/dex/special/two-handed") since
// this is only a starting point — the Proficient checkbox is always player-editable.
function classProficientWithType(weaponType: string, label: string): boolean {
  const normLabel = label.toLowerCase();
  const normType = weaponType.toLowerCase();
  const category = normType.includes("blaster")
    ? "blaster"
    : normType.includes("vibroweapon")
      ? "vibroweapon"
      : normType.includes("lightweapon")
        ? "lightweapon"
        : null;
  if (!category || !normLabel.includes(category)) return false;
  if (normLabel.startsWith("all")) return true;
  if (normLabel.startsWith("simple")) return normType.startsWith("simple");
  if (normLabel.startsWith("martial")) return normType.startsWith("martial");
  return false;
}

function defaultProficient(className: string, entry: WeaponCatalogEntry, extraNames: string[] = []): boolean {
  if (entry.name === "Unarmed Strike") return true; // everyone is always proficient with unarmed strikes
  const classEntry = CLASSES_CATALOG.find((c) => c.name === className);
  // Extra classes give their shorter multiclass lists.
  const labels = [
    ...(classEntry?.weaponProficiencies ?? []),
    ...extraNames.flatMap((name) => MULTICLASS_GRANTS[name]?.weapons ?? []),
  ];
  return labels.some((wp) => classProficientWithType(entry.type, wp.label));
}

// A new weapon row for a catalog weapon, stats filled in; just the name for one not in the catalog.
export function catalogWeaponPatch(character: Character, name: string): Partial<Weapon> {
  const known = WEAPON_LOOKUP.get(name.toLowerCase());
  if (!known) return { name };
  const ammoType = weaponAmmoType(known.property);
  return {
    name: known.name,
    damage: known.damage,
    weight: known.weight,
    range: extractRange(known.property),
    proficient: defaultProficient(
      character.classAppliedName,
      known,
      character.extraClasses?.map((s) => s.classAppliedName)
    ),
    ...(ammoType ? { ammoType } : {}),
  };
}

interface Props {
  character: Character;
  weapons: Weapon[];
  addWeapon: (patch?: Partial<Weapon>) => void;
  updateWeapon: (id: string, patch: Partial<Weapon>) => void;
  removeWeapon: (id: string) => void;
  combatFeatures: CombatFeature[];
  addCombatFeature: () => void;
  updateCombatFeature: (id: string, patch: Partial<CombatFeature>) => void;
  removeCombatFeature: (id: string) => void;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (id: string) => void;
  onAmmoNeeded: (ammoName: string) => void;
  onOpenCustomItems: () => void;
}

const REFRESH_OPTIONS: RefreshType[] = ["At Will", "Short Rest", "Long Rest"];

export default function WeaponsSection({
  character,
  weapons,
  addWeapon,
  updateWeapon,
  removeWeapon,
  combatFeatures,
  addCombatFeature,
  updateCombatFeature,
  removeCombatFeature,
  onAmmoNeeded,
  onOpenCustomItems,
  collapsedSections,
  onToggleSection,
}: Props) {
  const collapsed = !!collapsedSections["weapons"];
  const [pickerOpen, setPickerOpen] = useState(false);

  // Adds the picked catalog weapon with its stats filled in (and stocks its ammo); a custom name
  // just adds a blank weapon with that name.
  function handlePickWeapon(name: string) {
    setPickerOpen(false);
    const patch = catalogWeaponPatch(character, name);
    addWeapon(patch);
    if (patch.ammoType) onAmmoNeeded(patch.ammoType);
  }
  const pb = proficiencyBonus(character.level);
  // Class features scale with that class's own level (0 = doesn't have the class).
  const levelIn = (name: string) => classLevel(character, name);
  const at = (name: string) => Math.max(1, Math.min(20, levelIn(name) || 1)) - 1;
  const isRaging = levelIn("Berserker") > 0 && character.isRaging;
  const archetypeDamage = archetypeWeaponDamageBonus(character);
  const effectNotes = activeEffectWeaponNotes(character);
  const rageDamageBonus = BERSERKER_RAGE_DAMAGE_BY_LEVEL[at("Berserker")];
  const hasMartialArts = monkRetainsUnarmoredBenefits(character);
  const martialArtsDie = MONK_MARTIAL_ARTS_DIE_BY_LEVEL[at("Monk")];
  const hasSneakAttack = levelIn("Operative") > 0;
  const sneakAttackDice = OPERATIVE_SNEAK_ATTACK_DICE_BY_LEVEL[at("Operative")];
  const hasForceEmpoweredStrikes = levelIn("Guardian") >= 11;
  const hasRangersQuarry = levelIn("Scout") > 0;
  const rangersQuarryDie = SCOUT_RANGERS_QUARRY_DIE_BY_LEVEL[at("Scout")];
  return (
    <section className="sheet-section weapons-section">
      <SectionHeader
        title="Weapons & Ammunitions"
        collapsed={collapsed}
        onToggle={() => onToggleSection("weapons")}
      />
      {!collapsed && (
      <>
      <div className="table-scroll">
      <table className="weapons-table">
        <thead>
          <tr>
            <th>Weapon</th>
            <th>Equipped</th>
            <th>Prof.</th>
            <th>To Hit Bonus</th>
            <th>Damage/Type</th>
            <th>Range</th>
            <th>Properties</th>
            <th>Weight</th>
            <th>Ammo Count</th>
            <th>Ammo Type</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {weapons.map((w) => {
            const { mod: abilityMod, label: abilityLabel } = toHitAbilityInfo(character, w.name);
            const infusion = infusedWeaponBonus(character, w);
            const mods = modWeaponBonus(character, w);
            const toHit = abilityMod + (w.proficient ? pb : 0) + infusion + mods.attack;
            const toHitLines = [
              `${abilityLabel} modifier: ${formatModifier(abilityMod)}`,
              w.proficient ? `Proficiency Bonus: ${formatModifier(pb)}` : "Not proficient",
              ...(infusion ? [`Infuse Item: +${infusion}`] : []),
              ...mods.lines.filter((l) => l.endsWith("attack")),
            ];
            const catalogEntry = WEAPON_LOOKUP.get(w.name.trim().toLowerCase());
            return (
            <tr key={w.id}>
              <td>
                <input
                  type="text"
                  value={w.name}
                  onChange={(e) => updateWeapon(w.id, { name: e.target.value })}
                />
              </td>
              <td>
                <input
                  type="checkbox"
                  checked={w.equipped}
                  onChange={(e) => updateWeapon(w.id, { equipped: e.target.checked })}
                />
              </td>
              <td>
                <input
                  type="checkbox"
                  checked={w.proficient}
                  onChange={(e) => updateWeapon(w.id, { proficient: e.target.checked })}
                />
              </td>
              <td>
                <HoverInfo title="To Hit Bonus Breakdown" lines={toHitLines}>
                  <div className="readonly-box to-hit-box">{formatModifier(toHit)}</div>
                </HoverInfo>
              </td>
              <td>
                {w.name.trim().toLowerCase() === "unarmed strike" ? (
                  (() => {
                    const { display, lines } = weaponDamageDisplay(character, w);
                    return (
                      <HoverInfo title="Unarmed Strike Damage" lines={lines}>
                        <div className="readonly-box to-hit-box">{display}</div>
                      </HoverInfo>
                    );
                  })()
                ) : (
                  <>
                    <input
                      type="text"
                      value={w.damage}
                      onChange={(e) => updateWeapon(w.id, { damage: e.target.value })}
                    />
                    {infusion > 0 && (
                      <HoverInfo
                        title="Infuse Item"
                        lines={[`+${infusion} to this weapon's damage rolls (and attack rolls, already in To Hit) until your next long rest.`]}
                      >
                        <span className="rage-damage-note">+{infusion} Infused</span>
                      </HoverInfo>
                    )}
                    {archetypeDamage && (
                      <HoverInfo
                        title={archetypeDamage.label}
                        lines={[`+${archetypeDamage.amount} to weapon damage rolls (${classViews(character).map((v) => v.archetypeAppliedName).filter(Boolean).join(", ")}).`]}
                      >
                        <span className="rage-damage-note">+{archetypeDamage.amount} {archetypeDamage.label}</span>
                      </HoverInfo>
                    )}
                    {mods.damage > 0 && (
                      <HoverInfo title="Modifications" lines={mods.lines.filter((l) => l.endsWith("damage"))}>
                        <span className="rage-damage-note">+{mods.damage} Modified</span>
                      </HoverInfo>
                    )}
                    {effectNotes
                      .filter((n) =>
                        n.appliesTo === "any" ||
                        (n.appliesTo === "melee") === isMeleeWeapon(w.name)
                      )
                      .filter((n) => !n.strengthOnly || abilityLabel === "Strength")
                      .map((n) => (
                        <HoverInfo key={n.badge} title="Active Effect" lines={[n.detail]}>
                          <span className="rage-damage-note">{n.badge}</span>
                        </HoverInfo>
                      ))}
                    {isRaging && abilityLabel === "Strength" && (
                      <HoverInfo
                        title="Rage Damage"
                        lines={[`+${rageDamageBonus} to this melee damage roll while raging (Strength-based).`]}
                      >
                        <span className="rage-damage-note">+{rageDamageBonus} Rage</span>
                      </HoverInfo>
                    )}
                    {hasMartialArts && MONK_WEAPON_NAME_SET.has(w.name.trim().toLowerCase()) && (
                      <HoverInfo
                        title="Martial Arts"
                        lines={[
                          `You can roll 1${martialArtsDie} + ${abilityLabel} modifier (${formatModifier(abilityMod)}) in place of this weapon's normal damage when you make a monk weapon attack.`,
                        ]}
                      >
                        <span className="rage-damage-note">Martial Arts: 1{martialArtsDie}{formatModifier(abilityMod)}</span>
                      </HoverInfo>
                    )}
                    {hasSneakAttack && isFinesseOrRangedWeapon(w.name) && (
                      <HoverInfo
                        title="Sneak Attack"
                        lines={[
                          `Once per turn, deal an extra ${sneakAttackDice}d6 damage on a hit with this weapon if you have advantage, or if another enemy of the target is within 5 feet of it.`,
                        ]}
                      >
                        <span className="rage-damage-note">Sneak Attack: {sneakAttackDice}d6</span>
                      </HoverInfo>
                    )}
                    {hasForceEmpoweredStrikes && isMeleeWeapon(w.name) && (
                      <HoverInfo
                        title="Improved Force-Empowered Strikes"
                        lines={["Whenever you hit with a melee weapon attack, the creature takes an extra 1d8 damage of the same type."]}
                      >
                        <span className="rage-damage-note">Force-Empowered: +1d8</span>
                      </HoverInfo>
                    )}
                    {hasRangersQuarry && (
                      <HoverInfo
                        title="Ranger's Quarry"
                        lines={[
                          `Once per turn, deal an extra 1${rangersQuarryDie} weapon damage to a creature you've marked (no action required to mark, within 120 feet, lasts 1 hour).`,
                        ]}
                      >
                        <span className="rage-damage-note">Ranger's Quarry: 1{rangersQuarryDie}</span>
                      </HoverInfo>
                    )}
                  </>
                )}
              </td>
              <td>
                <input
                  type="text"
                  className="range-input"
                  value={w.range}
                  onChange={(e) => updateWeapon(w.id, { range: e.target.value })}
                />
              </td>
              <td>
                {catalogEntry && (
                  <PropertyTagList property={catalogEntry.property} definitions={WEAPON_PROPERTY_DEFINITIONS} />
                )}
              </td>
              <td>
                <NumberInput
                  min={0}
                  className="weight-input"
                  value={w.weight}
                  onValue={(n) =>
                    updateWeapon(w.id, { weight: n })
                  }
                />
              </td>
              <td>
                <NumberInput
                  min={0}
                  className="ammo-count-input"
                  value={w.ammoCount}
                  onValue={(n) => updateWeapon(w.id, { ammoCount: n })}
                />
              </td>
              <td>
                <select
                  className="ammo-type-input"
                  value={w.ammoType}
                  onChange={(e) => updateWeapon(w.id, { ammoType: e.target.value })}
                >
                  <option value="">—</option>
                  {w.ammoType && !AMMO_TYPES.includes(w.ammoType) && <option value={w.ammoType}>{w.ammoType}</option>}
                  {AMMO_TYPES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <button
                  className="btn btn-danger btn-small"
                  onClick={() => removeWeapon(w.id)}
                >
                  Remove
                </button>
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      <button className="btn btn-secondary" onClick={() => setPickerOpen(true)}>
        + Add Weapon
      </button>{" "}
      <button className="btn btn-secondary" onClick={onOpenCustomItems}>
        + Custom Weapon
      </button>
      {pickerOpen && (
        <PickerDialog
          title="Add a weapon"
          options={WEAPON_OPTIONS}
          getDetails={weaponDetails}
          allowCustom
          onClose={() => setPickerOpen(false)}
          onPick={handlePickWeapon}
        />
      )}

      <h3>Combat Features</h3>
      <p className="section-hint">Feats, abilities, and other features for quick reference in combat.</p>
      <div className="combat-features-list">
        {combatFeatures.map((f) => (
          <div className="combat-feature-row" key={f.id}>
            <label className="feature-used-toggle">
              <input
                type="checkbox"
                checked={f.used}
                onChange={(e) => updateCombatFeature(f.id, { used: e.target.checked })}
              />
              Used
            </label>
            <input
              type="text"
              className="feature-name"
              placeholder="Feature name"
              value={f.name}
              onChange={(e) => updateCombatFeature(f.id, { name: e.target.value })}
            />
            <select
              value={f.refresh}
              onChange={(e) =>
                updateCombatFeature(f.id, { refresh: e.target.value as RefreshType })
              }
            >
              {REFRESH_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button
              className="btn btn-danger btn-small"
              onClick={() => removeCombatFeature(f.id)}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      <button className="btn btn-secondary" onClick={addCombatFeature}>
        + Add Combat Feature
      </button>
      </>
      )}
    </section>
  );
}
