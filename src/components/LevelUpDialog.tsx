import { useState } from "react";
import type { Character, ClassEntry, SkillName } from "../types";
import { SKILL_LIST } from "../types";
import { CLASSES_CATALOG } from "../data/classes";
import { classViews, MULTICLASS_GRANTS, unmetPrerequisites } from "../multiclass";
import type { NewClassSelections } from "../classLogic";
import Modal from "./Modal";
import NumberInput from "./NumberInput";

interface Props {
  character: Character;
  onCancel: () => void;
  onLevelUp: (slot: number, hpGain: number) => void;
  onAddClass: (entry: ClassEntry, selections: NewClassSelections, hpGain: number) => void;
}

// Pick the class that gains the level (one already taken, or a new one) and the hit points rolled.
export default function LevelUpDialog({ character, onCancel, onLevelUp, onAddClass }: Props) {
  const taken = classViews(character);
  const newClasses = CLASSES_CATALOG.filter((c) => !taken.some((v) => v.classAppliedName === c.name));
  const [name, setName] = useState(taken.length === 1 ? taken[0].classAppliedName : "");
  const [roll, setRoll] = useState<number | null>(null); // null = use the average
  const [skills, setSkills] = useState<string[]>([]);
  const [tool, setTool] = useState("");

  const slot = taken.findIndex((v) => v.classAppliedName === name);
  const entry = CLASSES_CATALOG.find((c) => c.name === name);
  const isNew = Boolean(entry) && slot < 0;
  const grant = isNew ? MULTICLASS_GRANTS[name] : undefined;
  const average = entry ? Math.floor(entry.hitDie / 2) + 1 : 0;
  const hpGain = roll ?? average;

  const skillPicks = Array.from({ length: grant?.skills ?? 0 }, (_, i) => skills[i] ?? "");
  const skillOptions = (grant?.anySkill ? SKILL_LIST : ((entry?.skillChoice.options ?? []) as SkillName[])).filter(
    (s) => !character.skills[s].proficient
  );
  const toolDef = grant?.tool ? entry?.toolChoices[0] : undefined;
  const warnings = isNew
    ? [...taken.map((v) => v.classAppliedName), name].flatMap((c) => unmetPrerequisites(character, c))
    : [];
  const gains = grant ? [...grant.armor, ...grant.weapons.map((w) => w.label)] : [];
  const complete =
    Boolean(entry) && skillPicks.every(Boolean) && new Set(skillPicks).size === skillPicks.length && (!toolDef || tool);

  function pickClass(next: string) {
    setName(next);
    setRoll(null);
    setSkills([]);
    setTool("");
  }

  function confirm() {
    if (!entry) return;
    if (isNew) onAddClass(entry, { skills: skillPicks as SkillName[], tool }, hpGain);
    else onLevelUp(slot, hpGain);
  }

  return (
    <Modal
      title={`Level up to ${character.level + 1}`}
      onClose={onCancel}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={!complete} onClick={confirm}>
            {warnings.length ? "Add anyway" : "Level up"}
          </button>
        </>
      }
    >
      <div className="choice-group">
        <div className="choice-group-label">Class</div>
        <div className="choice-selects">
          <select aria-label="Class to level up" value={name} onChange={(e) => pickClass(e.target.value)}>
            <option value="">Choose…</option>
            <optgroup label="Your classes">
              {taken.map((v) => (
                <option key={v.classAppliedName} value={v.classAppliedName}>
                  {v.classAppliedName} {v.level} → {v.level + 1}
                </option>
              ))}
            </optgroup>
            <optgroup label="New class (multiclass)">
              {newClasses.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="multiclass-warning" role="alert">
          <strong>Requirements not met</strong> (check with your GM):
          {warnings.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>
      )}
      {isNew && (
        <p className="section-hint">
          A new class gives no saving throws or starting gear.
          {gains.length > 0 ? ` Proficiencies gained: ${gains.join(", ")}.` : ""}
        </p>
      )}

      {skillPicks.length > 0 && (
        <div className="choice-group">
          <div className="choice-group-label">Skill</div>
          <div className="choice-selects">
            {skillPicks.map((v, i) => (
              <select
                key={i}
                value={v}
                onChange={(e) => setSkills(skillPicks.map((s, j) => (j === i ? e.target.value : s)))}
              >
                <option value="">Choose…</option>
                {skillOptions.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ))}
          </div>
        </div>
      )}

      {toolDef && (
        <div className="choice-group">
          <div className="choice-group-label">Tool</div>
          <div className="choice-selects">
            <select value={tool} onChange={(e) => setTool(e.target.value)}>
              <option value="">Choose…</option>
              {toolDef.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {entry && (
        <div className="choice-group">
          <div className="choice-group-label">Hit points gained (d{entry.hitDie})</div>
          <div className="choice-group-hint">
            {average} is the average; type your roll instead. Constitution is added for you.
          </div>
          <NumberInput min={1} max={entry.hitDie} emptyValue={average} value={hpGain} onValue={setRoll} />
        </div>
      )}
    </Modal>
  );
}
