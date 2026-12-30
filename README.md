# Galli to Galaxy

An open-world cricket game that runs in your browser. Walk, drive and fly around town, find a match, and play your part in it. You start in a back lane and work your way up to alien teams in deep space.

**[Play now](https://e10.github.io/galli-to-galaxy/)**. Nothing to install and no account. The first visit downloads about 4 MB.

![Batting at Chai Gali, with the score on a chalkboard and houses behind the wall](docs/screenshots/galli-batting.jpg)

## How it works

1. **Find a ground.** Open the map, pick a ground, and follow the blue route. Borrow a ride if it is far.
2. **Pay one token to play.** You start with 5.
3. **Choose your part:** batter, bowler, wicketkeeper or all-rounder. You play only that part, and the rest of the match plays out around you.
4. **Earn tokens back.** Player of the match pays 3, best bowler 2 and best fielder 2.
5. **Gain reputation** to unlock the next level.

Leaving a match early, even after you are out, costs one more token and any award. The match finishes without you. If you run out of tokens, galli grounds let you play for free.

Grounds that are a player short will call you. You can be in only one match at a time.

![The map of Mohalla, showing the route to Tanki Maidan with turn-by-turn directions](docs/screenshots/map-route.jpg)

## Controls

### Phone and tablet

Hold a phone sideways. Tablets work either way up.

| To do this | Do this |
|---|---|
| Walk, run or steer | Left thumb on the stick. Push it all the way to run |
| Look around | Drag anywhere else |
| Enter a ground, ride or get out | Tap the gold button when it appears |
| Bat | Choose Defend, Drive or Loft, then tap as the ball reaches you. Tap left or right to aim |
| Run between the wickets | Tap **Run** once for each run |
| Bowl | Drag to aim, pick a delivery, tap **Bowl**, then tap **Release** on the gold mark |
| Catch | Tap the ring as it closes |
| Use the map | Drag to move, pinch to zoom, tap to drop a pin |

![Riding a scooter on a phone, with a thumb stick on the left and Brake and Gas on the right](docs/screenshots/phone-riding.jpg)

![Batting on a phone at the World Arena, with Defend, Drive and Loft buttons above the score](docs/screenshots/phone-batting.jpg)

### Keyboard and mouse

| To do this | Press |
|---|---|
| Move or drive | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> |
| Sprint | <kbd>Shift</kbd> |
| Jump, or climb when flying | <kbd>Space</kbd> |
| Descend when flying | <kbd>Shift</kbd> |
| Enter a ground, ride or get out | <kbd>E</kbd> |
| Open the map or phone | <kbd>M</kbd> or <kbd>Tab</kbd> |
| Bat | Aim with the mouse and click as the ball reaches you. Hold <kbd>W</kbd> to loft, <kbd>Shift</kbd> to defend |
| Run between the wickets | <kbd>Space</kbd> once for each run |
| Bowl | <kbd>1</kbd> to <kbd>4</kbd> pick a delivery. Aim, click to run in, click again on the gold mark |
| Catch | Move your hands to the ring and click as it closes |
| Turn sound on or off | <kbd>V</kbd> |

## From galli to galaxy

| Level | Overs a side | Reputation needed | Where |
|---|---|---|---|
| Galli | 2 | 0 | Mohalla |
| Club | 3 | 40 | City |
| District | 5 | 110 | City |
| State | 5 | 220 | Coast |
| National | 8 | 380 | Coast |
| World | 10 | 600 | Coast |
| Orbital | 5 | 850 | Orbit |
| Intergalactic | 5 | 1100 | Deep space |

The scoreboard grows up with you, from chalk on a blackboard to full television graphics.

![A wicket at the World Arena, with ball tracking and television graphics](docs/screenshots/world-wicket.jpg)

![The scorecard after a World level match](docs/screenshots/scorecard.jpg)

### Know your aliens

Each species has one strange skill, and each skill can be beaten.

| Species | What they do | What to do |
|---|---|---|
| Chronovores | Rewind one bad ball an over | Play it differently the second time |
| Splitters | Turn one ball into three | Watch for the one with a shadow |
| Octobats | Hold four bats | Bowl at the lane without a glowing bat |
| Gravitons | Flip gravity when the pitch glows | Wait, because the ball floats in late |
| Mimics | Learn your last move | Never repeat yourself |
| Phasers | Cannot be out while faded | Save your best ball for when they are solid |
| The Hive | Drift to where you like to hit | Change where you hit |
| Sleepers | Make the ball vanish in flight | Trust the ripple where it lands |

![Facing the Octobats at Fungal Fields, under a purple sky](docs/screenshots/alien-match.jpg)

## Getting around

Ride your own scooter, or borrow a car, plane, helicopter and more. Borrow someone else's and the police may come after you. Break their line of sight and stay hidden to lose them. If they catch you, you lose the ride but keep your tokens.

![A street in the city, with a paraglider and a scooter to ride](docs/screenshots/city.jpg)

## Add it to your home screen

Installed, the game opens like an app, fills the screen and plays without a connection.

| Device | How to install |
|---|---|
| iPhone or iPad | In Safari, tap **Share**, then **Add to Home Screen**. You may have to tap **View More** to see it |
| Android | In Chrome, open the menu, then tap **Add to Home screen** or **Install app** |
| Computer | In Chrome or Edge, click the install icon in the address bar |

Open the game once with a connection before you play offline. When there is a new version, it downloads while you play and appears the next time you start.

To tell friends, press **Share** on the title screen, or after a match to include your score.

## Good to know
- On iPhone and iPad, the installed game keeps its own career, separate from the one in Safari. Install it before you get far.

- Your career is saved in your browser. Clearing the site's data erases it.
- If the game feels slow, open the phone and change **Graphics**.
- You need a recent browser with WebGL 2.

## Credits

The game is written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly. [Three.js](https://threejs.org) draws it. Three.js and the Blood `ui.web` host files keep their own licences, in `vendor/` on the published site.

The public repository holds only the built game.
