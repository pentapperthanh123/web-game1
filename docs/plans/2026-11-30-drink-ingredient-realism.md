---
title: Drink Bar — Nguyên liệu & thao tác pha chế giống thực tế
date: 2026-11-30
status: implemented
app: apps/drink-bar
project_type: WEB (canvas 2D game overlay, React + Vite)
---

# Plan: Nguyên liệu "có địa chỉ", múc kem từ tủ lạnh, kệ siro có nhãn

## 1. Tổng quan

Làm cho thao tác pha chế của barista giống quầy thật, gộp 3 hướng A, B, C từ buổi brainstorm. Hướng D (bong bóng gợi ý nguyên liệu) đã bị loại theo yêu cầu.

| Hướng | Nội dung | Phần trong plan |
|---|---|---|
| A. Nguyên liệu có địa chỉ | Mỗi nguyên liệu có chỗ cố định (tủ lạnh, kệ siro, kệ sốt); barista đi tới đúng chỗ và lấy đúng thứ | Phase 1, 3, 4 |
| B. Bước phủ kem | Mở tủ lạnh, lấy hộp kem đúng loại, múc/rót/bắt kem lên ly | Phase 3, 4, 5 |
| C. Kệ chai thật hơn | Chai siro khác dáng, có nhãn hình trái cây, sáng lên và nhấc lên khi dùng; thêm chai sốt socola | Phase 2 |

**Hiện trạng (đã khảo sát code):**
- Lớp kem trên ly chỉ là cờ `hasCreamCap`. Ca kem "hiện ra từ hư không" ở 75–78% rồi rót ở 78–84% (`drawSwapToCreamerAction`, `drawBaristaCreamerJugAction` trong `client/src/engine/drawBartender.ts`). Chỉ cà phê, cacao và trà sữa có thao tác; sinh tố có kem nhưng không có thao tác nào.
- Tủ lạnh (`drawBackCornerFridge`, x = 620) đã có trạng thái mở cửa `isOpeningFridge` và highlight trái cây, hộp nước cốt dừa. Nó chỉ được dùng cho nước ép, sinh tố, cà phê dừa, trà dâu và trà vải.
- Kệ siro có 5 chai giống hệt nhau, chỉ khác màu, chọn bằng `syrupSlot` 1–5 (dâu, đào, chanh, khoai môn, việt quất). Chai chỉ nhấp nhô bơm, tay barista không với tới chai.
- Mốc tiến độ pha nằm trong `client/src/engine/brewEffects.ts` (`CAFE_POUR_END_PROGRESS = 75`, `LID_PICKUP_END_PROGRESS = 90`, …). Thời gian pha mặc định là 18 giây, nên 1% tiến độ ≈ 0,18 giây.
- Nền tĩnh được cache khi kệ "đứng yên" (`isShelfAtRest` trong `drawBarBackdrop`). Mọi trạng thái động mới phải phá cờ này, nếu không sẽ không hiện.

## 2. Giả định (chưa được người dùng xác nhận)

Hai câu hỏi trong brainstorm chưa có câu trả lời. Plan đi theo giả định dưới đây; nếu khác thì chỉ phải sửa Task 3.1 và 1.2.

1. **Tổng thời gian pha giữ nguyên.** Chuyến đi tủ lạnh lấy thời gian từ bước rót chính, vốn dài và lặp lại. Bước rót của các món có kem rút ngắn từ 20–75% còn 20–66%.
2. **Tủ lạnh chứa 4 loại kem và sữa tươi.** Hộp Oatside vẫn ở trên kệ như hiện nay.

| Nguyên liệu | Món dùng | Cách cho lên ly |
|---|---|---|
| Kem muối (`salt_cream`) | `coffee_salt` | Múc 2 muỗng (`scoop`) |
| Kem cheese (`cheese_foam`) | `thai_tea`, `thai_green_tea`, `taro_milk_tea`, `brown_sugar_milk`, topping `cream_swirl` | Rót từ ca (`pour`), giữ thao tác cũ |
| Sữa tươi đánh bọt (`fresh_milk`) | `bac_xiu` | Rót (`pour`) |
| Kem tươi (`whipped_cream`) | `cacao`, `avocado_smoothie`, `strawberry_smoothie`, `mango_smoothie` | Bắt kem xoắn bằng túi bắt kem (`swirl`) |
| Nước cốt dừa (`coconut_cream`) | `coconut_coffee` | Giữ thao tác lấy hộp hiện có, chỉ đổi nhãn |

## 3. Tiêu chí thành công

- [ ] Với cà phê muối, người xem thấy barista đi tới tủ lạnh, cửa mở, đúng hộp kem muối biến khỏi kệ tủ. Barista quay về, múc 2 muỗng, và lớp kem trên ly dày lên theo từng muỗng.
- [ ] Mỗi món có kem lấy đúng loại kem theo bảng ở mục 2, nhìn được qua màu nắp hộp và hình nhãn.
- [ ] Năm chai siro có dáng khác nhau và nhãn hình trái cây. Khi món dùng siro, đúng chai đó sáng lên và nhấc lên, và tay barista bấm vào vòi của chai đó.
- [ ] Topping `choco_drizzle` lấy từ chai sốt socola trên kệ.
- [ ] Tổng thời gian pha không đổi. Đóng nắp và cắm ống hút vẫn diễn ra như cũ.
- [ ] Không có cấp phát bộ nhớ mới trong vòng lặp mỗi khung hình. FPS khi hàng chờ đầy không giảm so với trước.
- [ ] Typecheck client và admin sạch, `vite build` chạy được.

## 4. Công nghệ

Giữ nguyên stack: Canvas 2D vẽ tay trong `client/src/engine/*`, dữ liệu dùng chung ở `shared/*`, React chỉ cho lớp DOM. Không thêm thư viện hay ảnh bitmap. Mọi nguyên liệu vẽ bằng path để giữ đúng phong cách viền nâu hoạt hình.

## 5. Cấu trúc file

```
apps/drink-bar/
├── shared/
│   ├── ingredients.ts        (MỚI) danh mục nguyên liệu: id, nhãn VI/EN, icon, màu, nơi cất, vị trí
│   ├── recipes.ts            (SỬA) thêm creamIngredient + creamApplyStyle cho từng món
│   └── toppings.ts           (SỬA) cream_swirl → cheese_foam, choco_drizzle → choco_sauce
└── client/src/engine/
    ├── brewEffects.ts        (SỬA) mốc tiến độ cho chuyến đi tủ lạnh, múc kem, bơm siro
    ├── drawBartender.ts      (SỬA) substep mới, vị trí đứng, tay múc/bắt kem, tay bấm vòi siro
    ├── drawBarScene.ts       (SỬA) kệ kem trong tủ lạnh, chai siro mới, chai sốt, hộp kem trên quầy
    ├── drawDrinkCup.ts       (SỬA) lớp kem theo kiểu scoop / pour / swirl
    └── drinkBarLoop.ts       (SỬA) cờ trạng thái mới trong equipmentState (cập nhật tại chỗ)
```

## 6. Phân rã công việc

Agent: `game-developer` cho phần canvas và timeline, `frontend-specialist` cho dữ liệu dùng chung. Skill gợi ý: `enhance` để triển khai, `verify` để kiểm tra.

### Phase 1 — Dữ liệu nguyên liệu (nền tảng)

**T1.1 Tạo danh mục nguyên liệu** · P0 · `frontend-specialist` · phụ thuộc: không
- INPUT: bảng mục 2, `syrupSlot` 1–5 trong `shared/recipes.ts`, `shared/toppings.ts`.
- OUTPUT: `shared/ingredients.ts` với kiểu `IngredientId` (5 siro, 4 kem, sữa tươi, sốt socola), `storage: 'fridge' | 'syrup_shelf' | 'sauce_shelf'`, màu thân/nắp, icon nhãn, và vị trí (ô kệ tủ lạnh hoặc slot siro). Thêm hàm `getSyrupIngredient(slot)`. Không có chuỗi hiển thị nào, vì nhãn trên hộp và chai đều là hình vẽ.
- VERIFY: typecheck sạch; mỗi `syrupSlot` đang dùng đều trỏ tới một nguyên liệu.

**T1.2 Gắn kem cho từng món** · P0 · `frontend-specialist` · phụ thuộc: T1.1
- INPUT: 10 món có `hasCreamCap: true` và `coconut_coffee`.
- OUTPUT: trường `creamIngredient?: IngredientId` và `creamApplyStyle?: 'scoop' | 'pour' | 'swirl'` trên `DrinkRecipe`, điền theo bảng mục 2. Thêm hàm `getRecipeCreamSpec(recipeId)`.
- VERIFY: một script kiểm tra nhỏ in ra món nào có `hasCreamCap` mà thiếu `creamIngredient` phải trả về rỗng.

**T1.3 Nối topping với nguyên liệu** · P1 · `frontend-specialist` · phụ thuộc: T1.1
- OUTPUT: `cream_swirl` dùng `cheese_foam` từ tủ lạnh, `choco_drizzle` dùng `choco_sauce` trên kệ.
- VERIFY: typecheck sạch.

### Phase 2 — Kệ siro và chai sốt (Hướng C)

**T2.1 Vẽ lại 5 chai siro** · P1 · `game-developer` · phụ thuộc: T1.1
- INPUT: `drawSyrupPumpBottle` và 5 lời gọi ở `drawBarScene.ts` (x 336–432).
- OUTPUT: 3 dáng chai (vòi bơm cao, chai vuông, chai tròn), nhãn hình trái cây vẽ bằng path (dâu, đào, chanh, khoai môn, việt quất), không dùng chữ nên không cần i18n trên nhãn.
- VERIFY: ảnh chụp headless kệ siro ở trạng thái nghỉ; các chai không đè lên hộp MATCHA hay Oatside.

**T2.2 Chai đang dùng sáng lên và nhấc lên** · P1 · `game-developer` · phụ thuộc: T2.1
- OUTPUT: chai của `syrupSlot` đang bơm có viền vàng phát sáng và nhấc lên 3px. Cờ `activeSyrupSlot` phá `isShelfAtRest`.
- VERIFY: chụp `peach_tea` ở bước siro; chỉ chai đào sáng.

**T2.3 Chai sốt socola** · P2 · `game-developer` · phụ thuộc: T1.3, T2.1
- OUTPUT: chai bóp màu nâu trên kệ dưới; khi có topping `choco_drizzle` thì chai biến khỏi kệ trong lúc barista cầm.
- VERIFY: chụp món `cacao` có topping `choco_drizzle`.

### Phase 3 — Timeline và di chuyển (Hướng A + B)

**T3.1 Mốc tiến độ mới** · P0 · `game-developer` · phụ thuộc: T1.2
- INPUT: hằng số trong `brewEffects.ts`, tức `CAFE_POUR_END_PROGRESS`, `THAI_TEA_POUR_END_PROGRESS`, `CAFE_CREAM_START_PROGRESS`, `LID_PICKUP_END_PROGRESS`.
- OUTPUT cho món có kem:

  | Khoảng | Việc |
  |---|---|
  | 20–66% | Rót phần chính (rút ngắn, chỉ với món có kem) |
  | 66–72% | Đi tới tủ lạnh, mở cửa, lấy hộp kem |
  | 72–77% | Quay về quầy, đặt hộp cạnh ly |
  | 77–86% | Múc, rót hoặc bắt kem lên ly |
  | 86–90% | Lấy nắp (giữ mốc cũ là 90) |

  Hằng số mới: `CREAM_FRIDGE_START_PROGRESS`, `CREAM_FRIDGE_GRAB_END_PROGRESS`, `CREAM_RETURN_END_PROGRESS`, `CREAM_APPLY_END_PROGRESS`.
- VERIFY: với thời gian pha 10 giây (mức tối thiểu), chuyến đi 66–77% ≈ 1,1 giây vẫn đủ để thấy rõ. Nếu không, tăng hệ số tốc độ đi bộ trong bước này.

**T3.2 Predicate substep mới** · P0 · `game-developer` · phụ thuộc: T3.1
- OUTPUT: trong `drawBartender.ts` thêm `isCreamFridgeTripSubstep`, `isCreamReturnSubstep`, `isCreamApplySubstep`, `isSyrupPumpReachSubstep`. Mở rộng `isFridgeGrabSubstep` để gồm chuyến lấy kem.
- VERIFY: một bảng in tiến độ 0–100 (bước 1%) cho 6 món mẫu, không có hai substep tay chồng nhau.

**T3.3 Vị trí đứng của barista** · P0 · `game-developer` · phụ thuộc: T3.2
- OUTPUT: `resolveTargetBaristaX` trả về x ≈ 540 khi đi tủ lạnh (tay vươn tối đa 200px tới cửa tủ ở x 620), rồi về 360 khi quay lại.
- VERIFY: barista không đi xuyên qua con mèo may mắn (x ≈ 516) theo cách gây lỗi chồng hình; nếu chồng thì vẽ mèo phía sau.

### Phase 4 — Tủ lạnh và hộp kem (Hướng A + B)

**T4.1 Kệ kem trong tủ lạnh** · P1 · `game-developer` · phụ thuộc: T1.1
- INPUT: `drawBackCornerFridge` (ngăn 3 đang có bơ, ổi, hộp nước cốt dừa).
- OUTPUT: một ngăn chứa 5 hộp nhỏ (kem muối nắp xanh nhạt, kem cheese nắp vàng, kem tươi nắp hồng, sữa tươi dạng chai, nước cốt dừa giữ nguyên). Mỗi hộp có icon nhãn vẽ tay. Hộp đang được lấy thì biến khỏi kệ.
- VERIFY: chụp tủ lạnh lúc nghỉ và lúc lấy kem muối; nếu ngăn chật thì dời trái cây lên ngăn trên.

**T4.2 Cửa tủ mở theo chuyến đi kem** · P1 · `game-developer` · phụ thuộc: T3.2, T4.1
- OUTPUT: `isOpeningFridge` bật trong 66–72%; thêm `activeCreamIngredient` vào `BarEquipmentState`, cập nhật tại chỗ trong `drinkBarLoop.ts`.
- VERIFY: cửa mở và đóng đúng nhịp; nền cache không giữ lại cửa mở sau khi xong.

**T4.3 Hộp kem trên quầy** · P1 · `game-developer` · phụ thuộc: T4.2
- OUTPUT: từ 72% đến lúc giao ly, hộp kem đứng cạnh ly ở `PREP_PAD_X`. Hộp biến mất khi ly được giao (không cần thao tác cất lại).
- VERIFY: chụp 72%, 80%, 95%.

### Phase 5 — Thao tác cho kem lên ly (Hướng B)

**T5.1 Múc kem muối bằng muỗng** · P0 · `game-developer` · phụ thuộc: T3.2, T4.3
- OUTPUT: tay trái giữ hộp, tay phải cầm muỗng. Hai nhịp múc trong 77–86%, mỗi nhịp gồm nhúng, nhấc, lật lên ly.
- VERIFY: chụp 3 thời điểm của `coffee_salt`.

**T5.2 Bắt kem xoắn** · P1 · `game-developer` · phụ thuộc: T3.2, T4.3
- OUTPUT: túi bắt kem đi theo vòng xoắn trên miệng ly, dùng cho cacao và 3 món sinh tố. Sinh tố trước đây không có thao tác kem.
- VERIFY: chụp `cacao` và `mango_smoothie`.

**T5.3 Rót kem cheese và sữa tươi** · P1 · `game-developer` · phụ thuộc: T3.2, T4.3
- OUTPUT: giữ `drawBaristaCreamerJugAction`, nhưng ca lấy từ hộp trên quầy thay vì từ `drawSwapToCreamerAction`. Bỏ hoặc thu gọn đoạn "cầm ca từ hư không".
- VERIFY: chụp `thai_tea` và `bac_xiu`.

**T5.4 Lớp kem trên ly lớn dần** · P0 · `game-developer` · phụ thuộc: T5.1, T5.2, T5.3
- INPUT: nhánh `recipe.hasCreamCap` trong `drawDrinkCup.ts`.
- OUTPUT: `scoop` vẽ 1 rồi 2 cục kem tròn; `swirl` vẽ kem xoắn cao dần; `pour` giữ lớp phẳng dày dần. Độ dày tính từ tiến độ, không tạo object mới mỗi khung hình.
- VERIFY: chụp từng kiểu ở 80% và 86%. Ly đã giao trong hàng chờ vẫn hiện đúng lớp kem đầy.

**T5.5 Bấm vòi đúng chai siro** · P1 · `game-developer` · phụ thuộc: T2.2, T3.2
- OUTPUT: trong bước siro, tay phải vươn tới vòi của chai `syrupSlot` (x 336–432, y ≈ 340), nhịp nhấn khớp với nhịp chai nhấp nhô.
- VERIFY: chụp `berry_soda` (slot 1) và `passion_soda` (slot 2); tay chạm đúng chai.

### Phase 6 — Âm thanh (tùy chọn)

**T6.1 Tiếng mở tủ và múc kem** · P2 · `game-developer` · phụ thuộc: T4.2, T5.1
- OUTPUT: tiếng cửa tủ, tiếng muỗng và tiếng bơm siro trong `shared/soundEngine.ts`, phát một lần cho mỗi substep.
- VERIFY: nghe thử qua nút Test Audio; không phát lặp mỗi khung hình.

## 7. Thứ tự và chạy song song

```
T1.1 ─┬─ T1.2 ── T3.1 ── T3.2 ─┬─ T3.3
      ├─ T1.3 ── T2.3          ├─ T4.2 ── T4.3 ─┬─ T5.1 ─┐
      ├─ T2.1 ── T2.2 ─────────┴─ T5.5          ├─ T5.2 ─┼─ T5.4
      └─ T4.1 ─────────────────── (T4.2)        └─ T5.3 ─┘
```

T6.1 (âm thanh, tùy chọn) làm được ngay sau T4.2 và T5.1.

Phase 2 (kệ siro) và T4.1 (kệ kem trong tủ) có thể làm song song với Phase 3. `drawBartender.ts` dài hơn 6.400 dòng, nên các task sửa file này (T3.2, T3.3, T5.1–T5.3, T5.5) phải làm tuần tự.

## 8. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Nền cache không vẽ lại các trạng thái mới | Thêm mọi cờ mới (`activeCreamIngredient`, `activeSyrupSlot`, sốt socola) vào điều kiện `isShelfAtRest` |
| Pha nhanh (10 giây) làm chuyến đi tủ lạnh quá vội | Kiểm tra ở T3.1; có thể tăng tốc đi bộ trong bước này |
| Chồng tay giữa substep cũ và mới | Bảng tiến độ ở T3.2 cho 6 món mẫu |
| Cấp phát mỗi khung hình | Dùng lại object trong `equipmentState`, không tạo mảng hay chuỗi mới trong vòng vẽ |

## 9. Phase X — Kiểm tra cuối

- [ ] `npx tsc --noEmit -p .` trong `apps/drink-bar/client` sạch.
- [ ] `npx tsc --noEmit -p .` trong `apps/drink-bar/admin` sạch.
- [ ] `npx vite build` trong `apps/drink-bar/client` thành công.
- [ ] Chụp headless ở 720×1280 các món: `coffee_salt`, `bac_xiu`, `cacao`, `thai_tea`, `mango_smoothie`, `coconut_coffee`, `peach_tea`, `berry_soda`, mỗi món ở các mốc 66, 72, 80, 86, 95%.
- [ ] Chạy thật với admin: đặt từng món trên, xem trọn một lượt pha ở 18 giây và ở 10 giây.
- [ ] Hàng chờ đầy (bot gọi món liên tục): FPS không giảm so với trước khi sửa.
- [ ] Ly đã giao trong hàng chờ và ảnh thu nhỏ trên menu vẫn hiện đúng lớp kem.
- [ ] Chỉ đánh dấu `[x]` sau khi đã thật sự chạy bước kiểm tra.

## 10. Kết quả triển khai (2026-11-30)

Đã làm Phase 1–5. Phase 6 (âm thanh) dùng lại các âm có sẵn: múc kem dùng `matcha_scoop`, bắt kem dùng `topping`, rót kem dùng `pour`, và không phát tiếng rót khi đang đi lấy kem.

**Khác với plan:**
- **Mốc tiến độ:** Bước rót chính của mọi món nằm ở 56–84%, không phải 20–75%. Món có kem rót tới 67%, đi lấy kem 67–75%, cho kem lên ly 75–84%. Sinh tố cho kem tới 81% rồi gắn trái cây 81–84%.
- **Không có hộp kem trên quầy (T4.3):** Thứ lấy từ tủ lạnh chính là dụng cụ cho kem lên ly (hộp kem muối, ca kem cheese, chai sữa tươi, túi bắt kem). Barista cầm nó suốt từ tủ tới ly.
- **Dữ liệu kem theo món:** Nằm trong bảng `RECIPE_CREAM_SPECS` của `shared/ingredients.ts`, thay vì thêm trường vào từng công thức.
- **Bấm vòi siro (T5.5):** Tay barista đã bấm đúng vòi từ trước, nên chỉ vẽ lại chai và thêm hiệu ứng sáng.
- **Sốt socola (T2.3):** Chai sốt thay chồng ly sứ trên kệ trên. Chai sáng lên và nhấc lên khi sốt được rưới, nhưng barista không cầm chai, vì lúc đó tay đang bận rót.
- **Topping `cream_swirl`:** Vẫn giữ hình kem cũ, không có chuyến đi tủ lạnh riêng.

**Kiểm tra đã chạy:** typecheck client (chỉ còn lỗi có sẵn trong `ttsEngine.ts`), typecheck admin, `vite build`, và ảnh chụp headless của vòng lặp game thật ở các mốc tiến độ cho `coffee_salt`, `thai_tea`, `bac_xiu`, `cacao`, `mango_smoothie`, `strawberry_milk_tea`, `coconut_coffee`, `coffee_milk`, `lychee_tea`, 6 món dùng siro và topping `choco_drizzle`. Chưa chạy thật với admin ở 10 giây và chưa đo FPS khi hàng chờ đầy.
