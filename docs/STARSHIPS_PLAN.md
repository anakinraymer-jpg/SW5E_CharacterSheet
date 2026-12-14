# Starship sheets: build plan

Rules reference: `STARSHIP_RULES_NOTES.md`. Status: stages 1-5 built (2026-12-14). Stages 1-4 are deployed; stage 5's export summary is not yet.

## Shape
- The ship is its own page inside a character's sheet (the user's choice), stored as `character.starship`. A crew shares one ship, kept on one character.
- The app is local-only, so one device holds the live ship (captain or GM). Others get copies by export file.
- Deployment ranks, prestige, maneuvers and ventures live on the character. Hull, shields, dice, power dice and fuel live on the ship.
- Crew on a ship: pick a character saved on this device, or type a name with proficiency bonus, ability modifiers and ranks.
- Keep ship data out of the character list's start-up bundle.
- Character export and backup carry the ship; the Starship page also exports and imports a ship alone.

## Data
- Generate `src/data/starship*.ts` with `scripts/gen-starships.mjs` from the API. Never hand-type catalog text.
- Hand-written tables (size and role numbers, API defect fixes, modification stat effects) live in separate files, each checked against `starshipRule` chapters.

## Rulings for unclear rules (changeable)
- Ionization reactor fuel use: x0.5 (the rule text), not the API's x2/3.
- Slowed speed penalties: 150/250/300 ft (chapter 11).
- Where no save DC is stated for a maneuver, show none rather than inventing one.

## Stages (each usable on its own, tested at 375px, then committed)

### 1. Flyable ship
Create, delete, export, import. Size, role, tier, ability array and tier increases. Computed: abilities, saves, AC, hull, shields, regen, dice, speed, turning, fuel, cargo, minimum crew, mod slot and suite limits. At the table: damage (shields first), shield regen, hull and shield dice, system damage, conditions, fuel, recharge and refit.
Done when: a Small and a Medium ship match hand calculations from the rules.

### 2. Equipment and weapons
Armor, shields, reactor, coupling, hyperdrive; weapons on hardpoints with ammo, reload and overheat; power dice storage and recovery.
Done when: swapping each item changes the right numbers.

### 3. Modifications
Install and remove with slot, suite and prerequisite warnings; automatic numbers for those that change stats, text for the rest; cost, time and install DC.

### 4. Crew roles
Deployment ranks, prestige, maneuvers and ventures on the character; stations on the ship; attack, DC and damage worked out from whoever is crewing.
Done when: an existing saved character opens unchanged and can take a rank.

### 5. Links (later)
- Galaxy map: travel time (region table x hyperdrive class) and fuel. Blocked from public release until the map data is replaced or permitted.
- Done: the export carries a `summary` (`src/shipExport.ts`); SW_Galaxy_Map imports it into a token and counts fuel. Keep those field names stable.
- 3D battle map: not started as a project; it can read the same `summary`.

## Stage 3 as planned (built)

Data (details and known defects in `STARSHIP_RULES_NOTES.md` section 4):
- 257 entries from `starshipModification` (Universal, Engineering, Suite, Operation, Weapon; grades 0-5). Add them to `gen-starships.mjs` as their own data file and load it on demand; it is large.
- 132 have structured prerequisites; 24 state them only in `content`. Ability minimums also hide in `content`.
- Effects are prose. Hand-write an effects table only for those that change a number on the sheet: ability up/down families, speed, turning, hardpoints, hyperdrive slot and navcomputer, fuel and cargo, Droid Brain actions.

Build:
1. Installed list on `Starship` (optional field, so stage 1-2 ships still load), with a searchable picker.
2. Slot and suite counts. Each modification uses 1 slot; suites also count against the maximum. Over capacity warns (+50% cost and +2 or +1 DC per extra slot), never blocks.
3. Repeats: Engineering and Weapon any number; Operation and Universal once; Suite up to 10, Small or larger.
4. Stock and role-granted modifications are free: no cost; tier-granted ones also use no slot or suite.
5. Hardpoints: count the weapons against hardpoint modifications and warn when there are too many. Turret mounting is its own modification.
6. Hyperdrive needs a Hyperdrive Slot modification: warn.
7. Cost, build time and install DC (tables in the notes, section 2 and 4).

Done when: a tier 0 Medium ship built like the rules' Millennium Falcon example matches its numbers.

Working notes:
- Rules text is re-downloaded from `/api/starshipRule` (ch. 4 covers modifications).
- Vite often serves a stale module after several edits: `touch` the changed files and reload.

## Left out of the first build
Space stations, NPC ship stat blocks (missing from the source), custom starting gear variants.
