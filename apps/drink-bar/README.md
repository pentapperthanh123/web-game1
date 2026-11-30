# Drink Bar Live (`apps/drink-bar`)

> 📖 **Tài liệu phân tích chuyên sâu**:
> - [Cơ chế Gameplay chi tiết (Gameplay Mechanics)](./docs/GAMEPLAY_MECHANICS.md)

Interactive 2D **TikTok LIVE Drink Bar** game & OBS stage (`720×1080`, 30 FPS Canvas + React overlay) paired with an **Admin Control Dashboard** and **Auto-Bot Simulator**. Viewers comment drink orders (`matcha`, `trà đào ít đá`, `1 cf`, etc.) and send TikTok gifts to upgrade drinks to VIP/Signature and trigger bartender TikTok dances with synchronized SFX/BGM/Google TTS.

---

## 1. Quick Start & Commands

From repo root (`d:\web-game1`):

```bash
# Client Stage (:8070) + Admin Dashboard (:8071)
pnpm dev:drink

# Full stack: Core Server (:4000) + Client (:8070) + Admin (:8071)
pnpm dev:drink:all

# Individual apps
pnpm dev:drink:client   # http://localhost:8070 (OBS Stage)
pnpm dev:drink:admin    # http://localhost:8071 (Admin Panel)
pnpm dev:server         # http://localhost:4000 (TikTok Live Connector & Socket.IO)

# Build both apps
pnpm build:drink
```

### Stage URL Presets (`:8070`)
- `http://localhost:8070` — Standalone OBS Browser Source / Live Stage.
- `http://localhost:8070?mirror=1` — Embedded Admin Live Preview iframe (skips auto-BGM and relays blocked audio/TTS to parent Admin window).
- `http://localhost:8070?demoScene=idle|orders|pouring|dance|handoff` — Instant visual scene presets.
- `http://localhost:8070?captureDrink=<recipeId>` — Renders transparent `240×280` finished cup thumbnail for asset capture.

---

## 2. Tech Stack & Architecture

- **Frontend (`client` & `admin`)**: React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Zustand 5 (`client`), Lucide React, Socket.IO Client 4.8.
- **Stage Rendering (`client`)**: HTML5 2D Canvas (`720×1080`, `TARGET_FPS = 30`, `DPR = 1`, `MAX_PARTICLES = 60`) + React HUD overlays (`ScaledStage`).
- **Backend (`server/`)**: Optional for local Auto-Bot / Custom Chat simulation; **required** for real TikTok LIVE (`/api/tiktok/*`, `tiktok:status`, `live:event`, `game:chat`, `game:gift`, `game:like`, `game:join`) and cross-process Socket.IO relay (`drinkbar:sync`, `drinkbar:state` in `server/src/socket/registerAdminHandlers.ts`).

### 4-Channel Cross-Window Sync (`coreReceiver.ts` ↔ `adminBridge.ts`)
1. **`window.postMessage`**: Admin (`:8071`) ↔ Mirror Preview iframe (`:8070?mirror=1`), also used for `RELAY_SFX` and `RELAY_TTS` when iframe AudioContext lacks user-gesture unlock.
2. **`BroadcastChannel`** (`DRINK_BAR_LIVE_SYNC_V1`): Same-origin sync between `:8070` tabs.
3. **Local Vite HTTP/SSE Hub** (`shared/viteTtsPlugin.ts`): `/api/drinkbar-sync/events` (SSE) & `/api/drinkbar-sync/emit` (POST) hosted by Vite dev server on `:8070`, proxied by `:8071`. Keeps standalone `:8070` / OBS synced even when Admin Preview is hidden.
4. **Socket.IO** (`server:4000`): Relays `drinkbar:sync`, `drinkbar:state`, and TikTok live events (`live:event`, `game:*`).

### Audio & TTS Pipeline
- **Web Audio + BGM (`shared/soundEngine.ts`)**: Procedural cafe/barista SFX (`SfxKind`), 3 Noel-themed synthesized dance tracks (`heart_sway` / `groove_wave` / `party_hype`), and MP3 BGM playlist (`/audio/cafe-bgm.mp3`, `noel-2..4.mp3`) with automatic TTS & Mic ducking.
- **Priority TTS (`client/src/services/ttsEngine.ts` + `shared/ttsPlayer.ts`)**:
  - Priority queue: `1: donate` > `2: ready` > `3: start_brew` > `4: order/switch` > `5: idle`.
  - Bursts are coalesced (`MAX_COALESCED_DONOR_NAMES = 3`, `MAX_COALESCED_ORDER_ENTRIES = 3`).
  - Uses Google Translate TTS via `/api/tts` (`shared/viteTtsPlugin.ts` in Vite dev or `server/src/routes/ttsProxyRoute.ts`) with Web Speech API fallback.
  - Donate speech triggers/synchronizes bartender `TIKTOK_DANCE` via `activatePendingDance` (with `TTS_WATCHDOG_MS + 1500` safety fallback).

---

## 3. Directory & File Map

| Layer | File | Responsibility | Size |
|---|---|---|---|
| **Shared** | `shared/types.ts` | All domain types (`RecipeId`, `DrinkOrder`, `DrinkBarLiveState`, `DrinkBarSyncMessage`) | ~330L |
| | `shared/config.ts` | Ports (`8070`/`8071`/`4000`), `STAGE_METRICS`, `DRINK_BAR_PALETTE`, `GAMEPLAY_LIMITS`, `AUTOBOT_PACE_PRESETS` | ~252L |
| | `shared/recipes.ts` | 8 recipes, keyword parser (`parseDrinkChat`), multi-drink & sugar/ice parsing, 5-stage brew steps | ~968L |
| | `shared/toppings.ts` | 6 toppings (black / white / golden pearls, pudding jelly, coffee jelly, flan), chat keywords, secret combos, gift topping packs | ~330L |
| | `shared/inventory.ts` | `250ml`/cup deduction, auto-restock (`45s`), gift resupply (`+500ml`), sold-out safeguard | ~211L |
| | `shared/queue.ts` | Pure state transitions (`applyChatToState`, `applyGiftToState`, `advanceDrinkBarTick`, spam/quota rules) | ~1372L |
| | `shared/i18n.ts` | Bilingual `VI`/`EN` UI strings + TTS template formatters | ~1105L |
| | `shared/soundEngine.ts` | Web Audio SFX synthesizer, Noel dance synth, BGM player, ducking | ~1679L |
| | `shared/ttsPlayer.ts` | `/api/tts` client cache + Web Speech API fallback | ~419L |
| | `shared/viteTtsPlugin.ts` | Vite dev middleware for `/api/tts`, `/audio/*.mp3`, `/api/drinkbar-sync/*` | ~258L |
| | `shared/DrinkProductThumb.tsx` | Shared recipe PNG/thumb renderer (reads `/drinks/*.png` in admin) | ~232L |
| | `shared/backgroundTicker.ts` | Blob Web Worker interval so timers don't throttle in background tabs | ~51L |
| **Client** | `client/src/App.tsx` | Stage entry, URL presets (`mirror`, `demoScene`, `captureDrink`), audio unlock pill | ~170L |
| | `client/src/store/drinkBarStore.ts` | Zustand store, guest lane reconciliation, departing guest anims, snapshot sync | ~897L |
| | `client/src/services/coreReceiver.ts` | 4-transport sync receiver, Socket.IO normalization, like batching, snapshot publisher | ~595L |
| | `client/src/services/ttsEngine.ts` | Priority TTS scheduler, coalescing, idle prompts, iframe relay | ~753L |
| | `client/src/services/audioManager.ts` | Wraps `sharedSoundEngine` + relays SFX from mirror iframe to Admin | ~82L |
| | `client/src/engine/drinkBarLoop.ts` | 30 FPS canvas loop, barista walk interpolation, SFX/particle triggers, idle sleep state | ~773L |
| | `client/src/engine/drawBarScene.ts` | Cafe wall, menu shelf, espresso/shaker/urn machines, counter, Maneki-neko | ~1942L |
| | `client/src/engine/drawBartender.ts` | Chibi bartender rig, idle/doze, 5-stage brew animations, 3 TikTok dance styles | ~4610L |
| | `client/src/engine/drawDrinkCup.ts` | Dynamic layered drink cup, ice/boba/cream/fruit/lid/straw/VIP glow rendering | ~1304L |
| | `client/src/engine/brewEffects.ts` | Progress math for liquid fill, lid/straw/substep windows | ~1241L |
| | `client/src/engine/particlePool.ts` | Fixed-capacity particle pool (sparkles, steam, hearts, stars) | ~561L |
| | `client/src/components/*` | `ScaledStage`, `TopHeaderAndShelf`, `LeftGiftAndQueuePanel`, `LeftCtaGuidePanel`, `WaitingGuestsStrip` (~1270L), `SafeZoneGuide` | — |
| **Admin** | `admin/src/App.tsx` | Layout combining `AutoBotBarPanel`, `LiveControlsPanel`, `LivePreviewPanel` | ~289L |
| | `admin/src/services/adminBridge.ts` | Emits actions/events, handles `RELAY_SFX`/`RELAY_TTS`, TikTok REST calls, simulation helpers | ~651L |
| | `admin/src/services/autoBotBar.ts` | Pace-driven (`SLOW`/`NORMAL`/`FAST`) bot generator | ~88L |
| | `admin/src/components/*` | `AutoBotBarPanel` (~367L), `LiveControlsPanel` (~571L), `TikTokConnectCard` (~397L), `LivePreviewPanel` (~134L) | — |

---

## 4. Core Gameplay Rules (`shared/config.ts` & `shared/queue.ts`)

- **Menu (8 recipes)**: `matcha`, `thai_tea` (Trà Sữa), `peach_tea` (Trà Đào), `lime_tea` (Trà Chanh), `coffee_milk` (Cà Phê), `cacao`, `berry_soda` (Soda), `blue_citrus` (Nước Cam).
- **Brewing**: Default `18s` (`10s–30s`), `2.2s` showcase handoff, single primary barista station (`activeDrink`).
- **Chat Ordering**: Up to `3` cups per comment (`MAX_CUPS_PER_COMMENT`), supports sugar (`LESS`/`NORMAL`/`SWEET`) & ice (`NONE`/`LESS`/`NORMAL`/`EXTRA`), flavor switching while waiting in queue, and per-user quota (`maxOrdersPerUser`, relaxes to 10 when no other viewers are queued).
- **VIP & Gifts**: `SMALL` (1–4 coins), `MEDIUM` (5–9 coins), `LARGE` (10+ coins). Upgrades donor's existing queued/active drinks (never creates phantom orders), adds toppings, resupplies lowest stock `+500ml`, and pauses brewing to dance (`3.8s` / `4.8s` / `6.2s`, max burst `7.5s`).
- **Queue & Floor**: `MAX_QUEUE_TOTAL = 80`, `MAX_GUEST_SLOTS = 24` standing chibi customers (6 front order zone + 18 outer crowd).

---

## 5. Known Gaps & Upgrade Roadmap

### P0 — Production Reliability & Bug Fixes
1. **Production/OBS Sync & Snapshot State (`shared/viteTtsPlugin.ts`, `server/`)**:
   - `drinkBarGoogleTtsPlugin` only registers `configureServer` (dev only), not `configurePreviewServer`, and `server/` has no `/api/drinkbar-sync/*` fallback nor snapshot caching for late-joining OBS sources in `registerAdminHandlers.ts`.
   - Fix: Implement snapshot caching in `server/` Socket.IO handler + optional HTTP/SSE sync routes, and support `configurePreviewServer` for local preview testing.
2. **TTS Proxy Cache Key Bug (`server/src/routes/ttsProxyRoute.ts:102`)**:
   - Line 102 writes `audioCache.set(text, audio)` instead of `audioCache.set(cacheKey, audio)` (`${tl}:${text}`), causing cache misses on every Google TTS fallback lookup.
3. **State & Preferences Persistence (`client/src/store/drinkBarStore.ts`, `admin/src/App.tsx`)**:
   - Refreshing `:8070` wipes `todayDoneCount`, queues, and inventory; `ADMIN_PREFS` storage key in `shared/config.ts` is unused; `admin/src/App.tsx` overwrites client settings with `DEFAULT_DRINK_BAR_CONFIG` on mount.
   - Fix: Persist config + session stats (`todayDoneCount`, `inventory`, optional queue) in `localStorage` or `server/data/drink_bar_state.json`.
4. **Viewport Scaling (`client/src/components/ScaledStage.tsx`)**:
   - Uses asymmetric `scale(sx, sy)` which stretches the 720×1080 canvas on non-9:16 viewports; switch to uniform `Math.min(sx, sy)` centered with letterbox background.

### P1 — Gameplay Depth & Viewer Engagement
5. **Re-enable / Re-design Like Mechanics (`shared/queue.ts`, `shared/config.ts`)**:
   - `applyLikesToState` currently does nothing (`likeChance: 0` in AutoBot). Add a **Like Fever / Happy Hour Meter** (e.g., every 100 likes triggers 15s Speed Boost `1.5x` or Golden Cup bonus) instead of silent no-op.
6. **Leaderboards, Combos & Stream Milestones**:
   - Track session Top Customers (cups ordered), Top VIP Donors (coins), Best-Selling Drink stats, and Stream Goal milestones (e.g., `50 / 100` cups → Special Party Dance + confetti).
7. **Unlock Co-Barista / Dual Station Mode (`secondaryDrink`, `activeSlots`)**:
   - `DrinkBarLiveState` already carries `activeSlots: [ActiveDrink | null, ActiveDrink | null]` and `secondaryDrink`. Either activate NV2 Co-Barista during rush hours (`queue >= 6`) or clean up unused dual-slot boilerplate.
8. **Safe Zone Collision Fix (`WaitingGuestsStrip.tsx:1230`)**:
   - Overflow avatars render at `top-[984px]`, overlapping TikTok LIVE's bottom chat overlay (`y >= 960`). Move overflow summary badge above `y = 955`.

### P2 — Code Quality & Maintainability
9. **Modularize Monolithic Files**:
   - Split `drawBartender.ts` (4,610 lines) into `rig.ts`, `idleSleep.ts`, `brewActions.ts`, `danceChoreography.ts`.
   - Split `drawBarScene.ts` (1,942 lines), `shared/soundEngine.ts` (1,679 lines), `shared/queue.ts` (1,372 lines), `WaitingGuestsStrip.tsx` (1,270 lines).
10. **Clean Dead Code & Add Tests**:
    - Remove unused `client/src/components/MiniDrinkSvg.tsx` (133 lines) and unused `ADMIN_PREFS` / stale `giftRowLikeDesc` strings.
    - Add Vitest unit tests for pure domain modules (`shared/recipes.ts`, `shared/queue.ts`, `shared/inventory.ts`).
