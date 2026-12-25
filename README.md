# Ninja Impact

A slingshot game for the browser. Launch three ninjas, knock down the towers, and squash every Bug hiding in them before time runs out.

**[Play it now](https://ninja-impactx.vercel.app/)** (best on a laptop, all you need is a mouse)

[![Ninja Impact title screen](docs/gambar/title.webp)](https://ninja-impactx.vercel.app/)

<sub>The game is in Indonesian. Names and scores in the screenshots are sample data.</sub>

## How to play

1. Hold the ninja, pull back, and release to launch.
2. Click while the ninja is in the air to use its special move.
3. Clear all the Bugs in a stage to earn a star. There are three stages, so three stars is a perfect run.

You get three ninjas and 30 seconds per stage. The clock only starts at your first launch.

![Aiming with the dotted guide line](docs/gambar/aim.webp)

| Control | Action |
|---|---|
| Drag and release | Aim and launch |
| Click in mid-air | Use the special move |
| `1` `2` `3` or click a card | Choose the next ninja |
| `R` | Start over from stage 1 |
| `F` | Full screen |

## The ninjas

| Gilang, the pangolin | Toke, the gecko | Tala, the flying squirrel |
|:---:|:---:|:---:|
| <img src="docs/gambar/gilang.webp" alt="Gilang smashing into a tower"> | <img src="docs/gambar/toke.webp" alt="Toke pulling a lantern with a sticky rope"> | <img src="docs/gambar/tala.webp" alt="Tala gliding toward a Bug"> |
| Curls into a ball and rolls through blocks | Grabs a block or Bug with a sticky rope and yanks it down | Glides up and down, following your mouse |

## The stages

| 1. Bamboo Garden | 2. Night Market | 3. Server Tower |
|:---:|:---:|:---:|
| <img src="docs/gambar/stage-1.webp" alt="Stage 1, Bamboo Garden"> | <img src="docs/gambar/stage-2.webp" alt="Stage 2, Night Market"> | <img src="docs/gambar/stage-3.webp" alt="Stage 3, Server Tower"> |
| Wake up Si Lemot, the sleepy snail | Si Dobel splits in two when hit, and a swinging lantern blocks the way | Defeat the boss, Si Ruwet, while dodging a floating server |

Each stage has three tower layouts picked at random, and the aiming guide gets shorter as you go.

Si Ruwet has four health points. Take away half of them and his cables snap, which weakens the tower under him.

![Hitting the boss, Si Ruwet](docs/gambar/boss.webp)

## Scoring

| Action | Points |
|---|---:|
| Knock over or break a block | 50 |
| Defeat Si Lemot | 500 |
| Hit Si Dobel, then each of its halves | 250 each |
| Defeat Si Ruwet | 2,000 |
| Combo of 3 or more | 50 × combo |
| Each unused ninja after clearing a stage | 1,000 |
| Hit the rare Golden Bug | 500 |

Every run also earns a badge based on how you played, such as *Raja Kombo* (Combo King) or *Penakluk Ruwet* (Ruwet Slayer).

| Result | Today's top 10 |
|:---:|:---:|
| <img src="docs/gambar/result.webp" width="560" alt="Result screen with three stars and a badge"> | <img src="docs/gambar/leaderboard.webp" width="315" alt="Today's top 10 leaderboard"> |

## Made for events

The game can run unattended on a laptop at a booth:

- **Attract mode:** after 12 seconds without input on the title screen, it introduces a ninja and plays a demo by itself.
- **Host page:** press `Ctrl+Alt+J` to see all scores, remove a name or score, start a new leaderboard, or download a CSV for Excel.
- **Busy mode:** a switch on the host page that asks players to take turns after each run.

Scores are stored only in that browser's local storage. There is no server or account, so each laptop has its own leaderboard.

## Run locally

There is nothing to install or build. You only need Python 3, or any other static file server.

```bash
git clone --depth 1 https://github.com/Devjack404/Ninja-Impact.git
cd Ninja-Impact
python3 -m http.server -d public
```

Then open <http://localhost:8000>.

## Project structure

```
public/            the deployed game
  index.html       page, styles, and font
  js/game.js       physics, stages, ninjas, scoring, and drawing
  js/papan.js      player names, leaderboard, and host page
  js/suara.js      character voices, embedded as data
  js/matter.min.js physics engine
  gambar/          images
  musik/           music
assets/            raw images and audio, not deployed
docs/gambar/       screenshots for this README
vercel.json        tells Vercel to serve public/
```

To change the difficulty, edit the `SET` object at the top of `public/js/game.js`. It holds the time limit, launch power, boss health, aiming guide length, and most point values.

## Built with

- Vanilla JavaScript and HTML5 Canvas, with no framework
- [Matter.js](https://brm.io/matter-js/) 0.20.0 for physics (MIT)
- Web Audio API for sound effects generated in code
- Vercel for hosting
