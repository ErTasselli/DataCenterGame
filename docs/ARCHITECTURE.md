# Architecture

The game is a static, single-player site: no server, no accounts.

```
src/
  sim/      The game rules. Pure TypeScript: no DOM, React or Phaser.
    data/   Objects, rooms, levels, research, staff and customer tables
  game/     Phaser scene: isometric rendering, input, walking characters
  art/      Pixel art generated at runtime on canvases
  ui/       React and Tailwind interface drawn over the canvas
  store/    Small external stores shared by the UI and the scene, and the saved game
  audio/    Synthesized sound effects
tests/      Rule tests, save tests and a scripted player
```

## Data flow

```
 player input ──► action (sim/actions) ──► GameState ◄── tick (sim/engine), 2 per second at 1×
                                              │
                               clock.version++│
                                   ┌──────────┴──────────┐
                              React HUD            Phaser scene
```

- `GameState` is a single serialisable object and is the whole save file. The random
  generator's seed lives inside it, so a saved game continues deterministically.
- The UI never edits state directly. It calls `act(action)`, and every action returns
  `{ ok }` or `{ ok: false, error }`.
- `computeInfrastructure` derives power, cooling, network, capacity and each object's status
  from the layout. The result is cached in `state.derived`.
- The scene reads the stores every frame and rebuilds floors and walls only when the layout
  changes. React sends it camera commands through a small event bus (`game/bus.ts`).
- `store/save.ts` writes `GameState` to `localStorage` every 15 seconds and when the tab is
  hidden or closed.

## One tick (one game hour)

Events → hardware failures → repairs → infrastructure and temperatures → contracts and
revenue → expenses → new leads and candidates → research → month end → level and
achievements. A month is 720 ticks.

## Adding content

| To add | Edit | Also |
| --- | --- | --- |
| An object | `sim/data/objects.ts` | Draw it in `art/objects.ts` |
| A room type | `ROOMS` in `sim/data/company.ts` | Floor colours in `art/tiles.ts` |
| Research | `TECH` in `sim/data/company.ts` | Read it with `has(state, id)` |
| A random event | `EVENTS` in `sim/events.ts` | |
| An achievement or mission | `sim/progression.ts` | |

Changing the shape of `GameState` in a way old saves cannot absorb means raising
`SAVE_VERSION` and migrating in `loadGame`.

## Deployment

`vite build` emits relative asset paths (`base: './'`), so `dist/` works from any folder,
including a GitHub Pages project site. All art is generated at runtime; fonts are bundled.

## Security

- The build injects a Content Security Policy (`vite.config.ts`). Loading anything from another
  origin means widening it there, so think twice before adding a CDN or an API.
- A stored save is untrusted input. `loadGame` rejects one that could crash or freeze the game;
  extend `isPlayable` when `GameState` gains a field the game indexes or loops over.
- Workflow actions are pinned to commit hashes; Dependabot proposes the updates.
