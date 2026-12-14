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

// Each pool in the total (one per class when multiclassed), with how many dice are still unspent.
// "Remaining" lists the pools in the same order; older or hand-typed text is matched by die size.
export function hitDiceStatus(total: string, remaining: string): { sides: number; total: number; left: number }[] {
  const all = parseHitDicePools(total);
  const rest = parseHitDicePools(remaining);
  if (rest.length === all.length && all.every((p, i) => rest[i].sides === p.sides)) {
    return all.map((p, i) => ({ sides: p.sides, total: p.count, left: Math.min(p.count, rest[i].count) }));
  }
  const unused = new Map<number, number>();
  for (const p of rest) unused.set(p.sides, (unused.get(p.sides) ?? 0) + p.count);
  return all.map((p) => {
    const left = Math.min(p.count, unused.get(p.sides) ?? 0);
    unused.set(p.sides, (unused.get(p.sides) ?? 0) - left);
    return { sides: p.sides, total: p.count, left };
  });
}

// The "remaining" text with one pool's unspent count changed.
export function setHitDiceLeft(total: string, remaining: string, pool: number, left: number): string {
  return formatHitDicePools(
    hitDiceStatus(total, remaining).map((s, i) => ({
      sides: s.sides,
      count: i === pool ? Math.max(0, Math.min(s.total, left)) : s.left,
    }))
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
