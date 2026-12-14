import type { Character, Power } from "../types";
import { CLASSES_CATALOG } from "../data/classes";
import { isMulticlass, multiclassMaxPowerLevel } from "../multiclass";
import Modal from "./Modal";

interface Props {
  character: Character;
  power: Power;
  onCancel: () => void;
  onCast: (cost: number) => void;
}

// The highest level this character can cast at. 9 when the sheet can't tell (casting from an
// archetype, or points typed in by hand).
function maxCastLevel(character: Character, type: Power["type"]): number {
  if (isMulticlass(character)) return multiclassMaxPowerLevel(character, type) || 9;
  const entry = CLASSES_CATALOG.find((c) => c.name === character.classAppliedName);
  const row = entry?.levels[Math.max(1, Math.min(20, character.level)) - 1];
  const points = type === "Force" ? row?.forcePoints : row?.techPoints;
  const max = row?.extra?.match(/Max Power Level: (\d)/);
  return points !== undefined && max ? Number(max[1]) : 9;
}

// Casting costs the power's level + 1 points; pick a higher level to upcast (PHB).
export default function CastDialog({ character, power, onCancel, onCast }: Props) {
  const pool = power.type === "Force" ? character.forcePoints : character.techPoints;
  const top = Math.max(power.level, maxCastLevel(character, power.type));
  const levels = Array.from({ length: top - power.level + 1 }, (_, i) => power.level + i);

  return (
    <Modal
      title={`Cast ${power.name || "power"}`}
      onClose={onCancel}
      footer={
        <button className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      }
    >
      <p className="section-hint">
        {pool.current} {power.type} point{pool.current === 1 ? "" : "s"} left. Pick the level to cast at.
      </p>
      <div className="cast-levels">
        {levels.map((level) => (
          <button
            key={level}
            type="button"
            className={`btn ${level === power.level ? "btn-primary" : "btn-secondary"}`}
            disabled={pool.current < level + 1}
            onClick={() => onCast(level + 1)}
          >
            Level {level}
            {level > power.level ? " (upcast)" : ""}: {level + 1} points
          </button>
        ))}
      </div>
    </Modal>
  );
}
