import type { Character } from "../types";
import { applicableClassResources, resourceMaxBonus } from "../classFeatureLogic";

interface Props {
  character: Character;
  onUpdateResource: (key: string, current: number) => void;
}

// Limited-use features near the top: tap the big button to use one, + to give one back.
export default function FeatureCounters({ character, onUpdateResource }: Props) {
  const resources = applicableClassResources(character);
  if (resources.length === 0) return null;
  const idx = Math.max(1, Math.min(20, character.level || 1)) - 1;

  return (
    <div className="feature-counters">
      {resources.map((def) => {
        const max = (def.maxByLevel[idx] ?? 0) + resourceMaxBonus(character, def.key);
        if (max <= 0) return null;
        const unlimited = max >= 99;
        const current = character.classResources.find((r) => r.key === def.key)?.current ?? max;
        const die = def.dieByLevel?.[idx];
        const name = die ? `${def.label} (${die})` : def.label;
        return (
          <div className="feature-counter" key={def.key}>
            <button
              type="button"
              className="feature-counter-use"
              disabled={unlimited || current <= 0}
              aria-label={`Use ${def.label}`}
              onClick={() => onUpdateResource(def.key, current - 1)}
            >
              <span className="feature-counter-name">{name}</span>
              <span className="feature-counter-count">{unlimited ? "∞" : `${current} / ${max}`}</span>
            </button>
            <button
              type="button"
              className="feature-counter-back"
              disabled={unlimited || current >= max}
              aria-label={`Regain ${def.label}`}
              onClick={() => onUpdateResource(def.key, current + 1)}
            >
              +
            </button>
          </div>
        );
      })}
    </div>
  );
}
