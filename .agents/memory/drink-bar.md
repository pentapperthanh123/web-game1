---
type: project
created: 2026-11-30
updated: 2026-11-30
---

# Drink Bar (`apps/drink-bar`) — Fast Context

> Full architecture & roadmap: [apps/drink-bar/README.md](../../apps/drink-bar/README.md)  
> Chi tiết cơ chế gameplay: [apps/drink-bar/docs/GAMEPLAY_MECHANICS.md](../../apps/drink-bar/docs/GAMEPLAY_MECHANICS.md)

## Quick Facts
- **Apps**: `client` (`:8070`, 720×1080 30FPS Canvas + React HUD for OBS), `admin` (`:8071`, control panel + AutoBot + Mirror iframe `?mirror=1`), `shared/` (domain logic, config, i18n, audio, TTS, Vite SSE/TTS dev plugin).
- **Commands**: `pnpm dev:drink` (`:8070` + `:8071`), `pnpm dev:drink:all` (includes `server:4000` for real TikTok Live), `pnpm build:drink`.
- **URL Presets**: `?mirror=1`, `?demoScene=idle|orders|pouring|dance|handoff`, `?captureDrink=<recipeId>`.

## Core Architecture
- **State (`client/src/store/drinkBarStore.ts` + `shared/queue.ts`)**: Single active barista station (`activeDrink`; `secondaryDrink` & `activeSlots[1]` kept `null` for NV1). `vipQueue` (sorted `LARGE > MEDIUM > SMALL`) + `normalQueue` (`MAX_QUEUE_TOTAL = 80`, `MAX_GUEST_SLOTS = 24`).
- **Menu (`shared/recipes.ts`)**: 8 recipes (`matcha`, `thai_tea`, `peach_tea`, `lime_tea`, `coffee_milk`, `cacao`, `berry_soda`, `blue_citrus`), 5 brew stages, multi-drink chat parsing (`MAX_CUPS_PER_COMMENT = 3`), sugar/ice modifiers, queued flavor switch.
- **Sync (`coreReceiver.ts` ↔ `adminBridge.ts`)**: 4 channels — `postMessage` (iframe), `BroadcastChannel` (`DRINK_BAR_LIVE_SYNC_V1`), Vite dev SSE hub (`/api/drinkbar-sync/*` on `:8070`), Socket.IO (`drinkbar:sync`, `drinkbar:state`, `live:event`, `game:*` on `:4000`).
- **Audio/TTS (`shared/soundEngine.ts`, `client/src/services/ttsEngine.ts`, `shared/ttsPlayer.ts`)**: Procedural Web Audio SFX + 3 Noel synth dance tracks + MP3 BGM (`/audio/*.mp3`). Priority TTS (`donate > ready > start_brew > order > idle`) via `/api/tts` (Google Translate TTS + Web Speech fallback). Blocked preview iframe relays `RELAY_SFX` / `RELAY_TTS` to Admin.

## Active Backlog & Known Issues
1. **Prod/Preview Sync**: `shared/viteTtsPlugin.ts` lacks `configurePreviewServer`; `server/` lacks snapshot caching for late-joining OBS clients.
2. **Server TTS Cache Bug**: `server/src/routes/ttsProxyRoute.ts:102` caches under `text` instead of `cacheKey` (`${tl}:${text}`).
3. **No Persistence**: Refreshing `:8070` resets `todayDoneCount`, queues, and inventory; `admin/src/App.tsx` overwrites config with `DEFAULT_DRINK_BAR_CONFIG` on mount; `ADMIN_PREFS` in `config.ts` is unused.
4. **Stage Scaling**: `ScaledStage.tsx` uses non-uniform `scale(sx, sy)` instead of `Math.min(sx, sy)`.
5. **Gameplay Gaps**: `applyLikesToState` is currently a no-op; no leaderboard/combo/goal milestone; overflow avatars in `WaitingGuestsStrip.tsx:1230` sit at `top-[984px]` inside TikTok Safe Zone (`y >= 960`).
6. **Tech Debt**: `drawBartender.ts` (4,610L), `drawBarScene.ts` (1,942L), `soundEngine.ts` (1,679L), `queue.ts` (1,372L), `WaitingGuestsStrip.tsx` (1,270L) need modularization; `MiniDrinkSvg.tsx` is unused; zero unit tests.
