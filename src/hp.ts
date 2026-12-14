// Damage, healing and hit dice. Hit dice are stored as text ("5d8"), or several pools for a
// multiclassed character ("3d10 + 2d6"), so different die sizes are tracked separately.

export interface HitDicePool {
  count: number;
  sides: number;
}

export function parseHitDicePools(text: string): HitDicePool[] {
  return [...text.matchAll(/(\d+)\s*d\s*(\d+)/gi)].map((m) => ({ count: Number(m[1]), sides: Number(m[2]) }));
}

export function formatHitDicePools(pools: HitDicePool[]): string {
  return pools.map((p) => `${p.count}d${p.sides}`).join(" + ");
}

// Every die size in the total, with how many of each are still unspent.
export function hitDiceStatus(total: string, remaining: string): { sides: number; total: number; left: number }[] {
  const sum = (pools: HitDicePool[], sides: number) =>
    pools.filter((p) => p.sides === sides).reduce((n, p) => n + p.count, 0);
  const all = parseHitDicePools(total);
  const rest = parseHitDicePools(remaining);
  return [...new Set(all.map((p) => p.sides))].map((sides) => ({
    sides,
    total: sum(all, sides),
    left: Math.min(sum(all, sides), sum(rest, sides)),
  }));
}

// The "remaining" text after spending one die of this size.
export function spendHitDie(total: string, remaining: string, sides: number): string {
  return formatHitDicePools(
    hitDiceStatus(total, remaining).map((s) => ({ sides: s.sides, count: s.sides === sides ? Math.max(0, s.left - 1) : s.left }))
  );
}

// Damage comes out of temporary HP first; neither goes below 0.
export function applyDamage(currentHp: number, tempHp: number, amount: number) {
  const fromTemp = Math.min(tempHp, amount);
  return { tempHp: tempHp - fromTemp, currentHp: Math.max(0, currentHp - (amount - fromTemp)) };
}

// Healing stops at Max HP and never spills into temporary HP.
export function applyHealing(currentHp: number, max: number, amount: number) {
  const ceiling = max > 0 ? max : Infinity;
  return Math.max(currentHp, Math.min(ceiling, currentHp + amount));
}
