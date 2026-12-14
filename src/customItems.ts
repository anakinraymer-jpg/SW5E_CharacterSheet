// Custom items: homebrew or one-off weapons, armor, shields and gear. A reusable library lives in
// localStorage ("sw5e-custom-items"); when added to a character the definition is copied onto the
// Weapon/EquipmentItem row (`custom`), so the character keeps working on another device or after
// the library entry is edited or deleted.
//
// Custom armor and weapons plug into the existing name-based lookups (armorCatalogMatch,
// WEAPON_LOOKUP) through a registry that CharacterSheet refreshes from the open character
// (syncCustomRegistry in weaponLogic.ts), so Defense, the equip lists and to-hit all work unchanged.

import type { ArmorCatalogEntry } from "./data/armor";
import type { AbilityKey, AbilityScores, Character, CustomItem, CustomItemAbility, Weapon } from "./types";
import { emptyAbilities0 } from "./types";

const STORAGE_KEY = "sw5e-custom-items";

export const customArmor = new Map<string, ArmorCatalogEntry>();

export function loadCustomItemLibrary(): CustomItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((i) => i && typeof i.id === "string" && typeof i.name === "string") : [];
  } catch {
    return [];
  }
}

export function saveCustomItemLibrary(items: CustomItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // storage unavailable: the library just won't persist
  }
}

export function newCustomItem(): CustomItem {
  return { id: crypto.randomUUID(), name: "", kind: "gear", weight: 0, notes: "" };
}

export function armorEntryFor(item: CustomItem, name = item.name): ArmorCatalogEntry | null {
  if (item.kind !== "armor" && item.kind !== "shield") return null;
  const base = Math.max(0, Math.round(item.baseAc ?? (item.kind === "shield" ? 2 : 10)));
  let ac: string;
  if (item.kind === "shield") ac = `+${base}`;
  else if (item.dexMode === "full") ac = `${base} + Dex modifier`;
  else if (item.dexMode === "max") ac = `${base} + Dex modifier (max ${Math.max(0, Math.round(item.dexMax ?? 2))})`;
  else ac = `${base}`;
  return {
    name,
    type: item.kind === "shield" ? "Shield" : (item.armorType ?? "Light"),
    property: item.property ?? "",
    cost: 0,
    weight: item.weight,
    ac,
    stealth: "-",
  };
}

export function weaponEntryFor(item: CustomItem, name = item.name) {
  return {
    name,
    type: item.weaponStyle === "ranged" ? "Custom Blaster" : "Custom Melee",
    property: item.property ?? "",
    cost: 0,
    weight: item.weight,
    damage: item.damage ?? "",
  };
}

export function equippedCustom(c: Character): CustomItem[] {
  return [
    ...c.equipment.filter((i) => i.equipped && i.custom).map((i) => i.custom as CustomItem),
    ...c.weapons.filter((w) => w.equipped && w.custom).map((w) => w.custom as CustomItem),
  ];
}

// Passive abilities of equipped items (activated ones are toggles; see activeEffects.ts).
export function passiveItemAbilities(c: Character): { item: CustomItem; ability: CustomItemAbility }[] {
  return equippedCustom(c).flatMap((item) =>
    (item.abilities ?? []).filter((a) => !a.active).map((ability) => ({ item, ability }))
  );
}

export function customAcBonuses(c: Character): { label: string; amount: number }[] {
  return [
    ...equippedCustom(c)
      .filter((i) => i.acBonus)
      .map((i) => ({ label: i.name, amount: i.acBonus as number })),
    ...passiveItemAbilities(c)
      .filter((x) => x.ability.acBonus)
      .map((x) => ({ label: `${x.item.name}: ${x.ability.name}`, amount: x.ability.acBonus as number })),
  ];
}

export function customSpeedSources(c: Character): { label: string; amount: number }[] {
  return [
    ...equippedCustom(c)
      .filter((i) => i.speedBonus)
      .map((i) => ({ label: i.name, amount: i.speedBonus as number })),
    ...passiveItemAbilities(c)
      .filter((x) => x.ability.speedBonus)
      .map((x) => ({ label: `${x.item.name}: ${x.ability.name}`, amount: x.ability.speedBonus as number })),
  ];
}

export const chargeKey = (itemId: string, abilityId: string) => `item-${itemId}-${abilityId}`;

export interface ItemCharge {
  key: string;
  label: string;
  item: string;
  refresh: "Short Rest" | "Long Rest";
  max: number;
  current: number;
}

function chargesOf(c: Character, items: CustomItem[]): ItemCharge[] {
  const out = new Map<string, ItemCharge>();
  for (const item of items) {
    for (const a of item.abilities ?? []) {
      const max = a.uses ?? 0;
      if (max <= 0) continue;
      const key = chargeKey(item.id, a.id);
      const spent = c.itemUsesSpent?.[key] ?? 0;
      out.set(key, {
        key,
        label: a.name || item.name,
        item: item.name,
        refresh: a.refresh === "Short Rest" ? "Short Rest" : "Long Rest",
        max,
        current: Math.max(0, max - spent),
      });
    }
  }
  return [...out.values()];
}

// Limited-use abilities of equipped items. Two copies of one item share a pool.
export function itemCharges(c: Character): ItemCharge[] {
  return chargesOf(c, equippedCustom(c));
}

export function setItemCharge(c: Character, key: string, current: number): Character {
  const charge = itemCharges(c).find((x) => x.key === key);
  if (!charge) return c;
  const spent = Math.max(0, Math.min(charge.max, charge.max - current));
  return { ...c, itemUsesSpent: { ...c.itemUsesSpent, [key]: spent } };
}

// A long rest refills everything; a short rest only short-rest charges, equipped or not.
export function refillItemCharges(c: Character, kind: "short" | "long"): Record<string, number> {
  if (kind === "long") return {};
  const owned = [...c.equipment, ...c.weapons].flatMap((row) => (row.custom ? [row.custom] : []));
  const spent = { ...c.itemUsesSpent };
  for (const charge of chargesOf(c, owned)) {
    if (charge.refresh === "Short Rest") delete spent[charge.key];
  }
  return spent;
}

// Force/Tech attack and save DC bonuses from equipped items, with per-item lines for the breakdown.
export function customCastingBonus(c: Character) {
  const out = {
    forceAttack: 0,
    forceDc: 0,
    techAttack: 0,
    techDc: 0,
    lines: { forceAttack: [] as string[], forceDc: [] as string[], techAttack: [] as string[], techDc: [] as string[] },
  };
  for (const i of equippedCustom(c)) {
    const add = (key: "forceAttack" | "forceDc" | "techAttack" | "techDc", n: number | undefined) => {
      if (!n) return;
      out[key] += n;
      out.lines[key].push(`${i.name}: ${n > 0 ? "+" : ""}${n}`);
    };
    add("forceAttack", i.forceAttackBonus);
    add("forceDc", i.forceDcBonus);
    add("techAttack", i.techAttackBonus);
    add("techDc", i.techDcBonus);
  }
  return out;
}

// Powers granted by equipped items (deduped by name), with the item that grants them.
export function grantedItemPowers(c: Character): { name: string; type: "Force" | "Tech"; from: string }[] {
  const seen = new Set<string>();
  const out: { name: string; type: "Force" | "Tech"; from: string }[] = [];
  for (const i of equippedCustom(c)) {
    for (const p of i.powers ?? []) {
      const key = p.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ name: p.name, type: p.type, from: i.name });
    }
  }
  return out;
}

export function customAbilityTotals(c: Character): AbilityScores {
  const total = emptyAbilities0();
  for (const item of equippedCustom(c)) {
    for (const [k, v] of Object.entries(item.abilityBonus ?? {})) {
      if (v) total[k as AbilityKey] += v;
    }
  }
  return total;
}

// A weapon's own enchantment: counts whether or not it is currently equipped.
export function customWeaponBonus(w: Weapon): { attack: number; damage: number; lines: string[] } {
  const attack = w.custom?.attackBonus ?? 0;
  const damage = w.custom?.damageBonus ?? 0;
  const lines: string[] = [];
  if (attack) lines.push(`${w.custom?.name}: ${attack > 0 ? "+" : ""}${attack} attack`);
  if (damage) lines.push(`${w.custom?.name}: ${damage > 0 ? "+" : ""}${damage} damage`);
  return { attack, damage, lines };
}

// True when equipping the item changes anything on the sheet (so gear needs an Equipped box).
export function hasEquipEffects(i: CustomItem): boolean {
  return Boolean(
    i.acBonus ||
      i.speedBonus ||
      i.forceDcBonus ||
      i.forceAttackBonus ||
      i.techDcBonus ||
      i.techAttackBonus ||
      i.powers?.length ||
      i.abilities?.length ||
      Object.values(i.abilityBonus ?? {}).some(Boolean)
  );
}

export function customItemSummary(item: CustomItem): string {
  const parts: string[] = [];
  if (item.kind === "weapon") parts.push(item.damage || "weapon");
  else if (item.kind === "armor" || item.kind === "shield") parts.push(`AC ${armorEntryFor(item)?.ac}`);
  else parts.push("gear");
  if (item.attackBonus) parts.push(`${item.attackBonus > 0 ? "+" : ""}${item.attackBonus} attack`);
  if (item.damageBonus) parts.push(`${item.damageBonus > 0 ? "+" : ""}${item.damageBonus} damage`);
  if (item.acBonus) parts.push(`${item.acBonus > 0 ? "+" : ""}${item.acBonus} AC`);
  if (item.speedBonus) parts.push(`${item.speedBonus > 0 ? "+" : ""}${item.speedBonus} ft speed`);
  if (item.forceDcBonus) parts.push(`${item.forceDcBonus > 0 ? "+" : ""}${item.forceDcBonus} Force DC`);
  if (item.techDcBonus) parts.push(`${item.techDcBonus > 0 ? "+" : ""}${item.techDcBonus} Tech DC`);
  if (item.powers?.length) parts.push(`${item.powers.length} power${item.powers.length > 1 ? "s" : ""}`);
  if (item.abilities?.length) parts.push(`${item.abilities.length} abilit${item.abilities.length > 1 ? "ies" : "y"}`);
  for (const [k, v] of Object.entries(item.abilityBonus ?? {})) {
    if (v) parts.push(`${v > 0 ? "+" : ""}${v} ${k.toUpperCase()}`);
  }
  return parts.join(" · ");
}
