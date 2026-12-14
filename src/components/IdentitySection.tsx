import { Fragment } from "react";
import type { Character } from "../types";
import { ARCHETYPES, ALIGNMENTS, SIZES } from "../data/sw5eData";
import {
  BACKGROUND_OPTIONS,
  CLASS_OPTIONS,
  SPECIES_OPTIONS,
  archetypeDetails,
  archetypeOptionsFor,
  backgroundDetails,
  classDetails,
  speciesDetails,
} from "../pickerCatalogs";
import PickerField from "./PickerField";
import SectionHeader from "./SectionHeader";
import NumberInput from "./NumberInput";
import { primaryLevel } from "../multiclass";

interface Props {
  character: Character;
  update: <K extends keyof Character>(key: K, value: Character[K]) => void;
  onSpeciesCommit: (value: string) => void;
  onClassCommit: (value: string) => void;
  onArchetypeCommit: (value: string, slot?: number) => void;
  onLevelUp: () => void;
  onClassLevel: (slot: number, level: number) => void;
  onRemoveClass: (slot: number) => void;
  onBackgroundCommit: (value: string) => void;
  archetypeOptions: string[];
  collapsed: boolean;
  onToggleSection: () => void;
}

export default function IdentitySection({
  character,
  update,
  onSpeciesCommit,
  onClassCommit,
  onArchetypeCommit,
  onLevelUp,
  onClassLevel,
  onRemoveClass,
  onBackgroundCommit,
  archetypeOptions,
  collapsed,
  onToggleSection,
}: Props) {
  const archetypePickerOptions = archetypeOptionsFor(
    character.classAppliedName,
    archetypeOptions.length > 0 ? archetypeOptions : ARCHETYPES
  );
  const extras = character.extraClasses ?? [];
  const multi = extras.length > 0;
  return (
    <section className="sheet-section identity-section">
      <SectionHeader title="Character" collapsed={collapsed} onToggle={onToggleSection} />
      {!collapsed && (
      <>
      <div className="field field-name">
        <label htmlFor="name">Character Name</label>
        <input
          id="name"
          type="text"
          value={character.name}
          onChange={(e) => update("name", e.target.value)}
        />
      </div>

      <div className="field-grid">
        <div className="field">
          <label htmlFor="player-name">Player's Name</label>
          <input
            id="player-name"
            type="text"
            value={character.playerName}
            onChange={(e) => update("playerName", e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="species">Species</label>
          <PickerField
            id="species"
            title="Choose a species"
            value={character.species}
            options={SPECIES_OPTIONS}
            getDetails={speciesDetails}
            allowCustom
            onPick={(name) => {
              update("species", name);
              onSpeciesCommit(name);
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="class">Class</label>
          <PickerField
            id="class"
            title="Choose a class"
            value={character.characterClass}
            options={CLASS_OPTIONS}
            getDetails={classDetails}
            allowCustom
            onPick={(name) => {
              update("characterClass", name);
              onClassCommit(name);
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="archetype">Archetype</label>
          <PickerField
            id="archetype"
            title="Choose an archetype"
            value={character.archetype}
            options={archetypePickerOptions}
            getDetails={archetypeDetails}
            allowCustom
            onPick={(name) => {
              update("archetype", name);
              onArchetypeCommit(name);
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="level">{multi ? `${character.classAppliedName} Level` : "Level"}</label>
          <NumberInput
            emptyValue={1}
            id="level"
            min={1}
            max={20}
            value={primaryLevel(character)}
            onValue={(n) => {
              if (n < 1 || n > 20) return;
              if (multi) onClassLevel(0, n);
              else update("level", n);
            }}
          />
        </div>

        {extras.map((extra, i) => (
          <Fragment key={extra.classAppliedName}>
            <div className="field">
              <label htmlFor={`class-${i + 1}`}>Class {i + 2}</label>
              <div className="extra-class-row">
                <input id={`class-${i + 1}`} type="text" value={extra.characterClass} readOnly />
                <button type="button" className="btn btn-secondary btn-small" onClick={() => onRemoveClass(i + 1)}>
                  Remove
                </button>
              </div>
            </div>
            <div className="field">
              <label htmlFor={`archetype-${i + 1}`}>{extra.classAppliedName} Archetype</label>
              <PickerField
                id={`archetype-${i + 1}`}
                title="Choose an archetype"
                value={extra.archetype}
                options={archetypeOptionsFor(extra.classAppliedName, ARCHETYPES)}
                getDetails={archetypeDetails}
                onPick={(name) => onArchetypeCommit(name, i + 1)}
              />
            </div>
            <div className="field">
              <label htmlFor={`level-${i + 1}`}>{extra.classAppliedName} Level</label>
              <NumberInput
                emptyValue={1}
                id={`level-${i + 1}`}
                min={1}
                max={20}
                value={extra.level}
                onValue={(n) => {
                  if (n >= 1) onClassLevel(i + 1, n);
                }}
              />
            </div>
          </Fragment>
        ))}

        {character.classAppliedName && (
          <div className="field">
            <label htmlFor="level-up">{multi ? `Total Level ${character.level}` : "Next Level"}</label>
            <button
              type="button"
              id="level-up"
              className="btn btn-primary"
              disabled={character.level >= 20}
              onClick={onLevelUp}
            >
              Level Up
            </button>
          </div>
        )}

        <div className="field">
          <label htmlFor="xp">Experience Points</label>
          <NumberInput
            id="xp"
            min={0}
            value={character.experiencePoints}
            onValue={(n) => update("experiencePoints", n)}
          />
        </div>

        <div className="field">
          <label htmlFor="xp-next">XP Next Level</label>
          <NumberInput
            id="xp-next"
            min={0}
            value={character.xpNextLevel}
            onValue={(n) => update("xpNextLevel", n)}
          />
        </div>

        <div className="field">
          <label htmlFor="background">Background</label>
          <PickerField
            id="background"
            title="Choose a background"
            value={character.background}
            options={BACKGROUND_OPTIONS}
            getDetails={backgroundDetails}
            allowCustom
            onPick={(name) => {
              update("background", name);
              onBackgroundCommit(name);
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="alignment">Force Alignment</label>
          <select
            id="alignment"
            value={character.alignment || "None"}
            onChange={(e) => {
              const alignment = e.target.value;
              update("alignment", alignment);
              // Light and Dark set the casting ability; Neutral and None leave the toggle as it is.
              if (alignment === "Light") update("forceCastingAbility", "wis");
              if (alignment === "Dark") update("forceCastingAbility", "cha");
            }}
          >
            {!ALIGNMENTS.includes(character.alignment || "None") && (
              <option value={character.alignment}>{character.alignment}</option>
            )}
            {ALIGNMENTS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="size">Size</label>
          <select id="size" value={character.size} onChange={(e) => update("size", e.target.value)}>
            {!SIZES.includes(character.size) && <option value={character.size}>{character.size || "—"}</option>}
            {SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {character.speciesTraitsText && (
        <div className="species-traits-box">
          <div className="species-traits-header">{character.speciesAppliedName} Traits</div>
          {character.speciesTraitsText.split("\n\n").map((line, i) => (
            <p key={i} className="species-trait-line">
              {line}
            </p>
          ))}
        </div>
      )}
      </>
      )}
    </section>
  );
}
