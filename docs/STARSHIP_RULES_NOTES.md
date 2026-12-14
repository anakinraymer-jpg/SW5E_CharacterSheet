# SW5E starship rules: condensed notes (for a starship sheet)

Fetched 2026-12-14 from `https://sw5eapi.azurewebsites.net/api/<endpoint>` (no auth). Starship datasets are version 199, dated 2023-05-06. Source book: `SotG`. Paraphrased; `??` marks unclear, conflicting or missing.

## 1. Endpoints

| Endpoint | Count | contentSource | Useful fields | Warnings |
|---|---|---|---|---|
| `starshipBaseSize` | 6 | SotG | `name`, `fullText` (markdown) | **All structured fields are 0/null** (abilities, hit dice, mod slots, features, stock gear). Parse `fullText` or hand-type |
| `starshipDeployment` | 6 | SotG | `name`, `featureText`, `features[]` {name, content, tier=rank} | Some `features[].content` entries are just the rank table (parse slip). Use `featureText` for those |
| `starshipVenture` | 67 | SotG | `name`, `content`, `prerequisites[]` (free text) | 14 have none |
| `starshipEquipment` | 104 | SotG | `type`, `cost`, weapon dice/ranges/`reload`/`properties`, hyperdrive class, reactor/coupling strings | Several broken fields, see section 4 |
| `starshipModification` | 257 | SotG | `name`, `type`, `grade`, `content`, `prerequisites[]` | Effects are prose only. 24 prerequisites exist only in `content` |
| `starshipRule` | 13 | "None" | `chapterNumber`, `chapterName`, `contentMarkdown` (~270 KB) | The authoritative text. Ch. 0-11 and 99 (changelog) |
| `referenceTable` | 33 | "None" | `name`, `content` (markdown table) | Several starship tables are a placeholder sentence or empty (stock cost, upgrade cost/workforce, turn speed, min crew, cargo, equipment cost, travel times, mishaps). Take those from `starshipRule` |
| `dataVersion` | 41 | - | dataset names/versions | |

No other starship endpoints (`starshipArmor/Shield/Weapon/Action/Condition...` are 404). Ground `conditions` has no ship conditions; they are in rules Appendix A. `variantRule` has "Starship Destiny" (not reviewed).

## 2. Ships: sizes and tiers

Abilities: standard array 15,14,13,12,10,8 (variant: 27-point buy, 8-15), then size adjustment, role bonus, tier ASIs, modifications. Modifier = floor((score-10)/2).

| | Tiny | Small | Medium | Large | Huge | Gargantuan |
|---|---|---|---|---|---|---|
| Size adjustment | Dex+4 Con-4 | Dex+2 Con-2 | none | Dex-2 Con+2 | Dex-4 Con+4 | Dex-6 Con+6 |
| Hull and shield dice, tier 0 | 1d4 | 3d6 | 5d8 | 7d10 | 9d12 | 11d20 |
| Dice added per tier | 1 | 1 | 1 | 1 | 2 | 2 |
| Average used after 1st die | 3 | 4 | 5 | 6 | 7 | 11 |
| Mod slots | 10 | 20 | 30 | 50 | 60 | 70 |
| Max suites (min 0) | none | -1+Con | 3+Con | 3+2xCon | 6+3xCon | 10+4xCon |
| Suite capacity | - | 1 | 4 | 400 | 4,000 | 40,000 |
| Free stock mods (grade 0, use slots) | Droid Brain or Remote Override (Makeshift) | 2 non-suite | 1 suite + 1 other | 2 + 2 | 5 suite + 3 other | 10 suite + 6 other |
| Save proficiencies | Dex, Int | Str, Dex | any two | Wis + Str or Con | Wis + Str or Con | Wis + Str or Con |
| Ability cap 20, except | Dex 24 | Dex 22 | - | Con 22 | Con 24 | Con 26 |
| Hardpoint size multiplier | 1 | 1 | 1.5 | 2.5 | 2 | 3 |
| Fuel capacity (units) | 5 | 10 | 30 | 300 | 600 | 1,800 |
| Fuel cr/unit | 25 | 50 | 100 | 1,000 | 10,000 | 100,000 |
| Cargo | none | 2 t | 25 t | 500 t | 10,000 t | 200,000 t |
| Food (portions) | - | 10 | 120 | 240,000 | 9,600,000 | 576,000,000 |
| Stock cost cr | 12,500 | 25,000 | 75,000 | 500,000 | 100M | 1,000M |
| Tier-feature die name | Swarm Tactics | Pinpoint Strike | Evasive Maneuvers | Blockade Runner | Damage Control | Superior Firepower |

**Roles** (chosen at tier 0; fix ability bonus, armor, reactor, coupling, shield (Large+), and speed/turn in ft):
- Tiny: Droid Int 450/200; Munition Con 450/200; Predator Dex 350/100; Probe Wis 400/150; Satellite Cha 400/150; Worker Str 350/100.
- Small: Attack Fighter Str 350/100; Bomber Wis 450/200; Scout Int 450/200; Scrambler Cha 400/150; Shuttle Con 350/100; Superiority Dex 400/150.
- Medium: Courier Dex 400/250; Freighter Con 300/150; Gunship Str 300/150; Missile Boat Wis 400/250; Navigator Int 350/200; Yacht Cha 350/200.
- Large (two +1s): Ambassador Cha/Con 350/250; Corvette Str/Dex 400/300; Cruiser Wis/Str 400/300; Explorer Dex/Int 350/250; Picket Dex/Wis 300/200; Tender Con/Str 300/200.
- Huge (two +1s): Battleship Wis/Str 200/400; Carrier Cha/Int 300/500; Colonizer Con/Int 400/600; Command Cha/Wis 300/500; Interdictor Dex/Str 200/400; Juggernaut Con/Str 400/600.
- Gargantuan (two +1s): Blockade Dex/Str 100/400; Flag Cha/Wis 200/500; Industrial Con/Str 300/600; Metropolis Con/Wis 300/600; Researcher Int/Wis 100/400; Warship Wis/Str 200/500.

Tiny through Medium roles list no shield type; shields are optional equipment.

**Derived values**
- Hull max = die max + (n-1) x average (or rolls) + n x Con mod. Con changes apply retroactively.
- Shield base = die max + (n-1) x average + n x Str mod. Capacity = base x 1 (Directional), x 3/2 (Fortress), x 2/3 (Quick-Charge). Regen = die max x 1 / 2/3 / 3/2. The rules' example rounds down.
- AC = 10 + Dex (Lightweight uncapped, Deflection max +2, Reinforced max 0) + tier bonus (0,0,+1,+2,+3,+4) + mods. Space station: -2.
- Tier 0-5: Ability Score Increase at tiers 1-5 (+2 or +1/+1). Power die: tier 0 = flat 1, then d4, d6, d8, d10, d12. Size die: tier 1 d4 up to tier 5 d12.
- Turn: turning 90 degrees costs "turning speed" feet of flying speed (lower is better). If turn > fly, no 90-degree turn without Hard Turn.
- Weapons: one per hardpoint. Fire actions per round = max(1, Str mod) x hardpoint multiplier, round up; each weapon normally once.
- Ships have no proficiency bonus: use the acting crew member's, only if that character has 1+ deployment rank.
- Minimum crew (by ship Int mod -2..+7): Medium 6,5,4,3,2,1,1,1,1,-; Large 800,600,400,200,120,64,32,16,8,-; Huge 10k down to 1k (8k,7k,6k,5k,4k,3k,2k between),-; Gargantuan 120k,100k,80k,70k,60k,50k,40k,30k,20k,10k. Tiny/Small: ?? not given. Max crew: Tiny 0; Small 1 (raised by Crew Expansion / Astromech Socket); Medium+ no fixed limit.
- Skeleton crew at 3/4, 1/2, 1/4, 1/10 of minimum acts as +1..+4 system damage levels (5+ not allowed).

**Tier features** (names; text in `fullText`; many have limited uses with recharge or refit reset, and tier 2/4/5 include a choice): Tiny: Uncanny Dodge (2), Evasion, Swarm Defense (3), Elusive Target (4), Keen Accuracy (5). Small: Retro Thrusters, Versatile Snubfighter, Auto-Thrusters, Standing By, Leaf on the Wind. Medium: Nimble Starship, Versatile Transport, Hold Together, Adaptive Armor, Best Ship in the 'Verse. Large: Concentrated Fire, Versatile Frigate, Heavy Cannon, Tactical Retreat, Spinal Mount. Huge: Staging Ground, Versatile Cruiser, Capital Railgun, Broadside, Capital Ship. Gargantuan: Prime Doctrine, Versatile Dreadnought, Superweapon, Citadel, Devastator. All: Role Specialization (2), Role Mastery (4), Paragon (5). Tier-granted modifications are free and use no slot or suite.

**Upgrade and costs**
- Tier upgrade base cr: T1 3,900; T2 77,500; T3 297,000; T4 620,000; T5 1,150,000. x size: 0.5, 1, 2, 10, 100, 1,000. Half if the PCs do the work. Days = cost / (500 x workers). Min workers 1,1,5,50,500,5,000.
- Modification base cr: Engineering 3,500; Operation 3,500; Suite 5,000; Universal 4,000; Weapon 3,000. x size 0.5,1,2,5,50,500, then x grade if grade 1+. Half if self-installed. Days = cost / (250 x workers). Min workers 1,2,4,10,100,1,000.
- Equipment: Small-size price x 0.5,1,2,5,50,500 (not weapons/ammo). Days / (500 x workers). Min workers 1,1,2,5,50,500.
- Removal costs half and takes half as long (mods, and tiers, which lose all that tier's gains).

## 3. Crew deployments

Six: Coordinator, Gunner, Mechanic, Operator, Pilot, Technician. Anyone may crew any station; only the helm takes Helm actions. Characters start at rank 0; max 5 per deployment. Ranks come from GM milestones / **prestige** totals: rank 1=1, 2=4, 3=8, 4=12, 5=16. Multispecializing is free-choice (no prerequisites); character rank = sum of ranks. Past 5th total rank the step grows by 4 each time (6th = 24, 7th = 36 total).

Every deployment: a **venture** at each of ranks 1-5, plus a maneuver list: 2 known at rank 1, +1 per rank (6 at rank 5), may swap one when learning.

| Deployment | Maneuvers / die | Save DC | Rank features (2 / 3 / 4 / 5) |
|---|---|---|---|
| Coordinator | Collaborations (8) / power die; also Inspiring Display d6 | ?? none stated | Inspiring Display, Uplifting Directive / Rallying Cry, Masterful Directive / Commanding Presence, Contingency Plan / Paragon, Leader Extraordinaire |
| Gunner | Gambits (8) / power die | weapon DC | Gunning Style, Improved Critical / Dependable Gunner, Brutal Critical / Gunning Mastery, Protean Gunner (2nd style) / Paragon, Maximum Power |
| Mechanic | Techniques (8) / **tech die** d4,d6,d8,d10,d12 by rank, not spent; shrinks on 1, grows on max | - | Quick Fixer, Ship Technician / Dependable Tech, Reroute Power / Rapid Repairman, Efficient Reroute / Paragon, Supreme Boost |
| Operator | Disruptions (8) / power die; System Disturbance die d6(r2),d8,d10,d12, uses 2,3,4,5 per long rest | 8+prof+ship Cha | System Disturbance, Improved Interference / Disturbed Defenses, Threat Assessment / Masterful Interference, Haywire / Paragon, Overload Systems |
| Pilot | Tactics (8) / power die | - | I'll Try Spinning, Uncanny Dodge / Dependable Pilot, Cunning Avoidance / That's a Good Trick, Evasion / Paragon, Extraordinaire |
| Technician | Stratagems (8) / power die | ?? none stated | Quick Regen, Ship Technician / Dependable Damage Control, Reroute Power / Rapid Repairman, Last Resort / Paragon, Supreme Save |

Also: Mechanic techniques require a Con (Regulation) check, DC 10 + tech die roll, or the hull takes damage (read the text for when). Gunner, Pilot, Coordinator and Technician maneuvers mention saving throws but state no DC formula.

**Character must track:** ranks per deployment, prestige, maneuvers known, ventures, gunning style/mastery picks, die sizes, limited uses (System Disturbance, Dependable Gunner/Pilot = ranks per long rest, Inspiring Display once per long rest, Rallying Cry, Commanding Presence = prof per long rest, the once-per-rest capstones). Power dice belong to the ship.

**Ventures** (67, rules ch. 6): prerequisites mix deployment rank ("at least 1 rank in pilot", "Rank 3"), class levels ("at least 2 levels in fighter"), force/tech casting and other ventures. Free text: needs a hand-written parser; keep a manual override.

??: whether a multispecialized character gets one venture per rank in each deployment or per character rank is not spelled out (text reads per specialization).

**Gunning styles** (ch. 6): Cannoneer (+2 damage and DC, primary), Heavy Gunner (+2 attack and DC, secondary), Payload Delivery (reroll 1-2 damage, tertiary/quaternary). Masteries: Cannon, Heavy Gun, Payload.

## 4. Equipment and modifications

**Equipment (104):** 62 weapons, 19 tertiary ammo, 11 hyperdrives, 3 armor, 3 shields, 3 reactors, 3 couplings. Equipment has no prerequisites; weapons need a vacant hardpoint, a hyperdrive needs a Hyperdrive Slot mod.

| Item | cr (Small) | Effect |
|---|---|---|
| Lightweight / Deflection / Reinforced armor | 3,100 / 3,450 / 3,700 | DR - / 3 / 6; Reinforced gives stealth disadvantage. DR only vs attack rolls; minimum 1 damage |
| Directional / Fortress / Quick-Charge shield | 4,300 / 4,650 / 4,900 | see section 2 |
| Fuel cell / Ionization / Power core reactor | 4,500 / 5,100 / 5,750 | power dice recovered per ship turn 1 / 1d2-1 / 1d2; fuel use x1 / ?? / x1.5 (ionization: rules say x0.5, API says x2/3) |
| Direct / Distributed / Hub & Spoke coupling | 4,100 / 5,100 / 5,600 | max dice: 4 central / 2 in each of 5 systems / 2 central + 1 per system. Systems: comms, engines, shields, sensors, weapons |
| Hyperdrive class 0.5,.75,1,1.5,2,3,4,5,8,12,15 | 50k,25k,15k,12.5k,10k,7.5k,5k,2.5k,1k,750,500 | lower = faster |

**API data defects (hand-fix):** armor DR is stored in `hitPointsPerHitDie`; shield `capacityMultiplier` is "-" and `regenerationRateCoefficient` holds the **capacity** multiplier (regen is the inverse); armor Dex caps, ammo damage/properties and hyperdrive costs for class 3+ are absent (all in rules ch. 5); reactor/coupling numbers are strings; rocket pod launchers are in the API but not in the ch. 5 table (??).

**Weapons:** Primary (cannons; Huge+ point-defense zones), Secondary (railguns/turbolasers), Tertiary (launchers, limited ammo), Quaternary (bomb deployer/layer; quaternary ammo is only in ch. 5, not in the API). Two price/damage tiers: Tiny-Large and Huge-Gargantuan. Launcher reload: listed value for Small; Tiny half, Medium x2, Large x4; Gargantuan x2 the Huge value. Reload takes 1 minute per round. Overheat N: N shots, then an action or bonus action to cool (or 10 idle minutes). Other properties: auto, burst, constitution (Con requirement), dire, explosive, heavy, hidden, homing, ionizing, keen, melt, piercing, power, rapid, saturate (Str or Wis), vicious, zone.

**Modifications (257):** Universal 109, Engineering 60, Suite 36, Operation 30, Weapon 22. Grades 0-5: 98/32/42/43/21/21. Each uses 1 slot. Engineering and Weapon repeatable; Operation and Universal once; Suite up to 10 times, Small+, also limited by max suites.
- 132 have a structured prerequisite (size, earlier mark, another mod/weapon); ability minimums such as "Strength 9" may appear only in `content`.
- Sheet-affecting prose: ability up/down families (Frame=Con, Data Core=Int, Reactor, Sensor Array, Thrusters ...; 36 mention ability scores), Sublight Drive (+speed), Combat Thrusters (-turn), Droid Brain (action count), Hardpoint, Hyperdrive Slot/Backup (include class 15), Navcomputer Mk I-V, Extra Fuel Tank (+1/2 capacity), Fuel Storage (5x capacity), Storage Compartment (+1x cargo). Needs a hand-written effects table.
- Install check: Int (Mechanic's Kit) DC by grade (row) and tier 0-5: g0 10,9,8,7,6,5; g1 17,12,11,10,9,8; g2 24,19,14,13,12,11; g3 31,26,21,16,15,14; g4 38,33,28,23,18,17; g5 45,40,35,30,25,20. Over slot capacity: +50% cost per extra slot, DC +2 cumulative (Tiny-Medium) or +1 (Large+).

**Proficiently equipped** (a mod lets crew add prof): Boost/Cryogenic Capacitor, Ram/Hardened Prow, Hide/Sensor Dampener or Stealth Device, Patch/Damage Control System, Regulation/Power Converter, Astrogation/Navcomputer, Data/Comms Package, Probe and Scan/Scanner, Impress/Impressive Int. or Ext., Interfere/Comms Suppressor. Higher marks give expertise. Maneuvering uses the pilot's own Piloting.

## 5. Combat, conditions, rest

- Round 6 s. Every PC rolls initiative; the lowest sets the ship's. Ship turn: reactor restores dice, choose shield regen, then crew act in agreed order (helm breaks ties).
- One action each; a given action once per ship turn (Fire once per weapon; Direct, Interfere, Patch repeatable).
- Actions: Boost (engines +50 ft / temp shields / damage advantage; Str (Boost) DC 10, +5 per extra), Detect, Direct, Fire, Helm (one of Attack Run, Conceal, Dogfight, Evade, Fly, Harass, Hard Turn, Ram), Interfere (Cha vs Wis, 1,000 ft), Patch (spend hull die, Con check DC max(10, half missing HP)), Regenerate Shields (spend shield die, Str check, once per turn). Firing from the helm: disadvantage with primary/secondary.
- Shield regen: once per round on ship turn, no action, spends a shield die without rolling. At 0 shield points, no passive regen.
- Attack d20 + prof + ship Wis; weapon DC 8 + prof + Wis; damage + ship Str (primary/secondary only). Grid: 50 ft squares.
- Damage: shields first. Shields half from acid, cold, fire, necrotic; hull half from ion, lightning, necrotic; poison/psychic none.
- 0 HP: instantly destroyed if overflow >= max HP; else disabled +1 system damage; destruction saves (10+, 3 successes stabilise; each failure +1 system damage, nat 1 = +2, nat 20 = 1 HP).
- **System damage** (cumulative): 1 disadv. ability checks; 2 slowed 1; 3 disadv. attacks and saves; 4 max HP, max shields, regen halved; 5 permanently "used"; 6 primary systems fail.
- Conditions: blinded, disabled, ionized, invisible, shocked, slowed (1-4), stalled, stunned, system damage, tractored, used. Slowed speed loss: ch. 11 says 150/250/300 ft/stop; `referenceTable` says 15/25/30 (??, ch. 11 looks right).
- **Recharge** (1 h, workforce as equipment table): all shield points, half of shield dice; may then spend hull dice (Mechanic's Kit: <=10 worse of two, 11-20 normal, 21+ better). Hull dice recovery on recharge: not stated.
- **Refit** (at spaceport/shipyard): all HP, shields, hull and shield dice; system damage -1. Cost 100 cr x missing hull dice x upgrade size multiplier. Time 4 h, 8 h, 1 d, 3 d, 1 wk, 1 month. Repairing "used" (DC 30) or failed primary systems: 10 cr x max HP x upgrade multiplier extra.
- Failed primary systems: 24 h emergency backup.

## 6. Travel (galaxy map)

- Fuel: 1 unit per day of flight (realspace or hyperspace), per hour in atmosphere, and per jump to hyperspeed. Out of fuel = effectively disabled. Ionization/power core modify use. Droid crew: +10% per suite-capacity worth.
- Time = base hours x hyperdrive class (class 2 doubles, 0.5 halves). Space stations: x2.
- Base hours, class 1. Row = from, column = to, order: Deep Core, Core, Colonies, Inner Rim, Expansion, Mid Rim, Outer Rim, Wild Space, Unknown. **Asymmetric**, so keep it directional; diagonal = within a region.
  - DC 12,18,24,48,72,96,120,144,168
  - Core 24,6,24,36,60,84,96,120,144
  - Colonies 48,24,12,24,48,72,96,120,96
  - IR 72,36,24,18,24,48,72,96,72
  - ER 96,60,48,24,24,24,48,72,96
  - MR 120,84,72,48,24,36,24,48,72
  - OR 144,96,96,72,48,24,48,24,60
  - WS 168,120,120,96,72,48,24,12,120
  - UR 192,144,96,72,60,72,96,120,48
- The text also mentions sector/territory distance but gives no numbers for it (??). No distance-based formula exists.
- Astrogation: 10 "equations"; 10 calm minutes auto-succeeds, else Int (Astrogation) per action: <=9:0, 10-15:1, 16-20:2, 21-25:3, 26-29:4, 30+:5. Data under a day old: advantage; over a week: disadvantage (update 150 cr). -5 to check saves 24 h; +5 for doubling travel time. Rushed jumps roll mishaps (d20 + equations).
- Engage hyperdrive: action, then pilot spends 50 ft. No jump inside a mass shadow (gravity wells).
- Realspace: orbit to jump 1 min; moon 10-30 min; planet in system 2-6 h; system edge 12-24 h. Fast pace x2 speed, slow x1/2.
- Living costs: 1 portion (10 cr) per creature per day; docking ~20 cr/day, storage ~200 cr/month (x equipment size multiplier for Medium+).
- Start-up: 1/2/5/10/30/60 minutes by size.

## 7. Build guidance

**Compute:** ability totals and modifiers, hull/shield max (with rolled-or-average per die), shield capacity and regen, AC, DR, dice counts and sizes, power die size and storage caps, slots used/max, suites used/max, hardpoints and Fire count, speed/turn (role plus mods), fuel/cargo/food capacity, minimum crew, weapon attack/DC/damage (given the crew member), costs and build times, system-damage penalties, travel hours and fuel.

**Player/GM input:** size, role, tier, array assignment, tier ASIs, specialization/mastery/paragon picks, save choice, die rolls, installed mods and equipment, GM-chosen ability penalties (e.g. Frame Makeshift), ranks, prestige, maneuvers, ventures, current HP/shields/dice/power dice/fuel/ammo/overheat, conditions, who is crewing what.

**Other ambiguities/defects:** chapter examples contradict themselves on tier (Falcon AC "at tier 1"; a tier 0 Medium ship called 6 hull dice instead of 5); source text has broken characters for apostrophes and dashes; some table headers are split mid-table; NPC ship stat blocks and encounter rating are missing ("needs to be rewritten"); variants (space stations, extra cargo, custom starting gear) should be optional. Not reviewed in detail: individual tier-feature choices for Tiny/Medium/Large/Gargantuan, each venture and modification text.
