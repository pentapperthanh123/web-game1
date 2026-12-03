---
title: Drink Bar — Kiến trúc Theme Dynamic (Option A: Slot-Based Decor & Audio Registry)
date: 2026-12-03
status: done
app: apps/drink-bar
project_type: WEB (Canvas 2D + React + Vite)
---

# Plan: Chuyển hệ thống Theme sang kiến trúc Slot-Based Registry (Option A)

## 1. Tổng quan & Hiện trạng đã khảo sát

Hiện tại hệ thống theme của `apps/drink-bar` (đã có `default` và `noel`) đã **dynamic ở tầng màu sắc và đồng bộ (~70%)**, nhưng còn **hardcode theo Noel ở tầng trang trí và âm thanh (~30%)**:

1. **Đã Data-Driven tốt:**
   - `DrinkBarThemePalette` trong `shared/themes.ts` (~55 token màu) phủ toàn bộ Canvas (`drawBarScene.ts`, `drawBartender.ts`) và React UI (`TopHeaderAndShelf.tsx`, `LeftCtaGuidePanel.tsx`, `LeftGiftAndQueuePanel.tsx`, `WaitingGuestsStrip.tsx`).
   - Đồng bộ real-time `themeId` qua `drinkBarStore.ts` ↔ `coreReceiver.ts` ↔ `adminBridge.ts` ↔ `ThemeSwitcherCard.tsx` đã hoàn chỉnh.
2. **Điểm nghẽn chưa Dynamic:**
   - `DrinkBarThemeDecorations` trong `shared/themes.ts` đang dùng các cờ boolean đặc thù cho Noel (`wallGarland`, `plaqueWreath`, `counterFrontDecor`, `snowCaps`, `winterWindow`, `christmasTree`, `fairyLights`, `scarves`, `poinsettiaPlant`, `preferNoelBgm`, `hatType: 'none' | 'santa'`, `ambientParticles: 'none' | 'snow'`).
   - `drawBarScene.ts`, `drawBartender.ts`, `drawFrogMascot.ts` đang import và gọi trực tiếp từng hàm `drawNoel*`, `drawSantaHat`, `ambientSnowPool` kèm nhiều khối `if (theme.decorations.xxx)`.
   - `LeftCtaGuidePanel.tsx` đang kiểm tra trực tiếp `theme.decorations.snowCaps`.
   - `soundEngine.ts` dùng `preferNoelBgm: boolean` để rẽ nhánh giữa `CAFE_BGM_PLAYLIST` và `NOEL_BGM_PLAYLIST`, không mở rộng được cho playlist của Tết, Halloween, Trung Thu, hay Mùa Hè.

**Mục tiêu kiến trúc Option A:**
Biến sân khấu và nhân vật thành các **Slot trang trí chuẩn** (`DecorSlot`) + **Audio Profile** (`bgmProfile`). Các file engine (`drawBarScene.ts`, `drawBartender.ts`, `drawFrogMascot.ts`) chỉ gọi một đầu mối registry duy nhất theo slot, hoàn toàn không biết theme đang bật là Noel, Tết hay Halloween.

---

## 2. Quyết định đã chốt

| # | Câu hỏi | Quyết định | Ghi chú |
|---|---|---|---|
| **Q1** | Phạm vi tái cấu trúc | **Chỉ refactor khung Slot-Based Registry** (giữ nguyên `default` & `noel`) | Giữ diff gọn, bảo toàn 100% pixel hiện tại |
| **Q2** | Cách xử lý mũ/phụ kiện nhân vật | **Mỗi loại mũ/phụ kiện giữ offset riêng** theo từng nhân vật (Bartender / Khách / Ếch) | Đảm bảo độ khít tuyệt đối cho từng dáng mũ/khăn khác nhau |
| **Q3** | Cấu trúc `ambientParticles` | **Dynamic qua `AmbientParticleEffect` Registry** (`stepAndDraw`, `reset`) | Không cấp phát mỗi frame, tự reset pool khi đổi theme |
| **Q4** | Bảng UI board cap (`LeftCtaGuidePanel.tsx`) | **Dynamic qua slot `boardCap`** (`BoardCapVariant` + SVG map) | Không phụ thuộc tên Noel trong React UI |

---

## 3. Kiến trúc Slot-Based Registry (Target Architecture)

```mermaid
flowchart TD
    T["shared/themes.ts<br/>DrinkBarThemeConfig (palette + slots + bgmProfile)"]
    SE["shared/soundEngine.ts<br/>BGM_PLAYLIST_REGISTRY[bgmProfile]"]
    REG["engine/themeDecorRegistry.ts<br/>Slot Handlers + Particle Registry"]
    SCENE["drawBarScene.ts<br/>drawSceneDecorSlot(slot, theme, ...)"]
    BART["drawBartender.ts<br/>drawCharacterHat(theme, ctx, ...)"]
    FROG["drawFrogMascot.ts<br/>drawCharacterHat + drawCharacterNeck"]
    UI["LeftCtaGuidePanel.tsx<br/>ThemeBoardCap(slots.boardCap)"]

    T --> SE
    T --> REG
    T --> UI
    REG --> SCENE
    REG --> BART
    REG --> FROG
```

### Danh sách Slot chuẩn dự kiến trong `DrinkBarThemeSlots` (`shared/themes.ts`)

| Slot | Kiểu giá trị khởi đầu | Vị trí hiển thị |
|---|---|---|
| `windowScene` | `'none' \| 'winter_snow'` | Khung cửa sổ nền tường |
| `wallTop` | `'none' \| 'pine_garland'` | Dây trang trí vòm tường trên |
| `plaqueFrame` | `'none' \| 'holly_wreath'` | Viền quanh biển tên quán |
| `wallRight` | `'none' \| 'pine_wreath'` | Vòng treo tường bên phải |
| `cornerProp` | `'none' \| 'mini_tree'` | Đạo cụ góc trái phía sau quầy |
| `shelfAccent` | `'none' \| 'poinsettia'` | Chậu cây/phụ kiện trên kệ tường |
| `counterFront` | `'none' \| 'noel_swag'` | Dây ruy-băng/trang trí mặt trước quầy |
| `surfaceCap` | `'none' \| 'snow_cap'` | Lớp phủ mép trên tủ lạnh & máy pha |
| `foregroundLights` | `'none' \| 'fairy_lights'` | Đèn nháy tiền cảnh trên khung |
| `characterHat` | `'none' \| 'santa'` | Mũ cho Bartender, Khách chờ & Chú Ếch |
| `characterNeck` | `'none' \| 'noel_scarf'` | Khăn/phụ kiện cổ cho Khách & Chú Ếch |
| `boardCap` | `'none' \| 'snow'` | Phủ nóc bảng Menu / Topping bên trái |
| `ambientParticle` | `'none' \| 'snow'` | Hiệu ứng hạt nền toàn màn hình |
| `bgmProfile` | `'cafe' \| 'noel'` | Bộ playlist nhạc nền tương ứng |

---

## 4. Cấu trúc file & Phân công Agent

| File | Trạng thái | Thay đổi chính | Agent |
|---|---|---|---|
| `apps/drink-bar/shared/themes.ts` | Sửa | Thay `DrinkBarThemeDecorations` (cờ Noel) bằng `DrinkBarThemeSlots` + `bgmProfile`; chuẩn hóa type `ThemeBgmProfile`, giữ tương thích `DRINK_BAR_THEMES` | `backend-specialist` / shared |
| `apps/drink-bar/shared/soundEngine.ts` | Sửa | Thay `preferNoelBgm` bằng lookup `BGM_PROFILE_SPECS[bgmProfile]` (`playlist` + `shuffleBag` cache per profile) | `backend-specialist` / audio |
| `apps/drink-bar/client/src/engine/drawThemeDecor.ts` | Giữ/Mở rộng | Giữ toàn bộ hàm vẽ Noel chi tiết (đã tối ưu) làm các implementation nội bộ | `frontend-specialist` |
| `apps/drink-bar/client/src/engine/themeDecorRegistry.ts` | **Mới** | Registry map từng `DecorSlot -> Record<Variant, DrawFn>` và `AMBIENT_PARTICLES` (`stepAndDraw` / `resetOtherPools`) | `frontend-specialist` |
| `apps/drink-bar/client/src/engine/drawBarScene.ts` | Sửa | Bỏ import trực tiếp 12 hàm `drawNoel*`/`drawSantaHat`/`ambientSnowPool`; chuyển sang gọi `drawSceneSlot(...)`, `drawCharacterHat(...)`, `drawCharacterNeck(...)`, `stepAmbientParticles(...)` | `frontend-specialist` |
| `apps/drink-bar/client/src/engine/drawBartender.ts` | Sửa | Bỏ import `drawSantaHat`; gọi `drawCharacterHat(ctx, theme.slots.characterHat, ...)` | `frontend-specialist` |
| `apps/drink-bar/client/src/engine/drawFrogMascot.ts` | Sửa | Bỏ import `drawNoelScarf`, `drawSantaHat`; gọi `drawCharacterHat` & `drawCharacterNeck` qua registry | `frontend-specialist` |
| `apps/drink-bar/client/src/components/LeftCtaGuidePanel.tsx` | Sửa | Đọc `theme.slots.boardCap` thay `snowCaps`; tách `BoardCapOverlay` map theo `boardCap` | `frontend-specialist` |
| `apps/drink-bar/docs/THEME_ARCHITECTURE.md` | **Mới** | Tài liệu hướng dẫn quy trình 3 bước thêm theme mới (Palette + Slots + BGM) | `project-planner` |

> **Lưu ý hiệu năng & Clean Code:** Registry phải là `const` Object Map lookup trực tiếp (O(1)), tuyệt đối không tạo closure, object hay gradient mới trong mỗi khung hình 30 FPS; offscreen cache của counter trong `drawBarScene.ts` invalidation theo `theme.id` + `theme.slots.surfaceCap` giữ nguyên hiệu năng.

---

## 5. Task Breakdown (Theo Dependency Graph)

### Phase 1: Shared Theme Schema & BGM Profile Registry
- **Task 1.1 — Định nghĩa `DrinkBarThemeSlots` & `ThemeBgmProfile` trong `shared/themes.ts`**
  - *Input:* Interface `DrinkBarThemeDecorations` hiện tại trong `shared/themes.ts`.
  - *Output:* Định nghĩa các union variant + `DrinkBarThemeSlots`; cập nhật `DRINK_BAR_THEMES.default` và `DRINK_BAR_THEMES.noel` dùng `slots` thay vì các cờ boolean Noel.
  - *Verify:* Không còn từ khóa `noel` hay `christmas` trong tên field của interface `DrinkBarThemeConfig` (chỉ nằm trong literal value của theme `'noel'`).
- **Task 1.2 — Chuyển `soundEngine.ts` sang `BGM_PROFILE_REGISTRY`**
  - *Input:* `preferNoelBgm` trong `shared/soundEngine.ts` (`setTheme`, `resolveActiveBgmPlaylist`, `resolveActiveBgmShuffle`).
  - *Output:* Map `ThemeBgmProfile -> { playlist, shuffleBag }` không rẽ nhánh `if (preferNoelBgm)`.
  - *Verify:* Đổi qua lại giữa `default` (`'cafe'`) và `noel` (`'noel'`) chuyển playlist mượt và không crash khi profile giữ nguyên.

### Phase 2: Canvas Decor & Particle Registry
- **Task 2.1 — Tạo `client/src/engine/themeDecorRegistry.ts`**
  - *Input:* Các hàm vẽ trong `drawThemeDecor.ts` và `ambientSnowPool`.
  - *Output:*
    - `drawWallDecor(ctx, theme, wallBounds, elapsedSec)` (xử lý `windowScene`, `wallTop`, `wallRight`)
    - `drawCounterDecor(ctx, theme, slot, params)` (`cornerProp`, `plaqueFrame`, `shelfAccent`, `counterFront`, `surfaceCap`, `foregroundLights`)
    - `drawCharacterHat(ctx, hatKind, anchor)` & `drawCharacterNeck(ctx, neckKind, anchor)`
    - `stepThemeAmbientParticles(ctx, particleKind, dtSec, elapsedSec)` (tự `reset()` các pool không còn active khi đổi theme).
  - *Verify:* Không có chuỗi `if/else` theo `theme.id`, toàn bộ lookup qua `Record<Key, Handler>`.

### Phase 3: Ngắt Coupling ở Engine & React UI
- **Task 3.1 — Refactor `drawBarScene.ts`**
  - *Input:* 14 chỗ gọi trực tiếp `drawNoel*`, `drawSantaHat`, `drawSnowCap`, `ambientSnowPool` và `hasSnowCaps` flag trong `renderRestingCounterProps`.
  - *Output:* Gọi thông qua `themeDecorRegistry.ts`; `hasBaristaHeadAccessory` (hoặc tương đương) đọc `theme.slots.characterHat !== 'none'`.
  - *Verify:* `rg "drawNoel|drawSantaHat|ambientSnowPool" apps/drink-bar/client/src/engine/drawBarScene.ts` trả về 0 kết quả.
- **Task 3.2 — Refactor `drawBartender.ts` & `drawFrogMascot.ts`**
  - *Input:* Import `drawSantaHat` trong `drawBartender.ts`, import `drawNoelScarf` & `drawSantaHat` trong `drawFrogMascot.ts`.
  - *Output:* Cả 2 file chỉ gọi `drawCharacterHat` và `drawCharacterNeck` từ `themeDecorRegistry.ts`.
  - *Verify:* `rg "drawNoel|drawSantaHat" apps/drink-bar/client/src/engine/drawBartender.ts apps/drink-bar/client/src/engine/drawFrogMascot.ts` trả về 0 kết quả.
- **Task 3.3 — Refactor `LeftCtaGuidePanel.tsx`**
  - *Input:* `hasSnowCaps = theme.decorations.snowCaps` trong `LeftCtaGuidePanel.tsx`.
  - *Output:* Dùng `theme.slots.boardCap` và map render `BoardCapOverlay`.
  - *Verify:* `LeftCtaGuidePanel.tsx` không tham chiếu field đặc thù Noel.

### Phase 4: Tài liệu mở rộng Theme mới
- **Task 4.1 — Viết `apps/drink-bar/docs/THEME_ARCHITECTURE.md`**
  - *Input:* Cấu trúc `DrinkBarThemeConfig`, `themeDecorRegistry.ts`, `BGM_PROFILE_REGISTRY`.
  - *Output:* Checklist ngắn gọn giúp thêm theme mới (Tết, Halloween, Trung Thu, Summer) trong 3 bước mà không cần sửa engine render chính.
  - *Verify:* Khớp 100% với tên symbol và đường dẫn thực tế sau Phase 3.

---

## 6. Dependency Graph

```plaintext
Phase 1 (Task 1.1: themes.ts -> Task 1.2: soundEngine.ts)
   └──► Phase 2 (Task 2.1: themeDecorRegistry.ts)
           └──► Phase 3 (Task 3.1 drawBarScene || Task 3.2 Bartender+Frog || Task 3.3 LeftCtaGuidePanel)
                   └──► Phase 4 (Task 4.1: THEME_ARCHITECTURE.md)
                           └──► Phase X: Verification
```

---

## Phase X: Verification Checklist (Chỉ chạy khi user yêu cầu verify/build)

- [ ] **Pixel Parity (`default` & `noel`):** Chụp ảnh sân khấu `?theme=default` và `?theme=noel` (cả idle & lúc nhảy/pha chế) trên trang thử cô lập so sánh trước/sau — hình ảnh, vị trí mũ/khăn trên Bartender, Chú Ếch, Khách chờ giống 100%.
- [ ] **Decoupling Audit:** `rg "drawNoel|drawSantaHat|ambientSnowPool|preferNoelBgm|snowCaps|christmasTree"` trong `drawBarScene.ts`, `drawBartender.ts`, `drawFrogMascot.ts`, `soundEngine.ts`, `LeftCtaGuidePanel.tsx` cho 0 match.
- [ ] **Zero Per-Frame Allocation:** Không phát sinh `createLinearGradient` / `createRadialGradient` hay object/array literal mới trong các hàm `themeDecorRegistry.ts`.
- [ ] **Clean Code Audit:** Không có nested ternaries, không magic strings, flat branching.
- [ ] **Typecheck & Build:** `npx tsc --noEmit` và `npx vite build` sạch ở `apps/drink-bar/client` và `apps/drink-bar/admin`.
