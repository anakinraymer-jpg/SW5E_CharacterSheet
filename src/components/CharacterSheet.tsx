import { useEffect, useMemo, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type {
  AbilityKey,
  ArchetypeEntry,
  BackgroundEntry,
  BackgroundSelections,
  Character,
  ClassEntry,
  ClassSelections,
  CombatFeature,
  EquipmentItem,
  Power,
  SkillName,
  SpeciesEntry,
  SpeciesSelections,
  Valuable,
  Weapon,
} from "../types";
import { saveCharacter, exportCharacter } from "../storage";
import { SPECIES_CATALOG as SPECIES_CATALOG_PHB } from "../data/species";
import { SPECIES_CATALOG_EC } from "../data/speciesEC";
import { SPECIES_CATALOG_HOMEBREW } from "../data/speciesHomebrew";
import { CLASSES_CATALOG } from "../data/classes";
import { BACKGROUND_CATALOG } from "../data/backgrounds";
import { ARCHETYPES_CATALOG as ARCHETYPES_CATALOG_PHB } from "../data/archetypeDetails";
import { ARCHETYPES_CATALOG_EC } from "../data/archetypeDetailsEC";

const ARCHETYPES_CATALOG = [...ARCHETYPES_CATALOG_PHB, ...ARCHETYPES_CATALOG_EC];
const SPECIES_CATALOG = [...SPECIES_CATALOG_PHB, ...SPECIES_CATALOG_EC, ...SPECIES_CATALOG_HOMEBREW];
import { applySpecies, recalcSpeciesForLevel, revertSpecies, speciesNeedsChoices } from "../speciesLogic";
import { applyBackground, backgroundNeedsChoices, revertBackground } from "../backgroundLogic";
import {
  applyArchetype,
  applyArchetypeCapstoneChoice,
  applyArchetypeFeatureChoice,
  applyAsi,
  markAsiFeat,
  releaseAsiFeat,
  applyClass,
  applyClassCapstoneChoice,
  classNeedsChoices,
  pendingArchetypeCapstone,
  pendingArchetypeChoice,
  pendingArchetypeFeatureChoice,
  pendingAsiLevel,
  pendingClassCapstone,
  recalcArchetypeFeatureChoices,
  recalcArchetypeForLevel,
  recalcClassForLevel,
  recalcMulticlass,
  addClass,
  levelUp,
  setClassLevel,
  removeClass,
  revertArchetype,
  revertAsisAboveLevel,
  revertClass,
} from "../classLogic";
import IdentitySection from "./IdentitySection";
import LevelUpDialog from "./LevelUpDialog";
import { classViews, classViewOf, isMulticlass, slotOfClass, viewForSlot, withSlot, type SlotIndex } from "../multiclass";
import AbilityScores from "./AbilityScores";
import SkillsSection from "./SkillsSection";
import CombatSection from "./CombatSection";
import WeaponsSection from "./WeaponsSection";
import PowersSection from "./PowersSection";
import EquipmentSection from "./EquipmentSection";
import BackstorySection from "./BackstorySection";
import TraitsFeaturesSection from "./TraitsFeaturesSection";
import CompanionSection, { NATURE_OPTIONS, natureDetails } from "./CompanionSection";
import { createCompanion } from "../companionLogic";
import LegendSection from "./LegendSection";
import { SimpleCard, SimpleModal } from "./SimpleCard";
import { SimpleIdentity, SimpleWeapons } from "./SimpleViews";
import { castingStats } from "../castingStats";
import {
  abilitiesSummary,
  characterDataSummary,
  combatSummary,
  equipmentSummary,
  featsSummary,
  notesSummary,
  powersSummary,
  skillsSummary,
  traitsSummary,
  companionSummary,
  modificationsSummary,
  craftingSummary,
} from "../simpleSummaries";
import ModificationsSection from "./ModificationsSection";
import { modDiscipline } from "../modifications";
import CraftingSection from "./CraftingSection";
import { craftingTools } from "../crafting";

type FocusView = "all" | "combat" | "roleplay";
const FOCUS_SECTIONS: Record<Exclude<FocusView, "all">, SectionId[]> = {
  combat: ["abilities", "combat", "modifications", "powers", "feats", "classFeatures", "weapons", "companion"],
  roleplay: ["abilities", "skills", "feats", "equipment", "crafting", "backstory", "traitsFeatures", "companion"],
};

type SimpleKey = SectionId | "identity" | "characterData" | "notes";
import SpeciesChoiceDialog from "./SpeciesChoiceDialog";
import BackgroundChoiceDialog from "./BackgroundChoiceDialog";
import ClassChoiceDialog from "./ClassChoiceDialog";
import AbilityImprovementDialog from "./AbilityImprovementDialog";
import CapstoneAbilityDialog from "./CapstoneAbilityDialog";
import ClassFeaturesSection from "./ClassFeaturesSection";
import FeatsSection from "./FeatsSection";
import CustomItemDialog from "./CustomItemDialog";
import ShortRestDialog from "./ShortRestDialog";
import { customAbilityTotals, setItemCharge } from "../customItems";
import { syncCustomRegistry } from "../weaponLogic";
import type { CustomItem } from "../types";
import { emptyAbilities0 } from "../types";
import FeatChoiceDialog from "./FeatChoiceDialog";
import ArchetypeChoiceDialog from "./ArchetypeChoiceDialog";
import ArchetypeFeatureChoiceDialog from "./ArchetypeFeatureChoiceDialog";
import ClassSubChoiceDialog from "./ClassSubChoiceDialog";
import ManeuverSwapDialog from "./ManeuverSwapDialog";
import SectionBlock from "./SectionBlock";
import SectionNav from "./SectionNav";
import Modal from "./Modal";
import { applyUpdates, autoRepair, pendingUpdates } from "../characterMigrations";
import HealthBar from "./HealthBar";
import FeatureCounters from "./FeatureCounters";
import StarshipPage from "./StarshipPage";
import ConcentrationBar from "./ConcentrationBar";
import { DefenseBox, InitiativeBox, ProficiencyBonusBox, SpeedBaseBox } from "./StatBoxes";
import {
  DEFAULT_LAYOUT,
  STAT_SECTIONS,
  WIDE_SECTIONS,
  getStoredLayout,
  saveLayout,
  type SectionId,
  type SheetLayout,
} from "../layout";
import { getStoredCollapsedSections, saveCollapsedSections } from "../collapsibleSections";
import { FEATS_CATALOG } from "../data/feats";
import { GEAR_CATALOG } from "../data/gear";
import { addFeat, featNeedsChoices, removeFeat, type FeatSelections } from "../featLogic";
import type { ClassFeature, ClassSubChoiceDef, ClassSubChoicePickDetail, CompanionNature, FeatEntry } from "../types";
import PickerDialog from "./PickerDialog";
import { CLASS_ACCENTS } from "../data/classFeatureChoices";
import {
  applyRest,
  applySubChoicePicks,
  hasBenduAffinity,
  maneuverSwapDef,
  pendingSubChoice,
  recalcClassResources,
  recalcClassSubChoices,
  swapSubChoicePick,
  updateClassResource,
} from "../classFeatureLogic";

interface Props {
  initial: Character;
  onBack: () => void;
}

// The catalog entry of each class in slot order, or null if any class isn't in the catalog.
function classEntries(character: Character): ClassEntry[] | null {
  const entries = classViews(character).map((v) => CLASSES_CATALOG.find((c) => c.name === v.classAppliedName));
  return entries.every(Boolean) ? (entries as ClassEntry[]) : null;
}

export default function CharacterSheet({ initial, onBack }: Props) {
  // Older saves are repaired here (not in the light character list) so the list loads fast.
  const [character, setCharacter] = useState<Character>(() => autoRepair(initial));
  const [pendingSpecies, setPendingSpecies] = useState<SpeciesEntry | null>(null);
  const [pendingBackground, setPendingBackground] = useState<BackgroundEntry | null>(null);
  const [pendingBackgroundSelections, setPendingBackgroundSelections] = useState<BackgroundSelections | null>(null);
  const [pendingClass, setPendingClass] = useState<ClassEntry | null>(null);
  const [levelUpOpen, setLevelUpOpen] = useState(false);
  const [pendingAsi, setPendingAsi] = useState<{ level: number; className: string } | null>(null);
  const [pendingClassCapstoneFeature, setPendingClassCapstoneFeature] = useState<ClassFeature | null>(null);
  const [pendingArchetypeCapstoneFeature, setPendingArchetypeCapstoneFeature] = useState<ClassFeature | null>(null);
  const [pendingFeat, setPendingFeat] = useState<FeatEntry | null>(null);
  // ASI level whose feat is being configured in the feat dialog (cancelling returns to the ASI dialog).
  const [customItemsOpen, setCustomItemsOpen] = useState(false);
  const [shortRestOpen, setShortRestOpen] = useState(false);
  const [asiFeatLevel, setAsiFeatLevel] = useState<number | null>(null);
  const [pendingArchetypeClass, setPendingArchetypeClass] = useState<ClassEntry | null>(null);
  const [pendingSubChoiceDef, setPendingSubChoiceDef] = useState<{ def: ClassSubChoiceDef; needed: number } | null>(
    null
  );
  const [pendingArchetypeFeature, setPendingArchetypeFeature] = useState<ClassFeature | null>(null);
  const [maneuverSwapOpen, setManeuverSwapOpen] = useState(false);
  const [editLayout, setEditLayout] = useState(false);
  const [simpleMode, setSimpleMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("sw5e-simple-mode") === "1";
    } catch {
      return false;
    }
  });
  // Focus view: show only combat-relevant or only roleplay-relevant sections (persisted per device).
  const [page, setPage] = useState<"sheet" | "ship">("sheet");
  const [focusView, setFocusView] = useState<FocusView>(() => {
    try {
      const v = localStorage.getItem("sw5e-focus-view");
      return v === "combat" || v === "roleplay" ? v : "all";
    } catch {
      return "all";
    }
  });
  function pickFocusView(next: FocusView) {
    setFocusView(next);
    try {
      localStorage.setItem("sw5e-focus-view", next);
    } catch {
      // storage unavailable: the choice still works for this session
    }
  }
  // Which Simple-mode card is currently popped open for editing.
  const [openSimple, setOpenSimple] = useState<SimpleKey | null>(null);
  const [companionPickerOpen, setCompanionPickerOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);

  function toggleSimpleMode() {
    setSimpleMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("sw5e-simple-mode", next ? "1" : "0");
      } catch {
        // storage unavailable: the toggle still works for this session
      }
      return next;
    });
    setOpenSimple(null);
  }
  const [layout, setLayout] = useState<SheetLayout>(() => getStoredLayout());
  const [draggedId, setDraggedId] = useState<SectionId | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() =>
    getStoredCollapsedSections()
  );

  function toggleSection(id: string) {
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  useEffect(() => {
    setCharacter(autoRepair(initial));
  }, [initial]);

  useEffect(() => {
    saveCharacter(character);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character]);

  useEffect(() => {
    saveCollapsedSections(collapsedSections);
  }, [collapsedSections]);

  // Custom armor/weapons are looked up by name; refresh that registry before anything renders from it.
  syncCustomRegistry(character);

  // Equipped custom items add to ability scores; keep `abilities` in step with whatever is equipped now.
  useEffect(() => {
    setCharacter((prev) => {
      const want = customAbilityTotals(prev);
      const had = prev.itemAbilityBonus ?? emptyAbilities0();
      const keys = Object.keys(want) as (keyof typeof want)[];
      if (keys.every((k) => want[k] === had[k])) return prev;
      const abilities = { ...prev.abilities };
      for (const k of keys) abilities[k] += want[k] - had[k];
      return { ...prev, abilities, itemAbilityBonus: want };
    });
  }, [character.equipment, character.weapons]);

  const hasBendu = hasBenduAffinity(character);

  // Reactive level engine: recompute class/archetype resources & feature text,
  // revert any ASI above the new level, and surface a pending ASI prompt.
  useEffect(() => {
    const speciesEntry = SPECIES_CATALOG.find((s) => s.name === character.speciesAppliedName);
    if (speciesEntry) {
      setCharacter((prev) => recalcSpeciesForLevel(prev, speciesEntry));
    }
    // Class rules run once per class (two when multiclassed); the first pending prompt wins.
    const views = classViews(character);
    const entries = views.map((v) => CLASSES_CATALOG.find((c) => c.name === v.classAppliedName));
    if (entries[0]) {
      setCharacter((prev) => {
        let next = prev;
        for (let slot = 0; slot < classViews(prev).length; slot++) {
          next = withSlot(next, slot, (v) => revertAsisAboveLevel(v, v.level));
        }
        const found = classEntries(next);
        if (!found) return next;
        return isMulticlass(next) ? recalcMulticlass(next, found) : recalcClassForLevel(next, found[0]);
      });
    }

    let asi: { level: number; className: string } | null = null;
    let archetypeClass: ClassEntry | null = null;
    let classCapstone: ClassFeature | null = null;
    views.forEach((view, i) => {
      const entry = entries[i];
      if (!entry) return;
      const lvl = pendingAsiLevel(view, entry);
      if (lvl && !asi) asi = { level: lvl, className: entry.name };
      if (pendingArchetypeChoice(view, entry)) archetypeClass ??= entry;
      classCapstone ??= pendingClassCapstone(view, entry);
    });
    const nextAsi = asi as { level: number; className: string } | null;
    if (nextAsi?.level !== pendingAsi?.level || nextAsi?.className !== pendingAsi?.className) setPendingAsi(nextAsi);
    if ((archetypeClass as ClassEntry | null)?.name !== pendingArchetypeClass?.name) setPendingArchetypeClass(archetypeClass);
    const nextCapstone = classCapstone as ClassFeature | null;
    if (nextCapstone?.name !== pendingClassCapstoneFeature?.name) setPendingClassCapstoneFeature(nextCapstone);

    let archetypeFeature: ClassFeature | null = null;
    let archetypeCapstone: ClassFeature | null = null;
    views.forEach((view, i) => {
      const archetypeEntry = ARCHETYPES_CATALOG.find((a) => a.name === view.archetypeAppliedName);
      if (!archetypeEntry) return;
      setCharacter((prev) =>
        withSlot(prev, i, (v) =>
          recalcArchetypeFeatureChoices(recalcArchetypeForLevel(v, archetypeEntry), archetypeEntry)
        )
      );
      archetypeFeature ??= pendingArchetypeFeatureChoice(view, archetypeEntry);
      archetypeCapstone ??= pendingArchetypeCapstone(view, archetypeEntry);
    });
    const nextFeature = archetypeFeature as ClassFeature | null;
    if (nextFeature?.name !== pendingArchetypeFeature?.name) setPendingArchetypeFeature(nextFeature);
    const nextArchCapstone = archetypeCapstone as ClassFeature | null;
    if (nextArchCapstone?.name !== pendingArchetypeCapstoneFeature?.name) setPendingArchetypeCapstoneFeature(nextArchCapstone);

    setCharacter((prev) => recalcClassSubChoices(recalcClassResources(prev)));
    const pending = pendingSubChoice(character);
    if (pending && (!pendingSubChoiceDef || pendingSubChoiceDef.def.key !== pending.def.key)) {
      setPendingSubChoiceDef(pending);
    } else if (!pending && pendingSubChoiceDef) {
      setPendingSubChoiceDef(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    character.level,
    character.classAppliedName,
    character.archetypeAppliedName,
    character.asiChoices,
    character.speciesAppliedName,
    character.abilities,
    character.forceCastingAbility,
    // Anything about an extra class that changes what its rules give.
    (character.extraClasses ?? [])
      .map((s) => `${s.level}|${s.classAppliedName}|${s.archetypeAppliedName}|${Object.keys(s.asiChoices)}`)
      .join(),
    hasBendu,
  ]);

  function update<K extends keyof Character>(key: K, value: Character[K]) {
    setCharacter((prev) => ({ ...prev, [key]: value }));
  }

  function updateAbility(key: AbilityKey, value: number) {
    setCharacter((prev) => ({
      ...prev,
      abilities: { ...prev.abilities, [key]: value },
    }));
  }

  function toggleSkillProficiency(skill: SkillName) {
    setCharacter((prev) => ({
      ...prev,
      skills: {
        ...prev.skills,
        [skill]: {
          proficient: !prev.skills[skill].proficient,
          expertise: !prev.skills[skill].proficient ? prev.skills[skill].expertise : false,
        },
      },
    }));
  }

  function toggleSkillExpertise(skill: SkillName) {
    setCharacter((prev) => ({
      ...prev,
      skills: {
        ...prev.skills,
        [skill]: {
          ...prev.skills[skill],
          expertise: !prev.skills[skill].expertise,
        },
      },
    }));
  }

  function toggleSavingThrow(key: AbilityKey) {
    setCharacter((prev) => ({
      ...prev,
      savingThrows: { ...prev.savingThrows, [key]: !prev.savingThrows[key] },
    }));
  }

  function handleSpeciesCommit(value: string) {
    const match = SPECIES_CATALOG.find(
      (s) => s.name.toLowerCase() === value.trim().toLowerCase()
    );
    if (!match) {
      if (character.speciesAppliedName) {
        setCharacter((prev) => revertSpecies(prev));
      }
      return;
    }
    if (match.name === character.speciesAppliedName) return;
    if (speciesNeedsChoices(match)) {
      setPendingSpecies(match);
    } else {
      setCharacter((prev) => applySpecies(prev, match, emptySelections()));
    }
  }

  function emptySelections(): SpeciesSelections {
    return { abilityChoices: [], languageChoice: [], traitChoices: {} };
  }

  function handleSpeciesConfirm(selections: SpeciesSelections) {
    if (!pendingSpecies) return;
    setCharacter((prev) => applySpecies(prev, pendingSpecies, selections));
    setPendingSpecies(null);
  }

  function handleBackgroundCommit(value: string) {
    const match = BACKGROUND_CATALOG.find(
      (b) => b.name.toLowerCase() === value.trim().toLowerCase()
    );
    if (!match) {
      if (character.backgroundAppliedName) {
        setCharacter((prev) => revertBackground(prev));
      }
      return;
    }
    if (match.name === character.backgroundAppliedName) return;
    if (backgroundNeedsChoices(match)) {
      setPendingBackground(match);
    } else {
      setCharacter((prev) =>
        applyBackground(prev, match, { skillChoice: [], languageChoice: [], toolChoice: [] })
      );
    }
  }

  function handleBackgroundConfirm(selections: BackgroundSelections) {
    if (!pendingBackground) return;
    // A background feat with its own choices: hold the background until the feat dialog is
    // confirmed, so cancelling it goes back to the background dialog instead of half-applying.
    const feat = selections.feat ? FEATS_CATALOG.find((f) => f.name === selections.feat) : undefined;
    if (feat && featNeedsChoices(feat)) {
      setPendingBackgroundSelections(selections);
      setPendingFeat(feat);
      return;
    }
    setCharacter((prev) => applyBackground(prev, pendingBackground, selections));
    setPendingBackground(null);
    if (selections.feat) handleAddFeat(selections.feat);
  }

  function handleClassCommit(value: string) {
    const match = CLASSES_CATALOG.find((c) => c.name.toLowerCase() === value.trim().toLowerCase());
    // Multiclassed, the first class can't be cleared or changed into another one already taken.
    if (isMulticlass(character) && (!match || character.extraClasses!.some((s) => s.classAppliedName === match.name))) {
      update("characterClass", character.classAppliedName);
      return;
    }
    if (!match) {
      if (character.classAppliedName) {
        setCharacter((prev) => revertClass(prev));
      }
      return;
    }
    if (match.name === character.classAppliedName) return;
    if (classNeedsChoices(match)) {
      setPendingClass(match);
    } else {
      setCharacter((prev) =>
        withSlot(prev, 0, (v) =>
          applyClass(v, match, {
            skillChoice: [],
            toolChoice: [],
            equipmentChoice: [],
            equipmentItemChoices: [],
            useStartingFunds: false,
            rolledFunds: 0,
          })
        )
      );
    }
  }

  function handleClassConfirm(selections: ClassSelections) {
    if (!pendingClass) return;
    setCharacter((prev) => withSlot(prev, 0, (v) => applyClass(v, pendingClass, selections)));
    setPendingClass(null);
  }

  function handleArchetypeCommit(value: string, slot: SlotIndex = 0) {
    const view = viewForSlot(character, slot);
    const match = ARCHETYPES_CATALOG.find(
      (a) => a.name.toLowerCase() === value.trim().toLowerCase() && a.className === view.classAppliedName
    );
    if (!match) {
      if (view.archetypeAppliedName) {
        setCharacter((prev) => withSlot(prev, slot, (v) => ({ ...revertArchetype(v), archetype: value })));
      }
      return;
    }
    if (match.name === view.archetypeAppliedName) return;
    setCharacter((prev) => withSlot(prev, slot, (v) => applyArchetype(v, match)));
  }

  function handleRemoveClass(slot: SlotIndex) {
    const entries = classEntries(character);
    if (!entries?.[slot]) return;
    if (!window.confirm(`Remove ${entries[slot].name} and its levels from this character?`)) return;
    setCharacter((prev) => removeClass(prev, slot, entries));
  }

  function handleClassLevel(slot: SlotIndex, level: number) {
    setCharacter((prev) => setClassLevel(prev, slot, level));
  }

  // Which class (by slot) an archetype feature belongs to.
  function archetypeViewFor(feature: ClassFeature): { slot: SlotIndex; entry: ArchetypeEntry } | null {
    for (const [i, view] of classViews(character).entries()) {
      const entry = ARCHETYPES_CATALOG.find((a) => a.name === view.archetypeAppliedName);
      if (entry?.features.some((f) => f.name === feature.name)) return { slot: i, entry };
    }
    return null;
  }

  function handleAsiConfirm(abilities: AbilityKey[]) {
    if (!pendingAsi) return;
    setCharacter((prev) =>
      withSlot(prev, slotOfClass(prev, pendingAsi.className), (v) => applyAsi(v, pendingAsi.level, abilities))
    );
    setPendingAsi(null);
  }

  function handleAsiFeat(name: string) {
    if (!pendingAsi) return;
    const match = FEATS_CATALOG.find((f) => f.name === name);
    if (!match) return;
    const level = pendingAsi.level;
    if (featNeedsChoices(match)) {
      setAsiFeatLevel(level);
      setPendingFeat(match);
    } else {
      const slot = slotOfClass(character, pendingAsi.className);
      setCharacter((prev) =>
        withSlot(addFeat(prev, match, { abilityChoice: "", choiceSelections: [] }), slot, (v) => markAsiFeat(v, level))
      );
      offerCompanionFor(match.name);
      setPendingAsi(null);
    }
  }

  function handleClassCapstoneConfirm(picks: (AbilityKey | null)[]) {
    for (const [i, view] of classViews(character).entries()) {
      const classEntry = CLASSES_CATALOG.find((c) => c.name === view.classAppliedName);
      if (!classEntry?.features.some((f) => f === pendingClassCapstoneFeature)) continue;
      setCharacter((prev) => withSlot(prev, i, (v) => applyClassCapstoneChoice(v, classEntry, picks)));
    }
    setPendingClassCapstoneFeature(null);
  }

  function handleArchetypeCapstoneConfirm(picks: (AbilityKey | null)[]) {
    const found = pendingArchetypeCapstoneFeature && archetypeViewFor(pendingArchetypeCapstoneFeature);
    if (!found) return;
    setCharacter((prev) => withSlot(prev, found.slot, (v) => applyArchetypeCapstoneChoice(v, found.entry, picks)));
    setPendingArchetypeCapstoneFeature(null);
  }

  function handleArchetypeChoiceConfirm(name: string) {
    if (!pendingArchetypeClass) return;
    const match = ARCHETYPES_CATALOG.find(
      (a) => a.name === name && a.className === pendingArchetypeClass.name
    );
    if (match) {
      setCharacter((prev) => withSlot(prev, slotOfClass(prev, match.className), (v) => applyArchetype(v, match)));
    }
    setPendingArchetypeClass(null);
  }

  function handleSubChoiceConfirm(names: string[], details: ClassSubChoicePickDetail[]) {
    if (!pendingSubChoiceDef) return;
    const applied = applySubChoicePicks(character, pendingSubChoiceDef.def.key, names, details);
    setCharacter(applied);
    // Chain straight to the next pending sub-choice (if any) rather than waiting for a
    // level/class change to re-trigger the reactive effect.
    setPendingSubChoiceDef(pendingSubChoice(applied));
  }

  function handleManeuverSwapConfirm(index: number, newName: string) {
    const def = maneuverSwapDef(character);
    if (!def) return;
    setCharacter((prev) => swapSubChoicePick(prev, def.key, index, newName));
    setManeuverSwapOpen(false);
  }

  function handleArchetypeFeatureChoiceConfirm(selections: string[][]) {
    if (!pendingArchetypeFeature) return;
    const found = archetypeViewFor(pendingArchetypeFeature);
    if (!found) return;
    const { slot, entry } = found;
    const applied = withSlot(character, slot, (v) =>
      applyArchetypeFeatureChoice(v, entry, pendingArchetypeFeature.name, selections)
    );
    setCharacter(applied);
    setPendingArchetypeFeature(pendingArchetypeFeatureChoice(viewForSlot(applied, slot), entry));
  }

  function handleUpdateResource(key: string, current: number) {
    // Item ability charges share this handler with class resources.
    setCharacter((prev) =>
      key.startsWith("item-") ? setItemCharge(prev, key, current) : updateClassResource(prev, key, current)
    );
  }

  function handleShortRest() {
    setShortRestOpen(true);
  }

  function finishShortRest() {
    setCharacter((prev) => applyRest(prev, "short"));
    setShortRestOpen(false);
  }

  function handleLongRest() {
    setCharacter((prev) => applyRest(prev, "long"));
  }

  function handleAddFeat(name: string) {
    const match = FEATS_CATALOG.find((f) => f.name === name);
    if (!match) return;
    if (featNeedsChoices(match)) {
      setPendingFeat(match);
    } else {
      setCharacter((prev) => addFeat(prev, match, { abilityChoice: "", choiceSelections: [] }));
      offerCompanionFor(match.name);
    }
  }

  // The Companion Keeper feat grants a companion, so open the nature picker straight away.
  function offerCompanionFor(featName: string) {
    if (featName === "Companion Keeper" && !character.companion) setCompanionPickerOpen(true);
  }

  function handleFeatConfirm(selections: FeatSelections) {
    if (!pendingFeat) return;
    if (pendingBackground && pendingBackgroundSelections) {
      const bg = pendingBackground;
      const bgSelections = pendingBackgroundSelections;
      setCharacter((prev) => applyBackground(prev, bg, bgSelections));
      setPendingBackground(null);
      setPendingBackgroundSelections(null);
    }
    const asiLevel = asiFeatLevel;
    setCharacter((prev) => {
      const next = addFeat(prev, pendingFeat, selections);
      if (asiLevel === null) return next;
      return withSlot(next, slotOfClass(next, pendingAsi?.className ?? ""), (v) => markAsiFeat(v, asiLevel));
    });
    offerCompanionFor(pendingFeat.name);
    setPendingFeat(null);
    if (asiLevel !== null) {
      setAsiFeatLevel(null);
      setPendingAsi(null);
    }
  }

  function handleFeatCancel() {
    setPendingFeat(null);
    setAsiFeatLevel(null);
    // Back to the background dialog (still open underneath with its picks).
    setPendingBackgroundSelections(null);
  }

  function handleRemoveFeat(id: string) {
    setCharacter((prev) => releaseAsiFeat(removeFeat(prev, id), id));
  }

  const currentClassArchetypes: ArchetypeEntry[] = ARCHETYPES_CATALOG.filter(
    (a) => a.className === character.classAppliedName
  );

  function addPower(type: Power["type"], patch: Partial<Power> = {}) {
    const newPower: Power = {
      id: crypto.randomUUID(),
      name: "",
      level: 0,
      type,
      alignment: "Universal",
      castingTime: "",
      range: "",
      duration: "",
      description: "",
      prepared: false,
      ...patch,
    };
    setCharacter((prev) => ({ ...prev, powers: [...prev.powers, newPower] }));
  }

  function updatePower(id: string, patch: Partial<Power>) {
    setCharacter((prev) => ({
      ...prev,
      powers: prev.powers.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }

  function removePower(id: string) {
    setCharacter((prev) => ({
      ...prev,
      powers: prev.powers.filter((p) => p.id !== id),
    }));
  }

  function addItem(patch: Partial<EquipmentItem> = {}) {
    const newItem: EquipmentItem = {
      id: crypto.randomUUID(),
      name: "",
      quantity: 1,
      weight: 0,
      notes: "",
      location: "Backpack",
      equipped: false,
      ...patch,
    };
    setCharacter((prev) => ({ ...prev, equipment: [...prev.equipment, newItem] }));
  }

  // Auto-stocks a starting unit of a weapon's ammo in Equipment when a catalog weapon needing it
  // is added to Weapons & Ammunitions — incrementing quantity if that ammo is already listed.
  function handleAmmoNeeded(ammoName: string) {
    setCharacter((prev) => {
      const existing = prev.equipment.find((i) => i.name.toLowerCase() === ammoName.toLowerCase());
      if (existing) {
        return {
          ...prev,
          equipment: prev.equipment.map((i) =>
            i.id === existing.id ? { ...i, quantity: i.quantity + 1 } : i
          ),
        };
      }
      const gearEntry = GEAR_CATALOG.find((g) => g.name === ammoName);
      const newItem: EquipmentItem = {
        id: crypto.randomUUID(),
        name: ammoName,
        quantity: 1,
        weight: gearEntry?.weight ?? 0,
        notes: "",
        location: "Backpack",
        equipped: false,
      };
      return { ...prev, equipment: [...prev.equipment, newItem] };
    });
  }

  function updateItem(id: string, patch: Partial<EquipmentItem>) {
    setCharacter((prev) => ({
      ...prev,
      equipment: prev.equipment.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }));
  }

  function removeItem(id: string) {
    setCharacter((prev) => ({
      ...prev,
      equipment: prev.equipment.filter((i) => i.id !== id),
    }));
  }

  function handleAddCustomItem(item: CustomItem) {
    const custom = { ...item, abilityBonus: { ...item.abilityBonus } };
    if (custom.kind === "weapon") {
      addWeapon({
        name: custom.name,
        damage: custom.damage ?? "",
        range: custom.range ?? "",
        weight: custom.weight,
        custom,
      });
    } else {
      addItem({ name: custom.name, weight: custom.weight, notes: custom.notes, custom });
    }
    setCustomItemsOpen(false);
  }

  function addWeapon(patch: Partial<Weapon> = {}) {
    const newWeapon: Weapon = {
      id: crypto.randomUUID(),
      name: "",
      proficient: true,
      damage: "",
      range: "",
      weight: 0,
      ammoCount: 0,
      ammoType: "",
      equipped: false,
      ...patch,
    };
    setCharacter((prev) => ({ ...prev, weapons: [...prev.weapons, newWeapon] }));
  }

  function updateWeapon(id: string, patch: Partial<Weapon>) {
    setCharacter((prev) => ({
      ...prev,
      weapons: prev.weapons.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  }

  function removeWeapon(id: string) {
    setCharacter((prev) => ({
      ...prev,
      weapons: prev.weapons.filter((w) => w.id !== id),
    }));
  }

  function addCombatFeature() {
    const newFeature: CombatFeature = {
      id: crypto.randomUUID(),
      name: "",
      refresh: "At Will",
      used: false,
    };
    setCharacter((prev) => ({
      ...prev,
      combatFeatures: [...prev.combatFeatures, newFeature],
    }));
  }

  function updateCombatFeature(id: string, patch: Partial<CombatFeature>) {
    setCharacter((prev) => ({
      ...prev,
      combatFeatures: prev.combatFeatures.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  }

  function removeCombatFeature(id: string) {
    setCharacter((prev) => ({
      ...prev,
      combatFeatures: prev.combatFeatures.filter((f) => f.id !== id),
    }));
  }

  function addValuable() {
    const newValuable: Valuable = {
      id: crypto.randomUUID(),
      where: "",
      howMuch: "",
      when: "",
    };
    setCharacter((prev) => ({ ...prev, valuables: [...prev.valuables, newValuable] }));
  }

  function updateValuable(id: string, patch: Partial<Valuable>) {
    setCharacter((prev) => ({
      ...prev,
      valuables: prev.valuables.map((v) => (v.id === id ? { ...v, ...patch } : v)),
    }));
  }

  function removeValuable(id: string) {
    setCharacter((prev) => ({
      ...prev,
      valuables: prev.valuables.filter((v) => v.id !== id),
    }));
  }

  function handleSectionHandlePointerDown(id: SectionId, e: ReactPointerEvent) {
    e.preventDefault();
    setDraggedId(id);
  }

  function removeFromLayout(current: SheetLayout, id: SectionId): SheetLayout {
    return {
      statRow: current.statRow.filter((x) => x !== id),
      columns: current.columns.map((col) => col.filter((x) => x !== id)) as SheetLayout["columns"],
      wide: current.wide.filter((x) => x !== id),
    };
  }

  // Pointer Events (not the HTML5 Drag and Drop API) so reordering works with touch as well
  // as mouse — native HTML5 drag-and-drop isn't supported by touch input on mobile browsers.
  // Stat sections only reorder within the stat row; narrow sections can move between/within
  // the 3 columns; wide sections only reorder among themselves, since a full-width table
  // doesn't make sense squeezed into a narrow column.
  useEffect(() => {
    if (!draggedId) return;
    const dragging = draggedId;
    const isStat = STAT_SECTIONS.includes(dragging);
    const isWide = WIDE_SECTIONS.includes(dragging);

    function handlePointerMove(e: globalThis.PointerEvent) {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const overBlock = target?.closest<HTMLElement>(".sheet-block[data-section-id]");
      const overId = overBlock?.dataset.sectionId as SectionId | undefined;
      if (overId === dragging) return;

      setLayout((prev) => {
        const without = removeFromLayout(prev, dragging);

        if (isStat) {
          const overStatRow = target?.closest<HTMLElement>(".sheet-stat-row");
          if (!overStatRow) return prev;
          let insertAt = without.statRow.length;
          if (overId) {
            const idx = without.statRow.indexOf(overId);
            if (idx !== -1) insertAt = idx;
          }
          const nextStatRow = [...without.statRow];
          nextStatRow.splice(insertAt, 0, dragging);
          return { ...without, statRow: nextStatRow };
        }

        if (isWide) {
          const overWideStack = target?.closest<HTMLElement>(".sheet-wide-stack");
          if (!overWideStack) return prev;
          let insertAt = without.wide.length;
          if (overId) {
            const idx = without.wide.indexOf(overId);
            if (idx !== -1) insertAt = idx;
          }
          const nextWide = [...without.wide];
          nextWide.splice(insertAt, 0, dragging);
          return { ...without, wide: nextWide };
        }

        let columnIndex = -1;
        if (overId) {
          columnIndex = without.columns.findIndex((col) => col.includes(overId));
        } else {
          const overColumn = target?.closest<HTMLElement>(".sheet-column[data-column-index]");
          if (overColumn) columnIndex = Number(overColumn.dataset.columnIndex);
        }
        if (columnIndex < 0) return prev;

        const targetColumn = without.columns[columnIndex];
        let insertAt = targetColumn.length;
        if (overId) {
          const idx = targetColumn.indexOf(overId);
          if (idx !== -1) insertAt = idx;
        }
        const nextColumns = without.columns.map((col, i) => {
          if (i !== columnIndex) return col;
          const next = [...col];
          next.splice(insertAt, 0, dragging);
          return next;
        }) as SheetLayout["columns"];
        return { ...without, columns: nextColumns };
      });
    }

    function handlePointerUp() {
      setDraggedId(null);
      setLayout((current) => {
        saveLayout(current);
        return current;
      });
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [draggedId]);

  function handleResetLayout() {
    const fresh: SheetLayout = {
      statRow: [...DEFAULT_LAYOUT.statRow],
      columns: [[...DEFAULT_LAYOUT.columns[0]], [...DEFAULT_LAYOUT.columns[1]], [...DEFAULT_LAYOUT.columns[2]]],
      wide: [...DEFAULT_LAYOUT.wide],
    };
    setLayout(fresh);
    saveLayout(fresh);
  }

  const accent = CLASS_ACCENTS[character.classAppliedName];

  // ClassFeaturesSection renders nothing until a class/archetype is applied — skip its
  // block entirely rather than showing an empty draggable box in edit mode.
  const hasClassFeaturesContent = Boolean(character.classTraitsText || character.archetypeTraitsText);
  // Same for Modifications: only Engineers (3rd level+) whose discipline modifies an item.
  const hasModifications = Boolean(modDiscipline(character));
  // And Crafting: anyone proficient with a crafting tool.
  const hasCrafting = craftingTools(character).length > 0;
  const isShown = (id: SectionId) =>
    (focusView === "all" || FOCUS_SECTIONS[focusView].includes(id)) &&
    (id !== "classFeatures" || hasClassFeaturesContent) &&
    (id !== "modifications" || hasModifications) &&
    (id !== "crafting" || hasCrafting);

  // `sectionCollapsed` lets Simple mode's pop-up show a section fully expanded; `opts` selects the
  // reduced Class Features view or one half of the Backstory section.
  function renderSectionContent(
    id: SectionId,
    sectionCollapsed: Record<string, boolean> = collapsedSections,
    opts: { simple?: boolean; only?: "characterData" | "notes" } = {}
  ) {
    switch (id) {
      case "defense":
        return <DefenseBox character={character} update={update} />;
      case "initiative":
        return <InitiativeBox character={character} update={update} />;
      case "proficiencyBonus":
        return <ProficiencyBonusBox character={character} update={update} />;
      case "speedBase":
        return <SpeedBaseBox character={character} update={update} />;
      case "abilities":
        return (
          <AbilityScores
            character={character}
            updateAbility={updateAbility}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "combat":
        return (
          <CombatSection
            character={character}
            update={update}
            updateItem={updateItem}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "skills":
        return (
          <SkillsSection
            character={character}
            toggleSkillProficiency={toggleSkillProficiency}
            toggleSkillExpertise={toggleSkillExpertise}
            toggleSavingThrow={toggleSavingThrow}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "modifications":
        return (
          <ModificationsSection
            character={character}
            update={update}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "weapons":
        return (
          <WeaponsSection
            character={character}
            weapons={character.weapons}
            addWeapon={addWeapon}
            updateWeapon={updateWeapon}
            removeWeapon={removeWeapon}
            combatFeatures={character.combatFeatures}
            addCombatFeature={addCombatFeature}
            updateCombatFeature={updateCombatFeature}
            removeCombatFeature={removeCombatFeature}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
            onAmmoNeeded={handleAmmoNeeded}
            onOpenCustomItems={() => setCustomItemsOpen(true)}
          />
        );
      case "powers":
        return (
          <PowersSection
            character={character}
            update={update}
            addPower={addPower}
            updatePower={updatePower}
            removePower={removePower}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "classFeatures":
        return (
          <ClassFeaturesSection
            character={character}
            update={update}
            onUpdateResource={handleUpdateResource}
            onOpenManeuverSwap={() => setManeuverSwapOpen(true)}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
            simple={opts.simple}
          />
        );
      case "feats":
        return (
          <FeatsSection
            character={character}
            onAddFeat={handleAddFeat}
            onRemoveFeat={handleRemoveFeat}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "equipment":
        return (
          <EquipmentSection
            character={character}
            update={update}
            addItem={addItem}
            updateItem={updateItem}
            removeItem={removeItem}
            onOpenCustomItems={() => setCustomItemsOpen(true)}
            addValuable={addValuable}
            updateValuable={updateValuable}
            removeValuable={removeValuable}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "crafting":
        return (
          <CraftingSection
            character={character}
            update={update}
            addWeapon={addWeapon}
            addItem={addItem}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "backstory":
        return (
          <BackstorySection
            character={character}
            update={update}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
            only={opts.only}
          />
        );
      case "traitsFeatures":
        return (
          <TraitsFeaturesSection
            character={character}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "companion":
        return (
          <CompanionSection
            character={character}
            onChange={(companion) => update("companion", companion)}
            onRequestAdd={() => setCompanionPickerOpen(true)}
            collapsedSections={sectionCollapsed}
            onToggleSection={toggleSection}
          />
        );
      case "legend":
        return <LegendSection collapsedSections={sectionCollapsed} onToggleSection={toggleSection} />;
    }
  }

  const identityProps = {
    character,
    update,
    onSpeciesCommit: handleSpeciesCommit,
    onClassCommit: handleClassCommit,
    onArchetypeCommit: handleArchetypeCommit,
    onBackgroundCommit: handleBackgroundCommit,
    archetypeOptions: currentClassArchetypes.map((a) => a.name),
    onLevelUp: () => setLevelUpOpen(true),
    onClassLevel: handleClassLevel,
    onRemoveClass: handleRemoveClass,
  };

  const SIMPLE_TITLES: Record<string, string> = {
    identity: "Character",
    abilities: "Ability Scores",
    combat: "Combat",
    skills: "Skills",
    modifications: "Modifications",
    feats: "Feats",
    powers: "Force & Tech Powers",
    weapons: "Weapons & Ammunitions",
    equipment: "Equipment",
    crafting: "Crafting",
    characterData: "Character Data",
    notes: "Features, Backstory & Notes",
    traitsFeatures: "Traits & Features",
    companion: "Companion",
    legend: "Legend",
  };

  // Content of the pop-up that opens when a Simple-mode card is clicked: the full section.
  function renderSimpleModalContent(key: SimpleKey) {
    if (key === "identity") {
      return <IdentitySection {...identityProps} collapsed={false} onToggleSection={() => {}} />;
    }
    if (key === "characterData") return renderSectionContent("backstory", {}, { only: "characterData" });
    if (key === "notes") return renderSectionContent("backstory", {}, { only: "notes" });
    return renderSectionContent(key, {});
  }

  // Simple mode: the stat row is untouched; every other section shrinks to a title card that shows
  // a summary on hover and opens the full section on click (Class Features and Weapons show a
  // reduced view inline instead).
  function renderSimpleSectionContent(id: SectionId) {
    const open = (key: SimpleKey) => () => setOpenSimple(key);
    switch (id) {
      case "abilities":
        return <SimpleCard title="Ability Scores" summary={abilitiesSummary(character)} onOpen={open("abilities")} />;
      case "combat":
        return <SimpleCard title="Combat" summary={combatSummary(character)} onOpen={open("combat")} />;
      case "skills":
        return <SimpleCard title="Skills" summary={skillsSummary(character)} onOpen={open("skills")} />;
      case "modifications":
        return <SimpleCard title="Modifications" summary={modificationsSummary(character)} onOpen={open("modifications")} />;
      case "feats":
        return <SimpleCard title="Feats" summary={featsSummary(character)} onOpen={open("feats")} />;
      case "powers": {
        const s = castingStats(character);
        return (
          <SimpleCard
            title="Force & Tech Powers"
            summary={powersSummary(character)}
            headline={`Force Save DC ${s.forceDC} · Tech Save DC ${s.techDC}`}
            onOpen={open("powers")}
          />
        );
      }
      case "classFeatures":
        return renderSectionContent(id, collapsedSections, { simple: true });
      case "weapons":
        return <SimpleWeapons character={character} onOpen={open("weapons")} />;
      case "equipment":
        return <SimpleCard title="Equipment" summary={equipmentSummary(character)} onOpen={open("equipment")} />;
      case "crafting":
        return <SimpleCard title="Crafting" summary={craftingSummary(character)} onOpen={open("crafting")} />;
      case "backstory":
        return (
          <>
            <SimpleCard title="Character Data" summary={characterDataSummary(character)} onOpen={open("characterData")} />
            <SimpleCard title="Features, Backstory & Notes" summary={notesSummary(character)} onOpen={open("notes")} />
          </>
        );
      case "traitsFeatures":
        return <SimpleCard title="Traits & Features" summary={traitsSummary(character)} onOpen={open("traitsFeatures")} />;
      case "companion":
        return <SimpleCard title="Companion" summary={companionSummary(character)} onOpen={open("companion")} />;
      case "legend":
        return (
          <SimpleCard
            title="Legend"
            summary={["Definitions for armor materials, armor and weapon properties, and ammunition."]}
            onOpen={open("legend")}
          />
        );
      default:
        return renderSectionContent(id);
    }
  }

  const renderForMode = simpleMode ? renderSimpleSectionContent : (id: SectionId) => renderSectionContent(id);

  const updates = useMemo(() => pendingUpdates(character), [character]);

  const NAV_LABELS: Partial<Record<SectionId, string>> = {
    abilities: "Abilities",
    combat: "Combat",
    skills: "Skills",
    modifications: "Mods",
    powers: "Powers",
    feats: "Feats",
    classFeatures: "Class",
    weapons: "Weapons",
    equipment: "Gear",
    crafting: "Craft",
    backstory: "Backstory",
    traitsFeatures: "Traits",
    companion: "Companion",
    legend: "Legend",
  };
  const navIds: SectionId[] = [
    ...layout.columns.flat().filter(isShown),
    ...layout.wide.filter(isShown),
  ];
  const navItems = [
    { id: "identity", label: "Character" },
    ...navIds.flatMap((id) => (NAV_LABELS[id] ? [{ id, label: NAV_LABELS[id] as string }] : [])),
  ];

  function jumpToSection(id: string) {
    // Open the section first if it was collapsed so the jump lands on its contents.
    if (collapsedSections[id]) toggleSection(id);
    const target =
      id === "identity"
        ? document.querySelector('[data-nav-anchor="identity"]')
        : document.querySelector(`[data-section-id="${id}"]`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div
      className="character-sheet-page"
      style={accent ? ({ "--accent": accent } as CSSProperties) : undefined}
    >
      <div className="sheet-toolbar">
        <button className="btn btn-secondary" onClick={onBack}>
          &larr; Back to Characters
        </button>
        <div className="focus-toggle" role="group" aria-label="Sheet page">
          {(["sheet", "ship"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={page === p}
              className={`btn ${page === p ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setPage(p)}
            >
              {p === "sheet" ? "Character" : "Starship"}
            </button>
          ))}
        </div>
        <div className="sheet-toolbar-right">
          {page === "sheet" && (
          <>
          <button
            type="button"
            role="switch"
            aria-checked={simpleMode}
            className={`btn ${simpleMode ? "btn-primary" : "btn-secondary"}`}
            onClick={toggleSimpleMode}
            title="Simple mode shrinks most boxes to a title with a hover summary"
          >
            Simple: {simpleMode ? "On" : "Off"}
          </button>
          <div className="focus-toggle" role="group" aria-label="Focus view">
            {(["all", "combat", "roleplay"] as FocusView[]).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={focusView === v}
                className={`btn ${focusView === v ? "btn-primary" : "btn-secondary"}`}
                onClick={() => pickFocusView(v)}
              >
                {v === "all" ? "All" : v === "combat" ? "Combat" : "Roleplay"}
              </button>
            ))}
          </div>
          {editLayout && (
            <button className="btn btn-secondary" onClick={handleResetLayout}>
              Reset Layout
            </button>
          )}
          <button
            className={`btn ${editLayout ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setEditLayout((v) => !v)}
          >
            {editLayout ? "Done Editing" : "Edit Layout"}
          </button>
          </>
          )}
          <button className="btn btn-secondary" onClick={() => exportCharacter(character)}>
            Export JSON
          </button>
        </div>
      </div>

      {updates.length > 0 && (
        <div className="update-banner">
          <span>
            This character was saved by an older version and is missing {updates.length === 1 ? "an effect" : "some effects"}.
          </span>
          <button type="button" className="btn btn-primary btn-small" onClick={() => setUpdateOpen(true)}>
            Review update
          </button>
        </div>
      )}

      {page === "ship" ? (
        <StarshipPage
          character={character}
          onChange={(ship) => update("starship", ship)}
          onCrewChange={(role) => update("deployments", role)}
        />
      ) : (
      <>
      <SectionNav items={navItems} onJump={jumpToSection} />

      <div data-nav-anchor="identity">
        {simpleMode ? (
          <SimpleIdentity character={character} onOpen={() => setOpenSimple("identity")} />
        ) : (
          <IdentitySection
            {...identityProps}
            collapsed={!!collapsedSections["identity"]}
            onToggleSection={() => toggleSection("identity")}
          />
        )}
      </div>

      <HealthBar character={character} update={update} />
      <div className="rest-buttons rest-buttons-main">
        <button type="button" className="btn btn-secondary" onClick={handleShortRest}>
          Short Rest
        </button>
        <button type="button" className="btn btn-primary" onClick={handleLongRest}>
          Long Rest
        </button>
      </div>
      <FeatureCounters character={character} onUpdateResource={handleUpdateResource} />
      {focusView !== "roleplay" && <ConcentrationBar character={character} update={update} />}

      <div className="sheet-stat-row">
        {(focusView === "roleplay" ? [] : layout.statRow).map((id) => (
          <SectionBlock
            key={id}
            id={id}
            editMode={editLayout}
            isDragging={draggedId === id}
            onHandlePointerDown={handleSectionHandlePointerDown}
          >
            {renderForMode(id)}
          </SectionBlock>
        ))}
      </div>

      <div className="sheet-columns-wrap">
        {layout.columns.map((col, i) => (
          <div
            key={i}
            className={`sheet-column${editLayout ? " edit-mode" : ""}`}
            data-column-index={i}
          >
            {col.filter(isShown).map((id) => (
              <SectionBlock
                key={id}
                id={id}
                editMode={editLayout}
                isDragging={draggedId === id}
                onHandlePointerDown={handleSectionHandlePointerDown}
              >
                {renderForMode(id)}
              </SectionBlock>
            ))}
          </div>
        ))}
      </div>

      <div className="sheet-wide-stack">
        {layout.wide
          .filter(isShown)
          .map((id) => (
            <SectionBlock
              key={id}
              id={id}
              editMode={editLayout}
              isDragging={draggedId === id}
              onHandlePointerDown={handleSectionHandlePointerDown}
            >
              {renderForMode(id)}
            </SectionBlock>
          ))}
      </div>
      </>
      )}

      {simpleMode && openSimple && (
        <SimpleModal title={SIMPLE_TITLES[openSimple] ?? "Edit"} onClose={() => setOpenSimple(null)}>
          {renderSimpleModalContent(openSimple)}
        </SimpleModal>
      )}

      {updateOpen && (
        <Modal
          title="Update this character"
          onClose={() => setUpdateOpen(false)}
          footer={
            <>
              <button className="btn btn-secondary" onClick={() => setUpdateOpen(false)}>
                Not now
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setCharacter((prev) => applyUpdates(prev));
                  setUpdateOpen(false);
                }}
              >
                Apply all
              </button>
            </>
          }
        >
          <p className="section-hint">
            These add things newer versions of the sheet give automatically. Nothing is removed, and your own text is
            kept.
          </p>
          {updates.map((u) => (
            <div className="choice-group" key={u.id}>
              <div className="choice-group-label">{u.title}</div>
              <div className="choice-group-hint">{u.detail}</div>
            </div>
          ))}
        </Modal>
      )}

      {companionPickerOpen && (
        <PickerDialog
          title="Choose a companion nature"
          options={NATURE_OPTIONS}
          getDetails={natureDetails}
          onClose={() => setCompanionPickerOpen(false)}
          onPick={(name) => {
            setCompanionPickerOpen(false);
            setCharacter((prev) =>
              prev.companion
                ? prev
                : { ...prev, companion: createCompanion(name as CompanionNature, Math.max(1, Math.min(20, prev.level || 1))) }
            );
          }}
        />
      )}

      {pendingSpecies && (
        <SpeciesChoiceDialog
          species={pendingSpecies}
          skills={character.skills}
          onCancel={() => {
            setPendingSpecies(null);
            update("species", character.speciesAppliedName);
          }}
          onConfirm={handleSpeciesConfirm}
        />
      )}

      {pendingBackground && (
        // Kept mounted (hidden) while its feat's dialog is up, so cancelling that keeps these picks.
        <div style={pendingBackgroundSelections ? { display: "none" } : undefined}>
        <BackgroundChoiceDialog
          background={pendingBackground}
          skills={character.skills}
          ownedFeats={character.feats
            .map((f) => f.name)
            .filter((n) => n !== character.backgroundGrantedFeat)}
          onCancel={() => {
            setPendingBackground(null);
            update("background", character.backgroundAppliedName);
          }}
          onConfirm={handleBackgroundConfirm}
        />
        </div>
      )}

      {pendingClass && (
        <ClassChoiceDialog
          classEntry={pendingClass}
          skills={character.skills}
          onCancel={() => {
            setPendingClass(null);
            update("characterClass", character.classAppliedName);
          }}
          onConfirm={handleClassConfirm}
        />
      )}

      {levelUpOpen && (
        <LevelUpDialog
          character={character}
          onCancel={() => setLevelUpOpen(false)}
          onLevelUp={(slot, hpGain) => {
            setCharacter((prev) => levelUp(prev, slot, hpGain));
            setLevelUpOpen(false);
          }}
          onAddClass={(entry, selections, hpGain) => {
            setCharacter((prev) => addClass(prev, entry, selections, hpGain));
            setLevelUpOpen(false);
          }}
        />
      )}

      {shortRestOpen && (
        <ShortRestDialog
          character={character}
          update={update}
          onCancel={() => setShortRestOpen(false)}
          onFinish={finishShortRest}
        />
      )}

      {customItemsOpen && <CustomItemDialog onClose={() => setCustomItemsOpen(false)} onAdd={handleAddCustomItem} />}

      {pendingAsi && asiFeatLevel === null && (
        <AbilityImprovementDialog
          level={pendingAsi.level}
          className={pendingAsi.className}
          onCancel={() => setPendingAsi(null)}
          onConfirm={handleAsiConfirm}
          onFeat={handleAsiFeat}
          takenFeats={character.feats.map((f) => f.name)}
        />
      )}

      {pendingClassCapstoneFeature && (
        <CapstoneAbilityDialog
          feature={pendingClassCapstoneFeature}
          sourceLabel={character.classAppliedName}
          onCancel={() => setPendingClassCapstoneFeature(null)}
          onConfirm={handleClassCapstoneConfirm}
        />
      )}

      {pendingArchetypeCapstoneFeature && (
        <CapstoneAbilityDialog
          feature={pendingArchetypeCapstoneFeature}
          sourceLabel={character.archetypeAppliedName}
          onCancel={() => setPendingArchetypeCapstoneFeature(null)}
          onConfirm={handleArchetypeCapstoneConfirm}
        />
      )}

      {pendingFeat && (
        <FeatChoiceDialog
          feat={pendingFeat}
          skills={character.skills}
          onCancel={handleFeatCancel}
          onConfirm={handleFeatConfirm}
        />
      )}

      {pendingArchetypeClass && (
        <ArchetypeChoiceDialog
          classEntry={pendingArchetypeClass}
          options={ARCHETYPES_CATALOG.filter((a) => a.className === pendingArchetypeClass.name)}
          level={classViewOf(character, pendingArchetypeClass.name)?.level ?? character.level}
          onCancel={() => setPendingArchetypeClass(null)}
          onConfirm={handleArchetypeChoiceConfirm}
        />
      )}

      {pendingArchetypeFeature && (
        <ArchetypeFeatureChoiceDialog
          key={pendingArchetypeFeature.name}
          feature={pendingArchetypeFeature}
          skills={character.skills}
          onCancel={() => setPendingArchetypeFeature(null)}
          onConfirm={handleArchetypeFeatureChoiceConfirm}
        />
      )}

      {pendingSubChoiceDef && (
        <ClassSubChoiceDialog
          key={`${pendingSubChoiceDef.def.key}-${(character.classSubChoicePicks[pendingSubChoiceDef.def.key] ?? []).length}-${pendingSubChoiceDef.needed}`}
          def={pendingSubChoiceDef.def}
          needed={pendingSubChoiceDef.needed}
          alreadyChosen={character.classSubChoicePicks[pendingSubChoiceDef.def.key] ?? []}
          skills={character.skills}
          level={classViewOf(character, pendingSubChoiceDef.def.className)?.level ?? character.level}
          onCancel={() => setPendingSubChoiceDef(null)}
          onConfirm={handleSubChoiceConfirm}
        />
      )}

      {maneuverSwapOpen &&
        (() => {
          const def = maneuverSwapDef(character);
          if (!def) return null;
          return (
            <ManeuverSwapDialog
              def={def}
              knownPicks={character.classSubChoicePicks[def.key] ?? []}
              skills={character.skills}
              onCancel={() => setManeuverSwapOpen(false)}
              onConfirm={handleManeuverSwapConfirm}
            />
          );
        })()}
    </div>
  );
}
