import { useEffect, useState } from "react";
import type { Character } from "../types";
import { activeHpBonusSources, effectiveMaxHp } from "../classFeatureLogic";
import { applyDamage, applyHealing, hitDiceStatus, setHitDiceLeft } from "../hp";
import { classViews, isMulticlass } from "../multiclass";
import { effectiveTechPointMax } from "../modifications";
import Modal from "./Modal";
import NumberInput from "./NumberInput";

interface Props {
  character: Character;
  update: <K extends keyof Character>(key: K, value: Character[K]) => void;
}

const STEPS = [-5, -1, 1, 5];

// Force and Tech points. Hidden for characters that have none.
function PointBar({
  kind,
  label,
  pool,
  max,
  onCurrent,
}: {
  kind: "force" | "tech";
  label: string;
  pool: Character["forcePoints"];
  max: number;
  onCurrent: (current: number) => void;
}) {
  const { current } = pool;
  if (max <= 0 && current <= 0) return null;
  const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 100;
  // Regaining stops at the maximum, without pulling down a total already set above it.
  const change = (d: number) =>
    onCurrent(d < 0 ? Math.max(0, current + d) : Math.max(current, Math.min(max, current + d)));

  return (
    <div className="health-row">
      <div className={`health-bar-track ${kind}-bar-track`}>
        <div className="point-bar-fill" style={{ width: `${pct}%` }} />
        <div className="health-bar-label">
          {current} / {max} {label} Points
        </div>
      </div>
      <div className="health-bar-controls">
        {STEPS.map((d) => (
          <button
            key={d}
            type="button"
            className="btn btn-secondary btn-small"
            aria-label={`${d > 0 ? "Regain" : "Spend"} ${Math.abs(d)} ${label} points`}
            onClick={() => change(d)}
          >
            {d > 0 ? `+${d}` : `−${-d}`}
          </button>
        ))}
      </div>
    </div>
  );
}

// Shown only at 0 HP. Tapping the last filled circle unfills it.
function DeathSaveRow({
  kind,
  count,
  onSet,
}: {
  kind: "Successes" | "Failures";
  count: number;
  onSet: (n: number) => void;
}) {
  return (
    <div className={`death-saves-row death-${kind.toLowerCase()}`}>
      <span>{kind}</span>
      <div className="death-save-pips">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            className={`pip ${n <= count ? "pip-filled" : ""}`}
            aria-pressed={n <= count}
            aria-label={`${kind} ${n}`}
            onClick={() => onSet(n === count ? n - 1 : n)}
          />
        ))}
      </div>
    </div>
  );
}

export default function HealthBar({ character, update }: Props) {
  const max = effectiveMaxHp(character);
  const pct = max > 0 ? Math.max(0, Math.min(100, (character.currentHp / max) * 100)) : 0;
  const state = pct <= 25 ? "health-critical" : pct <= 50 ? "health-wounded" : "health-healthy";
  const temp = character.tempHp;
  const tempPct = max > 0 ? Math.min(100, (temp / max) * 100) : temp > 0 ? 100 : 0;
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<"damage" | "heal">("damage");
  const [detailsOpen, setDetailsOpen] = useState(false);

  const { successes, failures } = character.deathSaves;
  const down = max > 0 && character.currentHp <= 0;

  // Any healing, from here, a rest or the popup, wipes the death saves.
  useEffect(() => {
    if (character.currentHp > 0 && (successes || failures)) update("deathSaves", { successes: 0, failures: 0 });
  }, [character.currentHp, successes, failures, update]);

  function damage(n: number) {
    const next = applyDamage(character.currentHp, temp, n);
    update("tempHp", next.tempHp);
    update("currentHp", next.currentHp);
  }

  function adjust(delta: number) {
    if (delta < 0) damage(-delta);
    else update("currentHp", applyHealing(character.currentHp, max, delta));
  }

  function applyAmount() {
    const n = Math.floor(Number(amount));
    if (!(n > 0)) return;
    adjust(mode === "damage" ? -n : n);
    setAmount("");
  }

  const bonusSources = activeHpBonusSources(character);

  return (
    <div className={`health-bar-wrap ${state}`}>
      <div className="health-row">
        <button type="button" className="health-bar-track" onClick={() => setDetailsOpen(true)} aria-label="Hit point details">
          <div className="health-bar-fill" style={{ width: `${pct}%` }} />
          <div className="health-bar-label">
            {character.currentHp} / {max} HP <span className="health-bar-hint">details</span>
          </div>
        </button>
        <div className="health-bar-controls">
          {STEPS.map((d) => (
            <button key={d} type="button" className="btn btn-secondary btn-small" onClick={() => adjust(d)}>
              {d > 0 ? `+${d}` : `−${-d}`}
            </button>
          ))}
        </div>
      </div>

      {down && (
        <div className="death-saves">
          <div className="death-saves-title">
            {failures >= 3 ? "Dead" : successes >= 3 ? "Stable" : "Death Saves"}
          </div>
          <DeathSaveRow
            kind="Successes"
            count={successes}
            onSet={(n) => update("deathSaves", { ...character.deathSaves, successes: n })}
          />
          <DeathSaveRow
            kind="Failures"
            count={failures}
            onSet={(n) => update("deathSaves", { ...character.deathSaves, failures: n })}
          />
        </div>
      )}

      <form
        className="health-amount"
        onSubmit={(e) => {
          e.preventDefault();
          applyAmount();
        }}
      >
        <div className="health-mode" role="group" aria-label="Damage or healing">
          {(["damage", "heal"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              className={`btn btn-small ${mode === m ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setMode(m)}
            >
              {m === "damage" ? "Damage" : "Healing"}
            </button>
          ))}
        </div>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          placeholder="Amount"
          aria-label={mode === "damage" ? "Damage amount" : "Healing amount"}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <button type="submit" className="btn btn-primary btn-small" disabled={!(Number(amount) > 0)}>
          Apply
        </button>
      </form>

      <div className="health-row">
        <div className="health-bar-track temp-bar-track">
          <div className="temp-bar-fill" style={{ width: `${tempPct}%` }} />
          <div className="health-bar-label">{temp} Temp HP</div>
        </div>
        <div className="health-bar-controls">
          {STEPS.map((d) => (
            <button
              key={d}
              type="button"
              className="btn btn-secondary btn-small"
              aria-label={`${d > 0 ? "Gain" : "Lose"} ${Math.abs(d)} temporary HP`}
              onClick={() => update("tempHp", Math.max(0, temp + d))}
            >
              {d > 0 ? `+${d}` : `−${-d}`}
            </button>
          ))}
        </div>
      </div>

      <PointBar
        kind="force"
        label="Force"
        pool={character.forcePoints}
        max={character.forcePoints.max}
        onCurrent={(current) => update("forcePoints", { ...character.forcePoints, current })}
      />
      <PointBar
        kind="tech"
        label="Tech"
        pool={character.techPoints}
        max={effectiveTechPointMax(character)}
        onCurrent={(current) => update("techPoints", { ...character.techPoints, current })}
      />

      {detailsOpen && (
        <Modal
          title="Hit Points & Hit Dice"
          onClose={() => setDetailsOpen(false)}
          footer={
            <button className="btn btn-primary" onClick={() => setDetailsOpen(false)}>
              Done
            </button>
          }
        >
          <div className="hp-grid">
            <div className="field">
              <label htmlFor="max-hp">Rolled HP total</label>
              <NumberInput id="max-hp" value={character.maxHp} onValue={(n) => update("maxHp", n)} min={0} />
            </div>
            <div className="field">
              <label>Max HP</label>
              <div className="readonly-box">{max}</div>
            </div>
          </div>
          <p className="section-hint">
            Enter only your hit die rolls added together (the full die at 1st level). Constitution, feats and features
            are added for you.
          </p>
          {bonusSources.map((s) => (
            <p key={s.label} className="section-hint">
              {s.label}: {s.amount >= 0 ? "+" : "−"}
              {Math.abs(s.amount)}
            </p>
          ))}
          <div className="hp-grid">
            <div className="field">
              <label htmlFor="current-hp">Current HP</label>
              <NumberInput id="current-hp" value={character.currentHp} onValue={(n) => update("currentHp", n)} min={0} />
            </div>
            <div className="field">
              <label htmlFor="temp-hp">Temp HP</label>
              <NumberInput id="temp-hp" value={temp} onValue={(n) => update("tempHp", n)} min={0} />
            </div>
          </div>
          <div className="hp-grid">
            {isMulticlass(character) ? (
              hitDiceStatus(character.hitDiceTotal, character.hitDiceRemaining).map((d, pool) => {
                const owner = classViews(character)[pool]?.classAppliedName ?? "";
                return (
                  <div className="field" key={pool}>
                    <label htmlFor={`hit-dice-${pool}`}>
                      {owner} d{d.sides} left (of {d.total})
                    </label>
                    <NumberInput
                      id={`hit-dice-${pool}`}
                      min={0}
                      max={d.total}
                      value={d.left}
                      onValue={(n) =>
                        update(
                          "hitDiceRemaining",
                          setHitDiceLeft(character.hitDiceTotal, character.hitDiceRemaining, pool, n)
                        )
                      }
                    />
                  </div>
                );
              })
            ) : (
              <>
            <div className="field">
              <label htmlFor="hit-dice-total">Hit Dice (Max)</label>
              <input
                id="hit-dice-total"
                type="text"
                value={character.hitDiceTotal}
                onChange={(e) => update("hitDiceTotal", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="hit-dice-remaining">Hit Dice (Remaining)</label>
              <input
                id="hit-dice-remaining"
                type="text"
                value={character.hitDiceRemaining}
                onChange={(e) => update("hitDiceRemaining", e.target.value)}
              />
            </div>
              </>
            )}
          </div>
          {!isMulticlass(character) && (
            <p className="section-hint">Multiclassed? List each die size, for example 3d10 + 2d6.</p>
          )}
        </Modal>
      )}
    </div>
  );
}
