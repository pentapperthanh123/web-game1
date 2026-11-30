---
title: Drink Bar — Topping Mix & Follow/Share Unlock System
date: 2026-11-30
status: planned
app: apps/drink-bar
---

# Plan: Hệ thống Add Topping, Mix Vị & Mở khóa qua Follow/Share

## 1. Mục tiêu & Phạm vi
Nâng cấp hệ thống topping cho **Bắp Daily (`apps/drink-bar`)** theo mô hình **Smart Pairing + Secret Combo**, kết hợp điều kiện mở khóa qua **Follow / Share** trên TikTok LIVE:
- **8 loại Topping** chia 3 tầng vẽ trên ly (Đáy – Thân/Thành – Nóc/Viền), tối đa **2 topping chat/ly** (+ `sparkle_aura` từ Gift/VIP).
- **Follow / Share Gate**: Chỉ user đã `FOLLOW` hoặc `SHARE` (hoặc tặng Gift) mới được áp dụng topping từ chat; user chưa Follow/Share vẫn được nhận ly nước gốc kèm nhắc khéo qua bóng thoại & TTS.
- **Secret Combos**: Tự động nhận diện các cặp mix đặc sản (ví dụ: *Cà Phê Kem Muối*, *Matcha Macchiato*, *Trà Sữa Full Topping*, *Trà Đào Thạch Giòn*, *Cacao Kem Socola*) để hiển thị badge & đọc tên đặc biệt qua TTS.
- **UI & Test**: Thêm bảng **+ TOPPING (Follow / Share)** ngay dưới bảng `CÁCH ORDER` góc trái Stage (`LeftCtaGuidePanel.tsx`) và nút test **Follow / Share** trên Admin (`AutoBotBarPanel.tsx`).

---

## 2. Thiết kế Dữ liệu & Luật Cốt lõi

### 2.1. Danh sách 8 Topping (`shared/toppings.ts`)
| ID | Tên (VI / EN) | Tầng vẽ | Cách mở khóa |
|---|---|---|---|
| `boba_pearls` | Trân Châu Đen / Boba Pearls | Đáy ly (trái/dưới) | Follow / Share hoặc Gift |
| `jelly_cubes` | Thạch Trái Cây / Fruit Jelly | Đáy ly (phải) | Follow / Share hoặc Gift |
| `egg_pudding` | Pudding Trứng / Egg Pudding | Đáy ly (nghiêng phải) | Follow / Share hoặc Gift |
| `aloe_chia` | Nha Đam & Hạt Chia / Aloe & Chia | Thân ly (lơ lửng) | Follow / Share hoặc Gift |
| `choco_drizzle` | Sốt Socola / Syrup Drizzle | Thành ly trên | Follow / Share hoặc Gift |
| `cream_swirl` | Kem Cheese / Cream Foam | Nóc ly (`>= 78%`) | Follow / Share hoặc Gift |
| `fruit_slice` | Lát Trái Cây / Fresh Fruit | Vành miệng ly (`>= 78%`) | Follow / Share hoặc Gift |
| `sparkle_aura` | Ánh Kim Tuyến / Sparkle Aura | Bao quanh ly (`>= 92%`) | Chỉ Gift / VIP |

### 2.2. Secret Combos
| Món gốc | Topping bắt buộc | Tên hiển thị & TTS |
|---|---|---|
| `coffee_milk` | `cream_swirl` | Cà Phê Kem Muối / Salted Cream Coffee |
| `matcha` | `cream_swirl` | Matcha Macchiato |
| `thai_tea` | `boba_pearls` + `egg_pudding` | Trà Sữa Full Topping / Deluxe Milk Tea |
| `peach_tea` | `jelly_cubes` + `fruit_slice` | Trà Đào Thạch Giòn / Crispy Jelly Peach Tea |
| `cacao` | `choco_drizzle` + `cream_swirl` | Cacao Kem Socola / Choco Cream Cacao |

---

## 3. Phân rã Công việc (Task Breakdown)

### Phase 1 — Shared Types, Config & Topping Registry
- **Agent**: `backend-specialist` / `frontend-specialist`
- **Files**:
  - `apps/drink-bar/shared/types.ts`:
    - Mở rộng `ToppingId` thêm `'jelly_cubes' | 'egg_pudding' | 'aloe_chia' | 'choco_drizzle'`.
    - Thêm `unlockedToppingUserIds: string[]` vào `DrinkBarLiveState`.
    - Thêm `secretNameVi?: string; secretNameEn?: string;` hoặc helper resolver cho `DrinkOrder`.
  - `apps/drink-bar/shared/config.ts`:
    - Thêm `MAX_CHAT_TOPPINGS_PER_CUP = 2`, `TTS_FOLLOW_HINT_COOLDOWN_MS = 15000`, `UNLOCKED_USERS_MAX_TRACKED = 500`.
  - `apps/drink-bar/shared/toppings.ts`:
    - Định nghĩa metadata, từ khóa chat, tầng vẽ (`bottom | mid | top | aura`), `resolveSecretComboName(recipeId, toppings, language)`, `parseToppingsFromSegment(normalizedText)` (trả về `{ toppings, strippedText }` để tránh đụng từ khóa món chính).

### Phase 2 — Chat Parser & Queue Gate (Follow / Share)
- **Agent**: `frontend-specialist`
- **Dependencies**: Phase 1
- **Files**:
  - `apps/drink-bar/shared/recipes.ts`:
    - Cập nhật `parseDrinkChat`: gọi `parseToppingsFromSegment` **trước** khi chạy `DRINK_SCAN_REGEX` để tách các cụm như `sốt socola`, `đào miếng`, `lát cam`, `trân châu` — tránh nhận nhầm `socola` thành ly `cacao` thứ 2.
    - Trả về `toppings: ToppingId[]` trong `ParsedDrinkOrderItem` và `ParsedDrinkChat`.
  - `apps/drink-bar/shared/queue.ts`:
    - Thêm `unlockUserToppingsInState(state, userId, now)` khi nhận `FOLLOW` / `SHARE`.
    - Trong `applyChatToState`:
      - Nếu user đã unlock (`unlockedToppingUserIds.includes(userId)`): gắn tối đa `MAX_CHAT_TOPPINGS_PER_CUP` topping vào đơn mới hoặc cập nhật topping khi đang chờ trong hàng.
      - Nếu user **chưa** unlock mà có gõ topping: vẫn tạo đơn món gốc (0 topping), đặt `bartenderSpeech` nhắc mở khóa topping và phát `ttsHint` loại `'follow_hint'` (chặn cooldown 15s).
    - Trong `applyGiftToState`: tự động thêm `userId` vào `unlockedToppingUserIds` (đặc quyền VIP).

### Phase 3 — Canvas 2D Rendering (3 Tầng Không Đè Hình)
- **Agent**: `frontend-specialist`
- **Dependencies**: Phase 1
- **Files**:
  - `apps/drink-bar/client/src/engine/drawDrinkCup.ts`:
    - Sửa `hasBottomBoba` thành `drink.recipeId === 'thai_tea' || drink.toppings.includes('boba_pearls')` (hiện từ `43%+`).
    - Bổ sung hàm vẽ:
      - `drawJellyCubes(...)` (đáy phải, màu pastel trong suốt).
      - `drawEggPudding(...)` (đáy phải/nghiêng, màu vàng kem caramel).
      - `drawAloeChia(...)` (tầng giữa, hạt chia + khối nha đam).
      - `drawChocoDrizzle(...)` (vệt sốt socola lượn sóng bám thành ly trên từ `74%+`).
    - Điều chỉnh offset khi mix 2 topping tầng đáy (`boba_pearls` lệch trái, `egg_pudding`/`jelly_cubes` lệch phải) để hiển thị rõ cả hai.
    - Kiểm tra `drawFruitGarnish` không vẽ trùng 2 miếng trên các món vốn có sẵn trái cây.

### Phase 4 — TTS & i18n (An toàn giới hạn 180 ký tự)
- **Agent**: `frontend-specialist`
- **Dependencies**: Phase 1, Phase 2
- **Files**:
  - `apps/drink-bar/shared/i18n.ts`:
    - Thêm chuỗi UI cho bảng Topping góc trái (`ctaToppingTitle`, `ctaToppingUnlockHint`) và nút test Admin (`btnTestFollow`, `btnTestShare`).
    - Thêm formatter TTS: `formatDrinkWithToppingsLabel(recipeId, toppings, language)` (ưu tiên tên Secret Combo nếu khớp, không liệt kê lại topping), `formatTtsFollowHintMessage(nickname, language)`, `formatTtsFollowWelcomeMessage(nickname, language)`.
  - `apps/drink-bar/client/src/services/ttsEngine.ts` & `client/src/store/drinkBarStore.ts` & `client/src/services/coreReceiver.ts`:
    - Truyền `toppings` vào `QueueTtsHint` cho `order`, `start_brew`, `ready`, `switch`.
    - Đảm bảo câu gộp nhiều đơn (`formatTtsGroupedOrderMessage`) bỏ qua danh sách topping chi tiết (chỉ đọc tên món hoặc Secret Combo) để luôn `< 180` ký tự cho `/api/tts`.
    - Khi `coreReceiver` nhận `FOLLOW` / `SHARE`: gọi `store.unlockUserToppings(user)` (cập nhật state + hạt tim Maneki-neko + TTS chào nhẹ nếu quán rảnh).

### Phase 5 — UI Stage & Admin Test Controls
- **Agent**: `frontend-specialist`
- **Dependencies**: Phase 1, Phase 4
- **Files**:
  - `apps/drink-bar/client/src/components/LeftCtaGuidePanel.tsx`:
    - Thêm bảng **+ TOPPING** (kèm pill `Follow / Share`) nằm ngay dưới bảng `CÁCH ORDER` ở góc trái (`w-[176px]`, khoảng trống `y ≈ 372..585`).
  - `apps/drink-bar/admin/src/services/adminBridge.ts` & `admin/src/components/AutoBotBarPanel.tsx`:
    - Thêm `triggerFollowSimulation(nickname)` và `triggerShareSimulation(nickname)` + 2 nút `+ Follow` / `+ Share` cạnh ô nhập tên Viewer trong mục Test Chat để test nhanh luồng mở khóa.

---

## 4. Phase X — Verification Checklist (Chạy khi người dùng yêu cầu)
- [ ] **Parser**: Chat `"cà phê sốt socola"` chỉ ra 1 ly `coffee_milk` + `choco_drizzle` (không bị tách thành 2 ly với `cacao`).
- [ ] **Follow/Share Gate**:
  - Viewer chưa Follow gõ `"matcha trân châu kem cheese"` -> nhận ly `matcha` trơn + nhắc Follow/Share.
  - Bấm `+ Follow` hoặc `+ Share` -> gõ lại `"matcha trân châu kem cheese"` -> nhận ly `Matcha Macchiato` + `boba_pearls` + `cream_swirl`.
- [ ] **Canvas 2D**: Kiểm tra trực quan bằng Admin các cặp mix đáy ly (`trân châu + pudding`, `trân châu + thạch`) và tầng trên (`sốt socola + kem cheese`), đảm bảo không đè hình và không che nắp dome.
- [ ] **TTS**: Kiểm tra Google TTS đọc đúng tên Secret Combo và câu gộp 3 đơn không vượt 180 ký tự.
- [ ] **Typecheck & Build**: Chạy `pnpm build:drink` khi được người dùng yêu cầu.
