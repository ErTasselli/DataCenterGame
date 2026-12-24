<div align="center">

# Datacenter Tycoon

**Start with an empty server room. Build an empire.**

An isometric pixel-art management game that runs in your browser:
nothing to install, no sign-up.

[![Deploy](https://github.com/ErTasselli/DataCenterGame/actions/workflows/static.yml/badge.svg)](https://github.com/ErTasselli/DataCenterGame/actions/workflows/static.yml)

### [▶ Play now](https://ertasselli.github.io/DataCenterGame/)

<img src="docs/screenshot.jpg" alt="A level 4 datacenter filled with racks, cooling units and staff" width="900">

</div>

## What you can do

| | |
| --- | --- |
| 🏗️ **Build** | Eleven room types, racks, networking, power, cooling, raised floors and furniture, with drag and drop |
| 💶 **Run the business** | Electricity, cooling, maintenance, salaries, connectivity, loans and a monthly profit and loss |
| 🤝 **Serve customers** | Dedicated servers, colocation, cloud, GPU, AI training and HPC, each with a budget and an SLA |
| 👷 **Hire a team** | Eight roles, shown as characters who walk the datacenter and repair faults |
| 🔬 **Research** | New technologies and server generations |
| ⚡ **Survive** | Outages, hardware failures, cyberattacks, energy price spikes and demand surges |
| 🎯 **Chase goals** | Daily missions, weekly challenges and achievements |

## Getting started

1. **Infrastructure → Network:** place an *Edge Router* and an *Access Switch*.
2. **Infrastructure → Compute:** place a *Server Rack*.
3. **Customers:** accept a lead. Capacity is assigned automatically and revenue starts.
4. Before adding more racks, add a *PDU* (power) and an air conditioner (cooling).
5. **Employees:** hire a *System Administrator*, who repairs faults for you.

Badges above objects show hardware that is broken, unpowered, unplugged, overheated or under
attack. Offline hardware earns nothing, and unhappy customers leave.

<div align="center">
<img src="docs/screenshot-customers.jpg" alt="The customers panel, showing the budget, requirements and SLA of each lead" width="900">
</div>

## Levels

Each level needs monthly revenue, active contracts and reputation. The **Statistics** panel
shows what you are still missing.

| Level | Company | Monthly revenue | Contracts | Reputation |
| :---: | --- | ---: | :---: | :---: |
| 1 | Small server room | | | |
| 2 | Small datacenter | €3,500 | 2 | |
| 3 | Colocation provider | €12,000 | 4 | 35 |
| 4 | Enterprise datacenter | €45,000 | 6 | 40 |
| 5 | Cloud infrastructure provider | €150,000 | 8 | 45 |
| 6 | AI computing facility | €650,000 | 12 | 50 |
| 7 | Hyperscale datacenter | €3,500,000 | 16 | 55 |
| 8 | Global datacenter company | €12,000,000 | 22 | 60 |

One game month lasts six minutes at 1× speed (you can pause, or run at 2× and 4×).
Time stops when you close the tab.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / arrow keys | Walk |
| Click the floor | Walk there |
| Click an object, an employee or a room's name | Inspect it |
| Drag from a shop card, or click it and then a tile | Place |
| Drag a placed object | Move it |
| Drag the ground / mouse wheel | Pan / zoom |
| `Q` `C` `E` `R` `Esc` | Rotate view, center, use nearby object, rotate item, cancel |
| Touch | Tap to place and select, drag to pan, pinch to zoom |

## Privacy and security

- **No data is collected.** No accounts, cookies, analytics or requests to other sites.
  Your game stays in your browser's `localStorage`.
- **Content Security Policy** on the published page: it can only load its own files, and it
  cannot submit forms or contact outside servers.
- **Saves are checked** before they are loaded: on GitHub Pages all the sites of one user share
  the same browser storage, so a tampered save is rejected.
- **Hardened publishing:** GitHub Actions pinned to exact commits, least-privilege permissions,
  no third-party install scripts, `npm audit`, and updates through Dependabot.
- **Limits:** GitHub Pages cannot send custom HTTP headers (so another site could show the page
  in a frame), and GitHub logs visits according to its own privacy statement. The game runs
  entirely in your browser, so you can cheat in your own game if you want to.

To delete your game, use **Settings → Start a new company**, or clear the site data in your
browser. If you find a problem, open an [issue](https://github.com/ErTasselli/DataCenterGame/issues)
and leave out personal data.

## Development

React 19, TypeScript, Phaser 3, Tailwind CSS 4, Vite and Vitest. Requires Node 22.12 or newer.

```bash
git clone https://github.com/ErTasselli/DataCenterGame.git
```

```bash
cd DataCenterGame
```

```bash
npm install
```

```bash
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on http://localhost:5173, reachable from your computer only |
| `npm test` | Tests, including full games played automatically (a few minutes at most) |
| `npm run build` | Type check and production build into `dist/` |
| `npm run preview` | Serve the build |

The game rules (`src/sim`) are plain TypeScript, kept apart from the graphics: see
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

Every push to `main` runs the [workflow](.github/workflows/static.yml), which tests, builds and
publishes the site. Pull requests are tested but never published. A fork needs one setting:
**Settings → Pages → Source: GitHub Actions**.

## Known limits

- A game does not move between devices, and clearing the site data deletes it.
- With the game open in two tabs, the last one to save wins.
- The phone layout has only been tried in an emulated screen.
- Sounds are synthesized in code and have not been listened to.

---

Original art, drawn in code: the game uses no Habbo Hotel assets and is not affiliated with
Sulake or NVIDIA. Those names are trademarks of their owners.
