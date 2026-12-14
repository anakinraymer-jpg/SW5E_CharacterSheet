import { useState } from "react";
import type { Character, ClassEntry, SkillName } from "../types";
import { SKILL_LIST } from "../types";
import { MULTICLASS_GRANTS, unmetPrerequisites } from "../multiclass";
import type { SecondClassSelections } from "../classLogic";
import Modal from "./Modal";

interface Props {
  classEntry: ClassEntry;
  character: Character;
  onCancel: () => void;
  onConfirm: (selections: SecondClassSelections) => void;
}

// Adding a second class: warnings, what it grants, and its skill/tool picks.
export default function SecondClassDialog({ classEntry, character, onCancel, onConfirm }: Props) {
  const grant = MULTICLASS_GRANTS[classEntry.name];
  const [skills, setSkills] = useState<string[]>(Array(grant.skills).fill(""));
  const [tool, setTool] = useState("");

  const skillOptions = (grant.anySkill ? SKILL_LIST : (classEntry.skillChoice.options as SkillName[])).filter(
    (s) => !character.skills[s].proficient
  );
  const toolDef = grant.tool ? classEntry.toolChoices[0] : undefined;
  const warnings = [
    ...unmetPrerequisites(character, character.classAppliedName),
    ...unmetPrerequisites(character, classEntry.name),
  ];
  const gains = [...grant.armor, ...grant.weapons.map((w) => w.label)];
  const complete = skills.every(Boolean) && new Set(skills).size === skills.length && (!toolDef || tool);

  return (
    <Modal
      title={`Add ${classEntry.name} as a second class`}
      onClose={onCancel}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!complete}
            onClick={() => onConfirm({ skills: skills as SkillName[], tool })}
          >
            {warnings.length ? "Add anyway" : "Add class"}
          </button>
        </>
      }
    >
      {warnings.length > 0 && (
        <div className="multiclass-warning" role="alert">
          <strong>Requirements not met</strong> (check with your GM):
          {warnings.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>
      )}
      <p className="section-hint">
        You start at {classEntry.name} level 1. Total level goes up by 1, with a d{classEntry.hitDie} hit die and{" "}
        {Math.floor(classEntry.hitDie / 2) + 1} average HP (type over it with your roll). No new saving throws or
        starting gear.
      </p>
      {gains.length > 0 && <p className="section-hint">Proficiencies gained: {gains.join(", ")}.</p>}

      {grant.skills > 0 && (
        <div className="choice-group">
          <div className="choice-group-label">Skill</div>
          <div className="choice-selects">
            {skills.map((v, i) => (
              <select key={i} value={v} onChange={(e) => setSkills(skills.map((s, j) => (j === i ? e.target.value : s)))}>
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
    </Modal>
  );
}
