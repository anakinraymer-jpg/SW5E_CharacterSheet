import { useState } from "react";
import type { Character } from "../types";
import { effectiveMaxHp } from "../classFeatureLogic";
import { applyHealing, hitDiceStatus, setHitDiceLeft } from "../hp";
import { classViews, isMulticlass } from "../multiclass";
import { abilityModifier, formatModifier } from "../utils";
import Modal from "./Modal";

interface Props {
  character: Character;
  update: <K extends keyof Character>(key: K, value: Character[K]) => void;
  onCancel: () => void;
  onFinish: () => void;
}

export default function ShortRestDialog({ character, update, onCancel, onFinish }: Props) {
  const [roll, setRoll] = useState("");
  const [last, setLast] = useState("");
  const conMod = abilityModifier(character.abilities.con);
  const max = effectiveMaxHp(character);
  const dice = hitDiceStatus(character.hitDiceTotal, character.hitDiceRemaining);
  const available = dice.reduce((n, d) => n + d.left, 0);
  const total = dice.reduce((n, d) => n + d.total, 0);

  // Multiclassed, each pool belongs to a class, in order.
  const owners = isMulticlass(character) ? classViews(character).map((v) => v.classAppliedName) : [];

  // Spends one die: the typed roll if there is one, otherwise the sheet rolls it.
  function spend(pool: number) {
    const { sides, left } = dice[pool];
    const typed = Math.floor(Number(roll));
    const rolled = typed >= 1 && typed <= sides ? typed : 1 + Math.floor(Math.random() * sides);
    const healed = applyHealing(character.currentHp, max, Math.max(0, rolled + conMod));
    setLast(`Rolled ${rolled} on a d${sides} ${formatModifier(conMod)}: healed ${healed - character.currentHp}.`);
    update("currentHp", healed);
    update("hitDiceRemaining", setHitDiceLeft(character.hitDiceTotal, character.hitDiceRemaining, pool, left - 1));
    setRoll("");
  }

  return (
    <Modal
      title="Short Rest"
      onClose={onCancel}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={onFinish}>
            Finish short rest
          </button>
        </>
      }
    >
      <p>
        {character.currentHp} / {max} HP
      </p>
      <p>
        Hit Dice: <strong>{available} available</strong>, {total - available} used
      </p>
      <p className="section-hint">
        Spend as many as you like. Each heals the roll {formatModifier(conMod)} (Constitution). Rolled your own die?
        Type it first; leave the box empty and the sheet rolls for you.
      </p>
      <div className="field">
        <label htmlFor="hit-die-roll">My roll (optional)</label>
        <input
          id="hit-die-roll"
          type="number"
          inputMode="numeric"
          min={1}
          value={roll}
          onChange={(e) => setRoll(e.target.value)}
        />
      </div>
      <div className="choice-selects">
        {dice.map((d, i) => (
          <button
            key={i}
            type="button"
            className="btn btn-secondary"
            disabled={d.left === 0 || (Number(roll) > d.sides)}
            onClick={() => spend(i)}
          >
            Spend {owners[i] ? `${owners[i]} ` : ""}d{d.sides} ({d.left} of {d.total})
          </button>
        ))}
      </div>
      {last && <p>{last}</p>}
    </Modal>
  );
}
