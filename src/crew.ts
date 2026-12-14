// Crew roles (stage 4): deployment ranks, prestige, maneuvers and ventures on the character, and who
// sits where on the ship. The catalog (data/starshipCrew.ts) is loaded on demand, so nothing here
// imports it.
import { classViews } from "./multiclass";
import type { Character, SkillName } from "./types";
import { abilityModifier, proficiencyBonus } from "./utils";

export interface DeploymentData {
  name: string;
  maneuverName: string;
  features: { rank: number; name: string; text: string }[];
  maneuvers: { name: string; location: string; text: string }[];
}
export interface VentureData {
  name: string;
  requires: string;
  text: string;
}
export interface CrewOptionData {
  name: string;
  text: string;
}

export const DEPLOYMENTS = ["Coordinator", "Gunner", "Mechanic", "Operator", "Pilot", "Technician"] as const;
export type Deployment = (typeof DEPLOYMENTS)[number];
export type Ranks = Partial<Record<Deployment, number>>;

export interface CrewRole {
  prestige: number;
  ranks: Ranks;
  maneuvers: Partial<Record<Deployment, string[]>>;
  ventures: string[];
  gunningStyles: string[];
  masteries: string[];
  used: Record<string, number>; // limited-use feature -> uses spent
}

export const emptyCrewRole = (): CrewRole => ({ prestige: 0, ranks: {}, maneuvers: {}, ventures: [], gunningStyles: [], masteries: [], used: {} });

export const crewRole = (c: Character): CrewRole => ({ ...emptyCrewRole(), ...c.deployments });

export const totalRanks = (ranks: Ranks) => DEPLOYMENTS.reduce((sum, d) => sum + (ranks[d] ?? 0), 0);

// Prestige needed for the character's nth rank overall: 1, 4, 8, 12, 16, then the step grows by 4.
export function prestigeFor(rank: number): number {
  const early = [0, 1, 4, 8, 12, 16];
  if (rank <= 5) return early[Math.max(0, rank)];
  let total = 16;
  for (let n = 6; n <= rank; n++) total += 4 * (n - 4);
  return total;
}

export function ranksFromPrestige(prestige: number): number {
  let rank = 0;
  while (prestigeFor(rank + 1) <= prestige) rank++;
  return rank;
}

export const maneuversKnown = (rank: number) => (rank > 0 ? rank + 1 : 0);
export const techDie = (rank: number) => ["", "d4", "d6", "d8", "d10", "d12"][rank] ?? "";

// Features with a limited number of uses, refilled by a rest.
const LIMITED: { deployment: Deployment; rank: number; name: string; rest: "short" | "long"; uses: (rank: number, proficiency: number) => number }[] = [
  { deployment: "Coordinator", rank: 2, name: "Inspiring Display", rest: "long", uses: () => 1 },
  { deployment: "Coordinator", rank: 3, name: "Rallying Cry", rest: "long", uses: () => 1 },
  { deployment: "Coordinator", rank: 4, name: "Commanding Presence", rest: "long", uses: (_, p) => p },
  { deployment: "Gunner", rank: 3, name: "Dependable Gunner", rest: "long", uses: (r) => r },
  { deployment: "Gunner", rank: 5, name: "Maximum Power", rest: "short", uses: () => 1 },
  { deployment: "Mechanic", rank: 3, name: "Dependable Tech", rest: "short", uses: () => 1 },
  { deployment: "Mechanic", rank: 5, name: "Paragon Tech", rest: "short", uses: () => 1 },
  { deployment: "Mechanic", rank: 5, name: "Supreme Boost", rest: "short", uses: () => 1 },
  { deployment: "Operator", rank: 2, name: "System Disturbance", rest: "long", uses: (r) => r },
  { deployment: "Operator", rank: 5, name: "Overload Systems", rest: "short", uses: () => 1 },
  { deployment: "Pilot", rank: 4, name: "That's a Good Trick", rest: "long", uses: () => 1 },
  { deployment: "Pilot", rank: 5, name: "Pilot Extraordinaire", rest: "short", uses: () => 1 },
  { deployment: "Pilot", rank: 3, name: "Dependable Pilot", rest: "long", uses: (r) => r },
  { deployment: "Technician", rank: 3, name: "Dependable Damage Control", rest: "short", uses: () => 1 },
  { deployment: "Technician", rank: 5, name: "Supreme Save", rest: "long", uses: () => 1 },
];

// Leader Extraordinaire (Coordinator 5) lets the Coordinator's own features refill on a short rest.
const restFor = (l: (typeof LIMITED)[number], ranks: Ranks) =>
  l.deployment === "Coordinator" && (ranks.Coordinator ?? 0) >= 5 ? "short" : l.rest;

export function limitedUses(c: Character): { name: string; max: number; left: number; rest: "short" | "long" }[] {
  const role = crewRole(c);
  return LIMITED.filter((l) => (role.ranks[l.deployment] ?? 0) >= l.rank).map((l) => {
    const max = l.uses(role.ranks[l.deployment]!, proficiencyBonus(c.level));
    return { name: l.name, max, left: Math.max(0, max - (role.used[l.name] ?? 0)), rest: restFor(l, role.ranks) };
  });
}

export function restCrewRole(c: Character, kind: "short" | "long"): CrewRole | undefined {
  if (!c.deployments) return undefined;
  const used = { ...c.deployments.used };
  for (const l of LIMITED) if (kind === "long" || restFor(l, crewRole(c).ranks) === "short") delete used[l.name];
  return { ...c.deployments, used };
}

// Why this character can't take a venture. Wording it can't judge is left for the reader.
export function unmetVenture(venture: VentureData, c: Character): string[] {
  const role = crewRole(c);
  const unmet: string[] = [];
  for (const part of venture.requires.split(";").map((p) => p.trim()).filter(Boolean)) {
    const levels = part.match(/at least (\d+) levels? in (\w+)/i);
    const ranks = part.match(/at least (\d+) ranks? in (\w+)/i);
    const overall = part.match(/^Rank (\d)$/i);
    if (levels) {
      const has = classViews(c).find((v) => v.classAppliedName.toLowerCase() === levels[2].toLowerCase())?.level ?? 0;
      if (has < Number(levels[1])) unmet.push(part);
    } else if (ranks) {
      const name = DEPLOYMENTS.find((d) => d.toLowerCase() === ranks[2].toLowerCase());
      if (name && (role.ranks[name] ?? 0) < Number(ranks[1])) unmet.push(part);
    } else if (overall) {
      if (totalRanks(role.ranks) < Number(overall[1])) unmet.push(part);
    } else if (/ability to cast/i.test(part)) {
      const force = /force/i.test(part) && c.forcePoints.max > 0;
      const tech = /tech/i.test(part) && c.techPoints.max > 0;
      if (!force && !tech) unmet.push(part);
    } else if (/^Spacecasting(, \w+)?$/i.test(part) && !role.ventures.some((v) => v.toLowerCase() === part.toLowerCase())) {
      unmet.push(part);
    }
  }
  return unmet;
}

// --- Ship stations ---

export interface CrewSheet {
  name: string;
  proficiency: number; // 0 without any deployment rank
  dex: number; // modifier
  piloting: number;
  ranks: Ranks;
  gunningStyles: string[];
}

export interface ShipCrew extends CrewSheet {
  id: string;
  characterId?: string; // a character saved on this device; the fields above are its last known values
  station: Deployment | "";
}

export function skillTotal(c: Character, skill: SkillName, ability: keyof Character["abilities"]): number {
  const state = c.skills[skill];
  const pb = proficiencyBonus(c.level);
  return abilityModifier(c.abilities[ability]) + (state.proficient ? pb : 0) + (state.expertise ? pb : 0);
}

export function crewSheet(c: Character): CrewSheet {
  const role = crewRole(c);
  return {
    name: c.name || "Unnamed",
    proficiency: totalRanks(role.ranks) > 0 ? proficiencyBonus(c.level) : 0,
    dex: abilityModifier(c.abilities.dex),
    piloting: skillTotal(c, "Piloting", "int"),
    ranks: role.ranks,
    gunningStyles: role.gunningStyles,
  };
}

// Crew who are saved characters follow their sheet; typed-in crew keep what was typed.
export function resolveCrew(crew: ShipCrew[], characters: Character[]): ShipCrew[] {
  return crew.map((m) => {
    const c = m.characterId ? characters.find((x) => x.id === m.characterId) : undefined;
    return c ? { ...m, ...crewSheet(c) } : m;
  });
}
