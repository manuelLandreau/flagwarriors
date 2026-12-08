<p align="center">
  <a href="https://flagwarriors.onrender.com"><img src="./apps/client/src/assets/img/fw.png" alt="Flag Warriors" width="440"></a>
</p>

<p align="center">
  <a href="https://github.com/manuelLandreau/flagwarriors/releases"><img src="https://img.shields.io/badge/version-3.0.0-e76e55?style=flat-square" alt="Version 3.0.0"></a>
  <a href="https://github.com/manuelLandreau/flagwarriors/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/manuelLandreau/flagwarriors/ci.yml?branch=main&style=flat-square&label=CI" alt="CI"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-209cee?style=flat-square" alt="License: Apache-2.0"></a>
</p>

<p align="center">
  <b>Capture the flag meets Age of Empires 2, in tiny pixels.</b><br>
  A 1 vs 1 online strategy game that runs in your browser and installs on your phone.
</p>

<p align="center">
  <a href="https://flagwarriors.onrender.com"><b>▶ Play now</b></a>
</p>

<p align="center">
  <img src="./docs/home.png" width="230" alt="Home screen">
  &nbsp;
  <img src="./docs/setup.png" width="230" alt="Building a camp">
  &nbsp;
  <img src="./docs/battle.png" width="230" alt="A warrior running home with the enemy flag">
</p>

## How to play

Each player gets the bottom half of the map and the same army:

|     |                |                                                      |
| --- | -------------- | ---------------------------------------------------- |
| ⚔️  | **5 warriors** | Fight with swords when they meet an enemy.           |
| 🏹  | **2 towers**   | Shoot arrows at every enemy in range.                |
| 🧱  | **14 walls**   | Drag your finger to draw them, Age of Empires style. |

1. **Build.** Place everything in the lit area. You can block paths, but you can never wall your own flag in.
2. **Ready.** The enemy camp is revealed once both players are ready.
3. **Fight.** Tap a warrior, then a tile: it finds its own way around walls.
4. **Win.** Bring the enemy flag back to your base, or wipe out the enemy army. A dropped flag goes back home as soon as one of its owners touches it.

Play a **quick match** against whoever is waiting, or **create a room** and send the 4-letter code (or the link) to a friend. The game speaks English, French and Spanish.

## What's new in V3

V3 is a complete rewrite. The client and the [server](https://github.com/manuelLandreau/flagwarriors-server) now live in this single repository.

- **Fair play.** The server runs the battle and streams it to both players. Before, each browser decided damage, deaths and victory on its own, which led to desyncs (and made cheating trivial).
- **Private rooms** with a short code and a shareable link, proper matchmaking, and a clear message when your opponent leaves.
- **Gameplay fixes:** blue enemies (they used to wear your red), the winner no longer reads "You loose", undo really removes walls, hearts count the right warriors, language and sound settings are remembered, and many more.
- **New look, same soul:** NES.css menus, a HUD built for phones, health bars, a pixel chat, continuous ramparts.
- **Modern stack**, every dependency updated or replaced when it was abandoned:

|                   | V2                                                  | V3                                              |
| ----------------- | --------------------------------------------------- | ----------------------------------------------- |
| Build             | Create React App (ejected), webpack 2               | Vite 8                                          |
| Language          | TypeScript 2                                        | TypeScript 7                                    |
| Game engine       | Phaser 2 (CE)                                       | Phaser 4                                        |
| UI                | React 16, React Router 4, knacss, react-chat-widget | React 19, React Router 8, NES.css               |
| Network           | Socket.io 2, peer-to-peer relay                     | Socket.io 4, authoritative server, typed events |
| Path finding      | easystar.js on each client                          | easystar.js on the server                       |
| Offline / install | sw-precache                                         | vite-plugin-pwa (Workbox)                       |
| Quality           | tslint, no tests                                    | Biome, Vitest, GitHub Actions                   |
| Hosting           | Netlify + Heroku                                    | one Docker service on Render                    |

## Project layout

```
apps/
  client/     Vite + React + Phaser PWA: menus, HUD, rendering, input
  server/     Express + Socket.io: matchmaking, rooms, 10 Hz game loop
packages/
  shared/     Code used by both: rules, constants, camp validation,
              battle simulation and the socket protocol types
```

Every player sees their own camp at the bottom. The server works in a single "board" frame (player 0 at the bottom) and each client rotates it for display. Game balance (hit points, damage, ranges, speeds) lives in [`packages/shared/src/constants.ts`](./packages/shared/src/constants.ts).

## Getting started

Requirements: Node.js 22.12 or later, and pnpm 10 (`corepack enable` installs it).

```sh
pnpm install
pnpm dev
```

This starts the server on port 3000 and the client on http://localhost:5173 (Vite proxies the websocket). Open the game in a normal window and in a private one to play against yourself.

| Command          |                                                         |
| ---------------- | ------------------------------------------------------- |
| `pnpm dev`       | Client and server with hot reload                       |
| `pnpm test`      | Unit and integration tests (Vitest)                     |
| `pnpm lint`      | Lint and formatting check (Biome), `pnpm format` to fix |
| `pnpm typecheck` | TypeScript on every package                             |
| `pnpm build`     | Production build of the client and the server           |
| `pnpm start`     | Serves the built game on http://localhost:3000          |

## Deployment

The live game runs on [Render](https://render.com) as a single Docker web service: the Node server hosts the PWA and the websocket on the same origin, so there is nothing to configure.

- **Render:** create a Blueprint from this repository ([`render.yaml`](./render.yaml)), or a Web Service with the Docker runtime. Each push to `main` redeploys. On the free plan, the service sleeps after 15 minutes without players and takes about 50 seconds to wake up.
- **Anywhere else:** `docker build -t flagwarriors . && docker run -p 3000:3000 flagwarriors`, or `pnpm build && pnpm start` on any Node host.
- **Split hosting** (optional): serve `apps/client/dist` from a static host such as Netlify ([`netlify.toml`](./netlify.toml)), build it with `VITE_SERVER_URL=https://your-server`, and start the server with `CORS_ORIGIN=https://your-client`.

| Server variable | Default            |                                            |
| --------------- | ------------------ | ------------------------------------------ |
| `PORT`          | `3000`             | HTTP and websocket port                    |
| `CLIENT_DIR`    | `apps/client/dist` | Built client to serve, if present          |
| `CORS_ORIGIN`   | none               | Comma-separated origins allowed to connect |

## History

Flag Warriors started in 2016 with jQuery and a game plugin, became a Phaser 2 + React app in 2019, and was rebuilt from scratch for V3 in 2026. It has always been a playground to learn JavaScript, and contributions are welcome.

## License

[Apache-2.0](./LICENSE) © Manuel Landreau
