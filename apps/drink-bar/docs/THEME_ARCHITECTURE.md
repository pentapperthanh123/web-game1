# Drink Bar — Slot-Based Dynamic Theme Architecture

Hệ thống theme của `apps/drink-bar` tách hoàn toàn phần **Cấu hình Dữ liệu (`shared/themes.ts`)** khỏi phần **Dựng hình & Hiệu ứng (`client/src/engine/themeDecorRegistry.ts`)**, **UI (`LeftCtaGuidePanel.tsx`)** và **Âm thanh (`shared/soundEngine.ts`)**.

## 1. Kiến trúc 3 tầng

```
shared/themes.ts                 (Bảng màu `palette` + 14 `slots` + `bgmProfile`)
   ├── shared/soundEngine.ts     (Map `bgmProfile` -> playlist & ShuffleBag riêng)
   ├── engine/themeDecorRegistry.ts
   │     ├── Slot Maps           (windowScene, wallTop, wallRight, cornerProp, plaqueFrame, shelfAccent, counterFront, surfaceCap, foregroundLights)
   │     ├── Accessory Offsets   (characterHat, characterNeck — mỗi variant có offset riêng từng nhân vật)
   │     └── Particle Registry   (stepThemeAmbientParticles — tự reset pool cũ khi đổi theme)
   └── client/components/LeftCtaGuidePanel.tsx  (`BOARD_CAP_COMPONENTS[slots.boardCap]`)
```

Các file render chính (`drawBarScene.ts`, `drawBartender.ts`, `drawFrogMascot.ts`) chỉ gọi qua registry bằng variant name trong `theme.slots`, hoàn toàn không chứa `if/else` hay hàm vẽ riêng cho từng mùa.

---

## 2. Danh sách Slot chuẩn (`DrinkBarThemeSlots`)

| Slot | Vị trí hiển thị | Nơi tiêu thụ |
|---|---|---|
| `windowScene` | Cửa sổ nền phía sau quầy | `drawBarScene.ts` (`drawThemeWindowScene`) |
| `wallTop` | Dây trang trí trên kệ tường trên | `drawBarScene.ts` (`drawThemeWallTop`) |
| `plaqueFrame` | Viền bảng tên quán ở kệ trên | `drawBarScene.ts` (`drawThemePlaqueFrame`) |
| `wallRight` | Vòng treo tường bên phải | `drawBarScene.ts` (`drawThemeWallRight`) |
| `cornerProp` | Đạo cụ góc trái phía sau quầy | `drawBarScene.ts` (`drawThemeCornerProp`) |
| `shelfAccent` | Chậu cây / phụ kiện góc trái kệ trên | `drawBarScene.ts` (`drawThemeShelfAccent`) |
| `counterFront` | Trang trí mặt trước quầy pha chế | `drawBarScene.ts` (`drawThemeCounterFront`) |
| `surfaceCap` | Lớp phủ trên tủ lạnh & máy pha cà phê | `drawBarScene.ts` (`drawThemeSurfaceCap`) |
| `foregroundLights` | Đèn tiền cảnh treo viền trên | `drawBarScene.ts` (`drawThemeForegroundLights`) |
| `characterHat` | Mũ đội cho Bartender, Maneki-Neko, Chú Ếch | `drawBartender.ts`, `drawBarScene.ts`, `drawFrogMascot.ts` |
| `characterNeck` | Phụ kiện cổ cho Maneki-Neko & Chú Ếch | `drawBarScene.ts`, `drawFrogMascot.ts` |
| `boardCap` | Lớp phủ mép trên bảng Menu/CTA bên trái | `LeftCtaGuidePanel.tsx` (`BOARD_CAP_COMPONENTS`) |
| `ambientParticle` | Hiệu ứng hạt nền (tuyết, hoa đào, lá thu...) | `drawBarScene.ts` (`stepThemeAmbientParticles`) |
| `bgmProfile` | Nhóm playlist BGM nền cho quán | `shared/soundEngine.ts` (`bgmProfiles`) |

---

## 3. Quy trình 3 bước thêm một Theme mới (VD: `tet`, `summer`, `halloween`)

1. **Bước 1 — Khai báo ID, Palette & Slots (`apps/drink-bar/shared/themes.ts`):**
   - Thêm ID vào `DrinkBarThemeId` (VD: `'tet'`).
   - Thêm variant mới vào các union `Theme*Variant` tương ứng với đồ trang trí bạn muốn vẽ (các slot không dùng để `'none'`).
   - Thêm entry mới vào `DRINK_BAR_THEMES` và `DRINK_BAR_THEME_LIST` (nút chọn trong `ThemeSwitcherCard.tsx` ở Admin tự động hiển thị theo list này).

2. **Bước 2 — Vẽ đồ trang trí & Đăng ký vào Registry:**
   - Viết hàm vẽ Canvas 2D mới trong `drawThemeDecor.ts` (hoặc file riêng) và đăng ký vào `themeDecorRegistry.ts`.
   - Đối với mũ (`CHARACTER_HAT_REGISTRY`) và phụ kiện cổ (`CHARACTER_NECK_REGISTRY`), khai báo bộ `offsets` riêng cho 5 điểm neo (`barista_dance`, `barista_pose`, `maneki`, `frog_standing`, `frog_swoon`) để vừa khít từng nhân vật.
   - Nếu có hạt rơi nền mới, implement `AmbientParticleEffect` (`stepAndDraw`, `reset`) và đăng ký vào `AMBIENT_PARTICLE_HANDLERS`.
   - Nếu có cap SVG cho bảng UI, thêm component vào `BOARD_CAP_COMPONENTS` trong `LeftCtaGuidePanel.tsx`.

3. **Bước 3 — Đăng ký nhạc nền (`apps/drink-bar/shared/soundEngine.ts`):**
   - Nếu theme dùng playlist riêng, thêm `ThemeBgmProfile` mới vào `shared/themes.ts` và thêm entry `{ playlist, shuffle: new BgmShuffleBag() }` vào `this.bgmProfiles` trong `soundEngine.ts`.
