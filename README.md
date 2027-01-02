# Col Strat (column strategy)

A tiny lane-based military strategy game for the browser, built for phones.

**Play:** https://stewie-steward.github.io/col-strat/

**Theme:** Settings > Video: Future samurai (default), Medieval samurai, Sprites or Retro. The style only changes the look; rules, scores and replay codes are the same in every theme.
- Future samurai: plasma-katana armies on a battlefield at night.
- Medieval samurai: Sengoku Japan in the evening sun. The units become their period counterparts: Ashigaru (matchlock gunners, for Infantry), Cavalry (mounted samurai, for Tank), Glider (for Helicopter), Fire arrows (a gunner firing fire arrows, for Rocketeer), Cannon (for Artillery) and War kite (for Bomber); the obstacles are a muddy puddle, sharpened bamboo stakes (for barbed wire) and an anti-cavalry stake barrier (for dragon teeth). Gliders and war kites are taken from legend: no samurai army is known to have flown.

## How to play
- The map is 7 lanes wide and much longer than wide. Your base (3 lanes wide) is bottom-left, the enemy base top-right; the middle lane has no base, so the bases do not overlap.
- Units only walk straight forward in their lane and shoot enemies in range, also in the neighbouring lanes (reach +1 lane, artillery +2). A unit keeps its target until it dies (or leaves range), then takes the closest one. Units are targeted before obstacles and before the base.
- Each base has a sandbag machine-gun nest per base lane (5 damage/s each, half of an infantry unit, range 2.5, so every direct-fire unit is engaged; artillery with range 3.5 outranges them). A nest hits its own lane; the nest next to the middle lane also covers the middle lane.
- The game opens on the main menu (see below) and only begins when you press Play.
- Tap a unit type, then tap the lower half of a lane to deploy it: the unit is sent when you lift your finger, so you can slide to another lane first, or off the field to cancel. The line above the buttons shows what the chosen unit beats and what it loses to, and arrows beside the enemy health bars say the same on the field (▲ your chosen unit beats it, ▼ it loses; two arrows: one unit against one is enough, one arrow: it takes more; Settings > Game turns them off). A number on a crowded spot says how many units stand there. A round ring under a unit marks your own, a pointed one the enemy's. Press and hold a unit button, or tap **?**, for the cards of all units, the obstacles and the rules; the match waits. With the phone held sideways, seven lane buttons beside the field deploy into the lanes (blue: your base lanes, red: the enemy's, dark red: an enemy is in your half). Keys: `1`-`6` select a unit, `A S D F G H J` deploy into lanes 1 to 7.
- Credits come over time. Spawn units in the left lanes to defend, in the right lanes to attack.
- Boxes: at the far end of the outer lane that has no enemy base lies a box for each side, and from 25 s on one lies in the middle lane (back 30 s after it was taken) for the side that gets there first. Only Infantry can take a box: 100 credits.
- After two defeats in a row the result offers the same on easy; a campaign battle won on easy gives the win star only.
- The enemy watches what you buy. If one unit is most of your recent spending, it prepares the counter for it (shown as "Enemy expects" beside its base).
- Defending pays: a unit that falls in the half of the other side gives that side a quarter of its price.
- Late game: from 45 s on every hit on a base counts double and both sides earn 30% more; from 75 s hits count three times.
- A base has three parts. When a third is gone it stops there, fires one volley (150 damage to every enemy within 4.2 tiles), cannot be hurt for 5 s. Its owner then chooses how to rally (keys `7` `8` `9`): **War taxes** (20% more income for the rest of the match), **Veterans** (units sent from then on have 25% more health) or **New order** (the order is ready again at once); the computer takes one of the first two, and a match against the computer waits for the choice. It smokes in the second part, burns in the last and collapses before the result is shown.
- Order: after destroying enemy units worth 500 credits you get one order per match: **Air strike** (enemy units in a lane and the two beside it lose 120 HP), **Smoke** (they and the base guns there hold their fire for 8 s) or **Repair** (your base gets 300 HP back). Tap **Order** (key `o`), then a lane. In a match between two players both have one. The computer has none.
- Obstacles are random each round and point-symmetric, so both sides get the same course. **New field** (top of the field) rolls a new course, only until your first purchase.
  - Puddle: slows infantry and tanks by 50%.
  - Barbed wire (coil): 15 damage per second to infantry while moving through it.
  - Dragon teeth (concrete pyramids): 20 damage per second to tanks and artillery while moving through them; they never block and have no HP.
  - Ground obstacles only damage units that are moving: a unit that stands still (shooting, or queued behind another unit) takes nothing.
- Destroy the enemy base (850 HP) before yours falls.

## Units
Top button row = basic units, bottom row = specialists (same column = same movement class). Damage multipliers against foot / tracked / air / base. Keys `1`-`6` select in button order.

| Unit | Class | Cost | HP | Dmg x rate | Range | Speed | foot | tracked | air | base |
|---|---|---|---|---|---|---|---|---|---|---|
| Infantry (3-man team) | foot | 45 | 80 | 10 / 1.0 s | 1.5 | 0.7 | 1 | 1 | 0.6 | 1 |
| Tank | tracked | 125 | 200 | 16 / 1.0 s | 2.0 | 1.0 | 1 | 1 | 0.6 | 1 |
| Helicopter | air | 120 | 110 | 7 / 0.5 s | 1.8 | 1.2 | 1.5 | 0.7 | 0.8 | 0.8 |
| Rocketeer | foot | 90 | 90 | 19 / 1.5 s | 2.0 | 0.65 | 0.6 | 3 | 3.5 | 1 |
| Artillery | tracked | 150 | 60 | 40 / 2.0 s | 3.5, min 1.5 (reach 2 lanes) | 0.6 | 0.8 | 1.7 | 0 | 0.5 |
| Bomber | air | 320 | 220 | 26 / 1.0 s | 2.2 | 1.5 | 1 | 1 | 1 | 1.7 |

Who beats whom at the same cost:

| Unit | beats | loses to |
|---|---|---|
| Infantry | Rocketeer | Tank, Helicopter, Bomber |
| Tank | Infantry, Helicopter | Rocketeer, Artillery |
| Helicopter | Infantry, Artillery | Tank, Rocketeer, Bomber |
| Rocketeer | Tank, Helicopter, Bomber, Artillery | Infantry |
| Artillery | Tank | Helicopter, Rocketeer, Bomber |
| Bomber | Infantry, Helicopter, Artillery | Rocketeer |

**Working together:** foot units just behind or beside your Tank take 35 % less damage from units (cover). Artillery with your Helicopter in its lane or beside it reaches 1.2 tiles further (spotter). The same counts for the enemy.

Artillery cannot hit anything closer than 1.5 tiles (units or base), so enemies that get close are safe from it.
Speed is in tiles per second times 1.5.

Shots are visible bullets: small and many (infantry, helicopter, turrets), medium (tank: two shells, one per barrel, same total damage; rocketeer rocket), big (bomber), big arcing shell (artillery). Damage is applied instantly, the bullets are only visual.

Income: 14 credits/s for both sides by default. Settings > Game has the leaderboard name, the difficulty (Easy / Normal / Hard / Elite = enemy income x0.7 / x1.15 / x1.22 / x1.38 of yours, Elite opens after a win on Hard, applied to a running game right away; a harder computer also defends and picks the matching unit more often, answers an army of only one or two kinds with its counters and saves for waves) and a credits/s slider (5 to 100, applies to both sides; saving a new pace starts a new game). All are remembered in the browser. Until a level is chosen, matches are on Easy up to the first win and on Normal after it. Settings > Game also has **Game speed** (slow, calm, normal; only against the computer), **Larger text** and **Stronger contrast**. Start credits: 40 for you, 10 for the enemy. Infantry vs infantry: exactly 8 shots.

## Battles
After the first finished match, Play opens "Choose a battle": a quick match on a chosen level, the battle of the day (the same enemy, field and special rule for everybody) or the campaign of ten battles with up to three stars each (win; keep half of your base; use five kinds of units). Six enemy commanders buy in different ways, and there are several kinds of fields and special rules. Five of them have a trick of their own: the Iron General's Tanks have a quarter more health, the Horde Captain's Infantry is cheaper, the Sky Marshal's aircraft are cheaper, the Siege Master's Artillery is dug in and takes half damage from the ground while it stands, and the Night Raider's units cannot be hit from more than 2 tiles away.

Campaign stars open six perks (at 2, 4, 7, 10, 14 and 18 stars), of which up to two are taken into a campaign battle: Field medic, War chest, Thick walls, Heavy guns, Signals (the order comes sooner) and Cheap wings. Battles do not enter the leaderboard.

## Main menu
The game opens on the main menu: **Play** (new singleplayer game), **Continue** (the running match, also after a reload or when the phone has closed the page), **Join** and **Host** (multiplayer, greyed out for now), **Leaderboard**, **Settings** and **Quit** (back to the hub when played from there; otherwise it closes the tab where the browser allows it and shows a goodbye screen when not). The menu button in the game opens it again and pauses the game. Settings has five tabs (Game, Replay, General, Audio, Video); changes are applied with **Save**, **Reset** restores the defaults, the back arrow discards. Audio has mute, volume, effects and music (a quiet layer during a match, a second one joins when a base is down to its last third); these settings are shared by all games of the family. Video has **Fewer effects** (no flashes and no shaking; also follows the device's wish for less motion), **Show FPS** and **Battery saver** (draws at most 30 frames per second and at lower pixel density; the game rules are not affected). Settings > General: **Restart game** reloads the app, **Device info** helps with bug reports, **Delete save data** removes this game's data from the device after a confirmation.

## Score and leaderboard
Every finished game gets a score (shown on the end screen) and is added to a leaderboard (main menu) that is stored in the browser (`localStorage`, survives closing the tab or the home-screen app; the best 20 games are kept, no server; Safari and the home-screen app each have their own board).
- The sum is multiplied by the difficulty: easy x0.8, normal x1, hard x1.25, elite x1.5. The easiest setting used in a match counts.
- Win 1000, loss 0.
- Base damage: up to 400 (share of the enemy base HP you destroyed).
- Effectiveness: up to 400 = 400 x (credit value of enemy units destroyed / (that + value of your units lost)). Only enemies that your own units have hit count, so a match without a purchase gives 0 points.
- Win only: Speed up to 600 = 600 x (1 - t/400 s) where t is measured in reference pace (credits earned / 14), so the slider does not change the speed formula itself (but it does change how hard the AI is, higher income = harder matchup, so compare scores only at the same credits/s; each leaderboard row shows the pace and difficulty). Thrift up to 600 = 600 x (1 - credits spent/4400).
- Before the difficulty factor a win scores 1400 to 3000, a loss at most 800. Rows with `*` had the slider or difficulty changed during the game. At high credits/s the Thrift and Speed parts reach 0 (4400 credits spent, 400 s reference time), so scores are much lower there.

### Ranks, name, replay
- The score gives a military rank: General (4 stars) from 2400 points, Lieutenant General (3) from 2000, Major General (2) from 1400, Colonel (1) from 500, Recruit below. The name comes from the settings (default "Strat", max 12 characters).
- After every game the end screen shows a replay code `ST9.<seed>.<income x10>.<name>.<end tick>.<w|l>.<start difficulty>.<moves>` (all base 36). The game is deterministic: seeded RNG (mulberry32) for obstacles and AI, fixed 1/60 s ticks, only your moves are input (deploys, orders, obstacle regen, difficulty changes, each with its tick). Settings > Replay > Load replay plays it back at 1x, 2x or 4x with play/pause and exit, marked REPLAY on the field; leaderboard rows have a play button and next to it a copy button (two sheets icon) that copies that row's replay code.
- Replays belong to one rules version. Codes of rules 3 to 6 (`ST3` to `ST6`) still play under those rules, and a running match of those rules goes on. Codes of older rules (`ST2`, `CS1`) are named as old and do not play; leaderboard rows from older rules keep their score without the play button.

## Two players
When the game is opened from the play hub (the multiplayer server), Join and Host in the main menu open the hub, and a match started there goes straight into the game: you and your opponent each play one base with the same credits and income, no enemy AI, no pause. The board is turned for the second player so everybody sees their own base at the bottom in blue, and both names are shown at the top. The menu button offers to forfeit. Matches are not saved to the leaderboard. On the GitHub Pages version the multiplayer buttons stay greyed out.

## Pictures without playing
Adding `?demo` to the address opens the asset sheet: every unit, building, field object and effect of each theme. `?demo=scene` shows one frozen moment of a battle (`&theme=painted`, `medieval`, `sprites` or `classic`). Neither changes anything that is saved.

## Playing on a phone
After one visit the game also starts without a network (a service worker keeps its files; with a network the newest ones are always used). Double-tap zoom, pinch zoom and text selection are disabled. On iOS you can add the page to the home screen to play it full screen; after an update, remove and re-add the icon if the layout looks off. Settings > Device info shows the viewport values the browser reports.

## Development

This repository is a mirror: the game is developed elsewhere and published here as full source, so changes made directly here are not kept.

No build step: serve the folder and open it (`python3 -m http.server`). Tests run with Node:

```sh
node test/rules.js
```
