import type { Character } from "./types";
import { ARCHETYPES_CATALOG as ARCHETYPES_CATALOG_PHB } from "./data/archetypeDetails";
import { ARCHETYPES_CATALOG_EC } from "./data/archetypeDetailsEC";
import { grantedLanguagesFromFeat, grantedProficienciesFromFeat } from "./featLogic";
import { grantedProficienciesFromSubChoices, grantedLanguagesFromSubChoices } from "./classFeatureLogic";
import { grantedLanguagesFromArchetypeFeatures, grantedProficienciesFromArchetypeFeatures } from "./classLogic";

import { classViews } from "./multiclass";

const ARCHETYPES_CATALOG = [...ARCHETYPES_CATALOG_PHB, ...ARCHETYPES_CATALOG_EC];

export function grantedLanguages(character: Character): string[] {
  const out = [...character.speciesGrantedLanguages, ...character.backgroundGrantedLanguages];
  for (const feat of character.feats) {
    out.push(...grantedLanguagesFromFeat(feat));
  }
  out.push(...grantedLanguagesFromSubChoices(character));
  for (const view of classViews(character)) {
    const archetypeEntry = ARCHETYPES_CATALOG.find((a) => a.name === view.archetypeAppliedName);
    out.push(...grantedLanguagesFromArchetypeFeatures(view, archetypeEntry));
  }
  return [...new Set(out)];
}

export function grantedProficiencies(character: Character): string[] {
  const out = [...character.speciesGrantedProficiencies];
  for (const feat of character.feats) {
    out.push(...grantedProficienciesFromFeat(feat));
  }
  out.push(...grantedProficienciesFromSubChoices(character));
  for (const view of classViews(character)) {
    out.push(...view.classGrantedProficiencies);
    const archetypeEntry = ARCHETYPES_CATALOG.find((a) => a.name === view.archetypeAppliedName);
    out.push(...grantedProficienciesFromArchetypeFeatures(view, archetypeEntry));
  }
  out.push(...character.backgroundGrantedProficiencies);
  return [...new Set(out)];
}
