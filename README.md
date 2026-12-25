# Sorry Not Sorry

A party board game for the browser, in the spirit of Mario Party 2. Everything you see and hear (models, textures, music, sound effects) is generated in code. No asset files.

## Run it

```sh
npm install
npm run dev      # local dev server
npm run build    # type-check + production build into dist/
```

## Controls

| Action | Gamepad | Keyboard |
| --- | --- | --- |
| Move | Left stick / D-pad | WASD / arrow keys |
| A (confirm, jump) | A | Space / J |
| B (back) | B | Left Shift / K |
| Start | Start | Enter / Esc |

## Online play

From the title screen pick **Host online game** to get a four-letter room code and an invite link. Friends pick **Join online game** and type the code, or just open the link. Up to 4 players; CPUs fill empty seats, and take over for anyone who disconnects.

Under the hood it's deterministic lockstep over WebRTC (PeerJS): every browser runs the same game from the same seed at a fixed 60 Hz, and only controller input crosses the network. The host collects each frame's input from everyone and broadcasts it, so all players simulate identical frames. The free PeerJS cloud broker introduces the players; there is no game server. Some strict networks block direct peer connections (no TURN relay is configured).

For local testing you can run your own broker (`npx peer --port 9000`) and add `?peerhost=127.0.0.1&peerport=9000` to the URL.

## Items

You carry one item at a time. Get them from purple gift spaces or the yellow shop space, and use them before you roll.

| Item | Price | Effect |
| --- | --- | --- |
| Turbo Boot | 5 | Roll two dice |
| Gold Boot | 10 | Roll three dice |
| Skeleton Key | 5 | Opens the locked gate shortcut (used automatically) |
| Swap Block | 10 | Swap places with a random rival |
| Duel Glove | 10 | Duel a rival for coins in a 1-on-1 minigame |
| Pickpocket Chest | 15 | Steal a rival's item |
| Star Lamp | 25 | Warp to the star |
| Cork Cannon | 5 | Shoot a rival up to 5 spaces away (either direction) for 4 damage |
| Storm Jar | 10 | Zap any rival on the board for 3 damage |
| Snap Trap | 5 | Hide a trap on your space; the next rival to step on it takes 5 damage |
| Quake Drum | 10 | 3 damage to every rival within 3 spaces |
| Bowling Boulder | 15 | Roll a boulder 10 spaces ahead; 4 damage to every rival in its path |
| Fizz Bomb | 10 | Lob at a rival up to 6 spaces away; 3 damage to every rival within 1 space of them |
| Sky Anvil | 15 | Drop an anvil on the rival in the lead for 6 damage |
| Sunbeam Prism | 10 | 3 damage to every rival up to 8 spaces behind you |
| Jelly Mines | 10 | Scatter 3 mines within 4 spaces; each deals 3 damage to the first rival to step on it |
| Leech Lantern | 10 | Drain 3 HP from a rival up to 4 spaces away and keep it |
| Cream Pie | 5 | 2 damage to a rival up to 3 spaces away, and their next roll only goes up to 5 |
| Gloom Spores | 10 | Poison any rival: 1 damage at the start of each of their next 3 turns |
| Grapple Hook | 10 | Yank a rival up to 7 spaces away onto your space and hit for 2 |
| Snare Net | 10 | 1 damage to a rival up to 5 spaces away, and they skip their next move |
| Hornet Hive | 15 | 2 damage to every rival on the board |
| Berry Tonic | 5 | Heal 5 HP |
| Bubble Shield | 10 | Blocks the next hit of any kind (poison still ticks) |
| Mirror Shell | 15 | The next attack a rival aims at you bounces back at them |

### Board HP and knockouts

Everyone starts with 10 HP on the board. Every item from the Cork Cannon down is a combat item: 15 that deal damage and 3 that heal or guard you. Status effects (shield, mirror, poison, net, dizzy) show as badges under the HP bar and around the character, and a knockout clears them. A player who drops to 0 HP is knocked out: half their coins (rounded up) spill onto spaces within 2 steps of where they fell, and they respawn at the start with full HP. Any other player who walks past or lands on a spilled pile scoops it up; you can't loot your own coins. Snap Traps, Jelly Mines and spilled coins trigger on every space you pass, not just where you stop.

Orange bolt spaces start a battle: everyone pays into a pot and the minigame winners split it. In the last 5 turns blue and red spaces count double. At the end, three bonus stars go to the top minigame earner, the richest moment and the most green spark spaces.

## Minigames

Every minigame has its own rules and CPU players. Ones marked ⚔ can also settle Duel Glove fights.

Before each minigame a preview screen shows its rules and controls, with a practice pad for every player: your character walks in place with the stick and acts out each button, with a bubble saying what that button does in this game. Press **Start** when you're ready and pick **Play for real** or **Practice round** (B backs out). Once every human has picked, a practice round runs if anyone asked for one (Start ends it early), then it's back to the preview. Online, everyone's picks travel as normal lockstep input, so all players stay in sync.

| Type | Minigames |
| --- | --- |
| 4-player | Bumper Brawl ⚔, Hex Hop ⚔, Bomb Drop ⚔, Trace Race ⚔, Coin Shower ⚔, Quick Draw ⚔, Pump Pump Pop ⚔, Parrot Says ⚔, Paint Panic ⚔, Sweep Leap ⚔, Archer Alley ⚔, Platform Pop ⚔ |
| 2 vs 2 | Puck Rush, Cannon Volley, Tug Tussle, Treasure Haul, Hoop Troop |
| 1 vs 3 | Rolling Rock, Beam Me Up, Peekaboo Panic, Snowball Siege, Giant Shove, Ghost Hunt, Bridge Burn, Hammer Drop, Sniper Tower |

## Dev shortcuts

- `?debug=board&turns=10&board=western`: board game with four CPUs (`pirate`, `western` or `space`)
- `?debug=minigame&id=bumper&play=1`: loop one minigame (`play=1` gives you seat 1, `duel=1` plays it one on one)
- `?debug=ending`: results screen with sample numbers
- `?debug=model&id=rex`: turntable for one model (any character id, or `star`, `coin`, `grudge`, `gate`, `spaces`...)
- `?quality=low|medium|high|ultra`: pin the graphics quality (it adapts by itself otherwise)
- `?speed=4`: run the game faster

## Layout

```
src/
  core/     game loop, scene manager, seeded RNG
  render/   renderer, post effects, physically based surfaces, sculpting toolkit, shared props
  input/    keyboard + gamepad unified as Controllers
  audio/    WebAudio synth voices, SFX recipes, step sequencer, songs
  board/    board graph, spaces, dice, items, HUD, the Grudge
  minigames/ minigame framework and the minigames
  net/      PeerJS transport and lockstep netcode
  scenes/   title, online lobby, character select, setup, board, ending
  ui/       HTML overlay helpers and styles
```

## Deploy

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`. In the repo settings, set Pages to deploy from GitHub Actions.
