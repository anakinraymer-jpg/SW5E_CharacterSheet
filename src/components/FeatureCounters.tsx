import type { Character } from "../types";
import { applicableClassResources, resourceMaxBonus } from "../classFeatureLogic";
import { itemCharges } from "../customItems";

interface Props {
  character: Character;
  onUpdateResource: (key: string, current: number) => void;
}

// Limited-use features and item abilities near the top: tap the big button to use one, + to give one back.
export default function FeatureCounters({ character, onUpdateResource }: Props) {
  const idx = Math.max(1, Math.min(20, character.level || 1)) - 1;
  const counters = [
    ...applicableClassResources(character).map((def) => {
      const max = (def.maxByLevel[idx] ?? 0) + resourceMaxBonus(character, def.key);
      const die = def.dieByLevel?.[idx];
      const current = character.classResources.find((r) => r.key === def.key)?.current ?? max;
      return { key: def.key, label: def.label, name: die ? `${def.label} (${die})` : def.label, max, current };
    }),
    ...itemCharges(character).map((c) => ({ ...c, name: c.label })),
  ].filter((c) => c.max > 0);
  if (counters.length === 0) return null;

  return (
    <div className="feature-counters">
      {counters.map(({ key, label, name, max, current }) => {
        const unlimited = max >= 99;
        return (
          <div className="feature-counter" key={key}>
            <button
              type="button"
              className="feature-counter-use"
              disabled={unlimited || current <= 0}
              aria-label={`Use ${label}`}
              onClick={() => onUpdateResource(key, current - 1)}
            >
              <span className="feature-counter-name">{name}</span>
              <span className="feature-counter-count">{unlimited ? "∞" : `${current} / ${max}`}</span>
            </button>
            <button
              type="button"
              className="feature-counter-back"
              disabled={unlimited || current >= max}
              aria-label={`Regain ${label}`}
              onClick={() => onUpdateResource(key, current + 1)}
            >
              +
            </button>
          </div>
        );
      })}
    </div>
  );
}
