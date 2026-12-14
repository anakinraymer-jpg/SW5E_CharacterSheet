# Starship sheets: build plan

Rules reference: `STARSHIP_RULES_NOTES.md`. Status: stages 1 and 2 built (2026-12-14). Both are deployed. Stage 3 (modifications) is next.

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
- 3D battle map: read size, speed, turning, weapons and shields from the ship export.

## Left out of the first build
Space stations, NPC ship stat blocks (missing from the source), custom starting gear variants.
