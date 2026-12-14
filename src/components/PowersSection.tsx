import { multiclassMaxPowerText } from "../multiclass";
import CastDialog from "./CastDialog";
import { grantedItemPowers } from "../customItems";
import { useState } from "react";
import type { Character, Power, PowerAlignment } from "../types";
import { FORCE_POWERS, TECH_POWERS } from "../data/powers";
import {
  FORCE_POWER_OPTIONS,
  TECH_POWER_OPTIONS,
  forcePowerDetails,
  powerInfoLines,
  techPowerDetails,
} from "../pickerCatalogs";
import PickerDialog from "./PickerDialog";
import { formatModifier } from "../utils";
import { ABILITY_LABEL } from "../speciesLogic";
import { hasBenduAffinity } from "../classFeatureLogic";
import { castingStats } from "../castingStats";
import { effectiveTechPointMax, techPointPenaltySources } from "../modifications";
import { isConcentrationPower } from "../activeEffects";
import ConcentrationBar from "./ConcentrationBar";
import HoverInfo from "./HoverInfo";
import SectionHeader from "./SectionHeader";
import NumberInput from "./NumberInput";

const FORCE_POWER_LOOKUP = new Map(FORCE_POWERS.map((p) => [p.name.toLowerCase(), p]));
const TECH_POWER_LOOKUP = new Map(TECH_POWERS.map((p) => [p.name.toLowerCase(), p]));

function levelLabel(level: number): string {
  if (level <= 0) return "At-Will";
  const suffixes: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
  const suffix = suffixes[level] ?? "th";
  return `${level}${suffix} Level`;
}

interface Props {
  character: Character;
  update: <K extends keyof Character>(key: K, value: Character[K]) => void;
  addPower: (type: Power["type"], patch?: Partial<Power>) => void;
  updatePower: (id: string, patch: Partial<Power>) => void;
  removePower: (id: string) => void;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (id: string) => void;
}

function countByAlignment(powers: Power[], type: Power["type"]) {
  const counts: Record<PowerAlignment, number> = { Light: 0, Dark: 0, Universal: 0 };
  for (const p of powers) {
    if (p.type === type) counts[p.alignment]++;
  }
  return counts;
}

export default function PowersSection({
  character,
  update,
  addPower,
  updatePower,
  removePower,
  collapsedSections,
  onToggleSection,
}: Props) {
  const collapsed = !!collapsedSections["powers"];
  const [activeType, setActiveType] = useState<Power["type"]>("Force");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [casting, setCasting] = useState<Power | null>(null);

  // One concentration power at a time; picking another replaces it. Raging prevents it.
  function toggleConcentration(name: string) {
    if (character.concentratingOn === name) {
      update("concentratingOn", "");
      return;
    }
    if (character.isRaging && !confirm("You can't concentrate while raging. End your rage and concentrate?")) return;
    if (character.isRaging) update("isRaging", false);
    update("concentratingOn", name);
    update("concentrationSelf", true);
  }

  const { pb, specialistBonus, forceAbility, forceMod, forceAttack, forceDC, techMod, techAttack, techDC, techMods, itemLines } =
    castingStats(character);
  const itemPowers = grantedItemPowers(character);
  const techPenalty = techPointPenaltySources(character);
  const techMaxEffective = effectiveTechPointMax(character);
  const isCastingSpecialist = specialistBonus > 0;
  const isBendu = hasBenduAffinity(character);
  const forceAbilityLabel = isBendu
    ? `${ABILITY_LABEL[forceAbility]} (Bendu — better of Wisdom/Charisma)`
    : `${ABILITY_LABEL[forceAbility]} (${forceAbility === "wis" ? "Light side" : "Dark side"})`;
  const forceAttackLines = [
    `Proficiency Bonus: ${formatModifier(pb)}`,
    `${forceAbilityLabel} modifier: ${formatModifier(forceMod)}`,
    ...(isCastingSpecialist ? [`Casting Specialist: ${formatModifier(specialistBonus)}`] : []),
    ...itemLines.forceAttack,
  ];
  const forceDCLines = [
    `Base: 8`,
    `Proficiency Bonus: ${formatModifier(pb)}`,
    `${forceAbilityLabel} modifier: ${formatModifier(forceMod)}`,
    ...(isCastingSpecialist ? [`Casting Specialist: ${formatModifier(specialistBonus)}`] : []),
    ...itemLines.forceDc,
  ];
  const techAttackLines = [
    `Proficiency Bonus: ${formatModifier(pb)}`,
    `Intelligence modifier: ${formatModifier(techMod)}`,
    ...(isCastingSpecialist ? [`Casting Specialist: ${formatModifier(specialistBonus)}`] : []),
    ...techMods.lines.attack,
    ...itemLines.techAttack,
  ];
  const techDCLines = [
    `Base: 8`,
    `Proficiency Bonus: ${formatModifier(pb)}`,
    `Intelligence modifier: ${formatModifier(techMod)}`,
    ...(isCastingSpecialist ? [`Casting Specialist: ${formatModifier(specialistBonus)}`] : []),
    ...techMods.lines.dc,
    ...itemLines.techDc,
  ];

  const techCounts = countByAlignment(character.powers, "Tech");
  const forceCounts = countByAlignment(character.powers, "Force");
  const techTotal = techCounts.Light + techCounts.Dark + techCounts.Universal;

  const sortedPowers = [...character.powers]
    .filter((p) => p.type === activeType)
    .sort((a, b) => a.level - b.level);
  let lastLevel: number | null = null;

  // Adds the picked catalog power with its stats filled in; a custom name adds a blank power.
  function handlePickPower(name: string) {
    setPickerOpen(false);
    if (activeType === "Force") {
      const knownPower = FORCE_POWER_LOOKUP.get(name.toLowerCase());
      if (knownPower) {
        addPower("Force", {
          name: knownPower.name,
          level: knownPower.level,
          alignment: knownPower.alignment,
          castingTime: knownPower.castingTime,
          range: knownPower.range,
          duration: knownPower.duration,
        });
        return;
      }
    } else {
      const knownPower = TECH_POWER_LOOKUP.get(name.toLowerCase());
      if (knownPower) {
        addPower("Tech", {
          name: knownPower.name,
          level: knownPower.level,
          castingTime: knownPower.castingTime,
          range: knownPower.range,
          duration: knownPower.duration,
        });
        return;
      }
    }
    addPower(activeType, { name });
  }

  return (
    <section className="sheet-section powers-section">
      <SectionHeader title="Force & Tech Powers" collapsed={collapsed} onToggle={() => onToggleSection("powers")} />
      {!collapsed && (
      <>
      {multiclassMaxPowerText(character) && (
        <p className="section-hint">
          Multiclass: highest power level you can cast is {multiclassMaxPowerText(character)}. Pick known powers from
          each class's own limits.
        </p>
      )}
      {itemPowers.length > 0 && (
        <div className="field field-wide">
          <label>Granted by equipped items</label>
          <div className="chip-row">
            {itemPowers.map((p) => (
              <HoverInfo
                key={p.name}
                title={p.name}
                lines={[`${p.type} power from ${p.from}`, ...powerInfoLines({ name: p.name, type: p.type, description: "" })]}
              >
                <span className="info-chip">
                  {p.name} <small>({p.type})</small>
                </span>
              </HoverInfo>
            ))}
          </div>
        </div>
      )}
      <div className="power-type-toggle">
        <button
          type="button"
          className={`btn ${activeType === "Force" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setActiveType("Force")}
        >
          Force
        </button>
        <button
          type="button"
          className={`btn ${activeType === "Tech" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setActiveType("Tech")}
        >
          Tech
        </button>
      </div>

      {activeType === "Force" ? (
        <div className="points-grid">
          <div className="field">
            <label htmlFor="force-current">Force Points</label>
            <div className="points-pair">
              <NumberInput
                id="force-current"
                value={character.forcePoints.current}
                onValue={(n) =>
                  update("forcePoints", {
                    ...character.forcePoints,
                    current: n,
                  })
                }
              />
              <span>/</span>
              <NumberInput
                value={character.forcePoints.max}
                onValue={(n) =>
                  update("forcePoints", {
                    ...character.forcePoints,
                    max: n,
                  })
                }
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="force-die">Force Die</label>
            <input
              id="force-die"
              type="text"
              value={character.forceDie}
              onChange={(e) => update("forceDie", e.target.value)}
            />
          </div>
          <div className="field">
            <label>Force Casting Ability</label>
            {isBendu && <span className="alignment-bendu-label">(Bendu)</span>}
            <div className="alignment-toggle">
              <span className={`alignment-side${isBendu || character.forceCastingAbility === "wis" ? " is-active" : ""}`}>
                Light (WIS)
              </span>
              {!isBendu && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={character.forceCastingAbility === "cha"}
                  aria-label="Light side or dark side"
                  className={`alignment-switch${character.forceCastingAbility === "cha" ? " is-dark" : ""}`}
                  onClick={() => update("forceCastingAbility", character.forceCastingAbility === "wis" ? "cha" : "wis")}
                >
                  <span className="alignment-switch-knob" />
                </button>
              )}
              <span className={`alignment-side${isBendu || character.forceCastingAbility === "cha" ? " is-active" : ""}`}>
                Dark (CHA)
              </span>
            </div>
          </div>
          <div className="field">
            <label htmlFor="force-attack">Force Attack</label>
            <HoverInfo title="Force Attack Breakdown" lines={forceAttackLines}>
              <div id="force-attack" className="readonly-box">
                {formatModifier(forceAttack)}
              </div>
            </HoverInfo>
          </div>
          <div className="field">
            <label htmlFor="force-dc">Force Save DC</label>
            <HoverInfo title="Force Save DC Breakdown" lines={forceDCLines}>
              <div id="force-dc" className="readonly-box">
                {forceDC}
              </div>
            </HoverInfo>
          </div>
        </div>
      ) : (
        <div className="points-grid">
          <div className="field">
            <label htmlFor="tech-current">Tech Points</label>
            <div className="points-pair">
              <NumberInput
                id="tech-current"
                value={character.techPoints.current}
                onValue={(n) =>
                  update("techPoints", {
                    ...character.techPoints,
                    current: n,
                  })
                }
              />
              <span>/</span>
              <NumberInput
                value={character.techPoints.max}
                onValue={(n) =>
                  update("techPoints", {
                    ...character.techPoints,
                    max: n,
                  })
                }
              />
            </div>
            {techPenalty.length > 0 && (
              <HoverInfo
                title="Tech Point Maximum"
                lines={[
                  `Effective maximum: ${techMaxEffective} (${character.techPoints.max} − ${character.techPoints.max - techMaxEffective}).`,
                  ...techPenalty.map((s) => `${s.label}: −${s.amount}`),
                ]}
              >
                <span className="rage-damage-note">Effective max {techMaxEffective}</span>
              </HoverInfo>
            )}
          </div>
          <div className="field">
            <label htmlFor="tech-attack">Tech Attack</label>
            <HoverInfo title="Tech Attack Breakdown" lines={techAttackLines}>
              <div id="tech-attack" className="readonly-box">
                {formatModifier(techAttack)}
              </div>
            </HoverInfo>
          </div>
          <div className="field">
            <label htmlFor="tech-dc">Tech Save DC</label>
            <HoverInfo title="Tech Save DC Breakdown" lines={techDCLines}>
              <div id="tech-dc" className="readonly-box">
                {techDC}
              </div>
            </HoverInfo>
          </div>
          {techMods.notes.length > 0 && (
            <div className="field field-wide">
              <HoverInfo title="Situational Modification Bonuses" lines={techMods.notes}>
                <span className="rage-damage-note">
                  {techMods.notes.length} situational modification bonus{techMods.notes.length > 1 ? "es" : ""} (tap)
                </span>
              </HoverInfo>
            </div>
          )}
        </div>
      )}

      <div className="alignment-counts">
        {activeType === "Force"
          ? `Known — Light ${forceCounts.Light}, Dark ${forceCounts.Dark}, Universal ${forceCounts.Universal}`
          : `Known — ${techTotal} power${techTotal === 1 ? "" : "s"}`}
      </div>

      <ConcentrationBar character={character} update={update} />

      <div className="powers-list">
        {sortedPowers.map((power) => {
          const showHeader = power.level !== lastLevel;
          lastLevel = power.level;
          // Hovering a power shows its full info box: the catalog entry, or the player's own description.
          const infoLines = powerInfoLines(power);
          const rowBody = (
            <>
                <input
                  type="text"
                  placeholder="Power name"
                  className="power-name"
                  value={power.name}
                  onChange={(e) => updatePower(power.id, { name: e.target.value })}
                />
                {power.type === "Force" && power.name && (
                  <span className="power-alignment-suffix">({power.alignment})</span>
                )}
                <NumberInput
                  stepper={false}
                  min={0}
                  max={9}
                  value={power.level}
                  onValue={(n) => updatePower(power.id, { level: n })}
                  title="Power level"
                  className="power-level"
                />
                <label className="prepared-toggle" title="Prepared">
                  <input
                    type="checkbox"
                    checked={power.prepared}
                    onChange={(e) => updatePower(power.id, { prepared: e.target.checked })}
                  />
                  P
                </label>
                {isConcentrationPower(power.name, power.type) && (
                  <button
                    type="button"
                    className={`btn btn-small conc-toggle ${character.concentratingOn === power.name ? "btn-primary" : "btn-secondary"}`}
                    title={character.concentratingOn === power.name ? "End concentration" : "Concentrate on this power"}
                    aria-pressed={character.concentratingOn === power.name}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleConcentration(power.name);
                    }}
                  >
                    C
                  </button>
                )}
                {power.level > 0 && (
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => setCasting(power)}>
                    Cast
                  </button>
                )}
                <button
                  className="btn btn-danger btn-small"
                  title="Remove power"
                  onClick={() => removePower(power.id)}
                >
                  ×
                </button>
            </>
          );
          return (
            <div key={power.id}>
              {showHeader && <h3 className="power-level-header">{levelLabel(power.level)}</h3>}
              {infoLines.length > 0 ? (
                <HoverInfo title={power.name} lines={infoLines} className="power-row power-row-hover">
                  {rowBody}
                  <button type="button" className="power-info-btn" aria-label={`Show ${power.name} details`}>
                    i
                  </button>
                </HoverInfo>
              ) : (
                <div className="power-row">{rowBody}</div>
              )}
            </div>
          );
        })}
      </div>

      {casting && (
        <CastDialog
          character={character}
          power={casting}
          onCancel={() => setCasting(null)}
          onCast={(cost) => {
            const key = casting.type === "Force" ? "forcePoints" : "techPoints";
            update(key, { ...character[key], current: Math.max(0, character[key].current - cost) });
            if (isConcentrationPower(casting.name, casting.type) && character.concentratingOn !== casting.name) {
              toggleConcentration(casting.name);
            }
            setCasting(null);
          }}
        />
      )}

      <button className="btn btn-secondary" onClick={() => setPickerOpen(true)}>
        + Add {activeType} Power
      </button>
      {pickerOpen && (
        <PickerDialog
          title={`Add a ${activeType.toLowerCase()} power`}
          options={activeType === "Force" ? FORCE_POWER_OPTIONS : TECH_POWER_OPTIONS}
          getDetails={activeType === "Force" ? forcePowerDetails : techPowerDetails}
          allowCustom
          onClose={() => setPickerOpen(false)}
          onPick={handlePickPower}
        />
      )}
      </>
      )}
    </section>
  );
}
