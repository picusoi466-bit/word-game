# Chainfall — catch letters, chain words

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/picusoi466-bit/word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/picusoi466-bit/word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

A browser word game for the make.fun bounty
[Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01).

## The game

Letters rain from the sky. Catch them in your tray and they land in your rack
— then type a word from the rack and press Enter to forge it. You have 90
seconds; every forged word scores its letter values, longer words earn a bonus,
and chaining words earns more.

## The twist: the chain

Every word you forge must **start with the last letter of the word before it**.
Forge STONE and your next word must start with E. The letter you need falls as
a **gold tile** far more often than the rest, so the game becomes a hunt: catch
the gold, keep the chain alive, and every link in the chain adds +5 points to
the next forge. The first word is free — any letter goes.

## The streak

Forge clean words one after another with no miss in between and a **streak
multiplier** builds: two clean forges pay x2, four pay x3. One refused word —
too short, off-chain, or not in the dictionary — drops the streak back to x1.
The streak is what a careful player protects.

## Frenzy

Every **5th link** in the chain opens a **Frenzy**: 10 seconds where every
forge pays double and the gold chain letter rains down far more often. Forging
inside a frenzy stretches it by 2 seconds, so a hot chain can ride one window
into the next milestone. A long chain is worth protecting because the fifth
link pays for the next ten seconds.

## Final rush

The last 15 seconds are the **Final Rush**: letters spawn faster and fall
quicker, the frame pulses red, and a player behind can still catch up. A round
ends on a scramble, not a fizzle.

The HUD keeps the story visible: the last three forged words trail under the
score, and every catch bursts into sparks as the tray flashes.

## Controls

- **Move the tray:** ← → arrow keys, or move the mouse
- **Build a word:** type its letters on the keyboard, or click rack tiles
- **Forge the word:** Enter (Backspace removes the last letter)
- **Dump the rack:** Del, or click "Dump rack" — empties the rack when it holds
  no word under the chain rule, at the cost of your streak
- **Pause:** P or Esc — Space or click starts and restarts

## How to run

Open `game/index.html` in a desktop browser, or serve the folder locally:

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network, no libraries — plain static files plus the
standard-library hand-in in `main.ts`.
