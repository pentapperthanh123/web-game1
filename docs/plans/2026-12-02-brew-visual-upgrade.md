---
title: Drink Bar — Nâng cấp hình ảnh và hiệu ứng pha chế
date: 2026-12-02
status: planned
app: apps/drink-bar
project_type: WEB (canvas 2D game overlay, React + Vite)
---

# Plan: Ly đẹp hơn, rót nước "đã mắt", tem tên khách, màn kết thúc, hiệu ứng dụng cụ

## 1. Tổng quan

Người xem nhìn cái ly được pha suốt buổi live, nên đây là phần hình ảnh đáng đầu tư nhất. Plan gồm 5 hạng mục:

| # | Hạng mục | Nội dung | Phase |
|---|---|---|---|
| 1 | Ly đẹp hơn | Viền sáng, vệt bóng, giọt nước đọng (ly lạnh) / hơi nóng, nước chuyển màu + mặt gợn, đá trong suốt lắc lư, trân châu bóng | Phase 1 |
| 2 | Rót nước "đã mắt" | Dòng rót dày có sóng, giọt văng, sữa loang mây vào trà, bọt ga soda, trân châu dập dềnh | Phase 2 |
| 3 | Tem tên khách | Dán tem có tên người gọi lên ly khi bắt đầu pha; VIP phát sáng, Signature tem vàng | Phase 3 |
| 4 | Màn kết thúc | Nắp "pop", ống hút nảy, vệt sáng quét, ly xoay nhẹ khi giơ lên | Phase 4 |
| 5 | Hiệu ứng tại dụng cụ | Bọt matcha, nước ép bắn, hơi lạnh và giọt đọng trên bình lắc | Phase 5 |

**Hiện trạng (đã khảo sát code):**
- **Vẽ ly:** toàn bộ nằm trong `client/src/engine/drawDrinkCup.ts`. Hàm chính `drawDrinkCupAtStation` vẽ theo thứ tự lót ly → hào quang → nền kính → nước (`drawLiquidLayersByRecipe`) → đá (`drawIceDropAndFloatingCubes`) → trân châu (`drawBobaPearls`) → kem/bọt → topping trên → trái cây → phản chiếu (`drawGlassReflections`) → vệt sáng khi xong (`drawCompletionShineSweep`, 94–100%) → viền ly → hơi nóng → nắp (`drawDomeSealingLid`, `drawLidSnapGleam`) → ống hút (`drawTakeawayStraw`) → nhãn dưới ly (`drawUnderCupLabels`).
- **Kích thước ly** (`brewEffects.ts`): cao 68 px, miệng 46 px, đáy 33 px, đáy ly ở y = 672 trên sân khấu 720×1080. Trên điện thoại (sân khấu thu còn khoảng 54%), chữ cao 8 px trên thân ly chỉ còn khoảng 4 px, **không đọc được**.
- **Rót nước:** `drawPourLiquidEffect`, `drawTiltedPourVessel`, `drawSurfaceSplashAndFizz` trong `brewEffects.ts`. Dòng rót là một đường stroke rộng 4,6 px. Điểm chạm có gợn và vài giọt nhỏ.
- **Đã có, cần nâng cấp chứ không làm mới:** phản chiếu kính (2 đường thẳng), vệt sáng khi xong, bọt ga (`drawFizzBubbles`), dải nước gợn (`drawWavyLiquidBand`), hơi nóng (`drawRisingSteamWisps`), độ nảy khi đậy nắp, vòng sáng nắp.
- **Hạt hiệu ứng** (`particlePool.ts`): bể cố định tối đa 60 hạt, có sẵn loại `bubble`, `droplet`, `sparkle`. Hạt `brew` có thể bị giới hạn trong khung ly (`boundedToCup`).
- **Ly đứng trống khoảng 40% thời gian pha:** ở bước 1–2, nhân vật đứng ở bình trà hoặc máy lắc tận góc trái, ở ly không có gì xảy ra.
- **Code hiện có đang cấp phát mỗi khung hình:** `createRadialGradient` trong hào quang và lót ly, mảng tọa độ trong đoạn vẽ thịt vải. Plan này sửa luôn các chỗ đó khi chạm tới.
- **Ảnh món ở menu và Admin** (`admin/public/drinks/*.png`, dùng qua `DrinkProductThumb`) được chụp từ `?captureDrink=<recipeId>`, tức `drawFinishedDrinkProduct`. Đổi hình ly thì phải chụp lại 36 ảnh.

## 2. Quyết định cần chốt (plan đi theo mặc định bên dưới)

| # | Câu hỏi | Mặc định trong plan | Nếu chọn khác |
|---|---|---|---|
| Q1 | Có phóng to ly không? | **Giữ kích thước** 68 px. Đổi kích thước kéo theo tọa độ tay, dòng rót, nắp, kệ thành phẩm; rủi ro cao. | Thêm Phase 1.0 "phóng ly 1,25×", khoảng +1 ngày |
| Q2 | Tên khách đọc được ở đâu? | Tem trên thân ly chỉ để trang trí (tên ngắn ≤ 8 ký tự). **Tên đọc được nằm ở nhãn dưới ly** (chữ 11 px) suốt lúc pha. | Chỉ có tem trên ly (không đọc được trên điện thoại) |
| Q3 | Chụp lại ảnh món ở menu? | **Có**, sau Phase 1 và 3, bằng script chụp tự động 36 món. Tem tên không hiện trên ảnh menu. | Giữ ảnh cũ: menu và sân khấu sẽ trông khác nhau |
| Q4 | Phạm vi món | Áp dụng cho **mọi món** (36). Hiệu ứng riêng chỉ ở đúng món đó (mây sữa: trà sữa, bạc xỉu, cà phê sữa, matcha; bọt ga: soda). | Làm trà sữa trước để duyệt phong cách |

## 3. Tiêu chí thành công

- [ ] Ở mọi khung hình, ly có viền miệng sáng và vệt bóng cong; nước có màu chuyển từ đáy lên và mặt nước có đường sáng.
- [ ] Ly lạnh có giọt nước đọng xuất hiện sau khi cho đá và chảy chậm xuống. Ly nóng không có giọt đọng mà có hơi nóng.
- [ ] Đá trong suốt (nhìn thấy màu nước qua đá), có góc sáng, lắc lư khi rót. Trân châu có điểm sáng.
- [ ] Dòng rót thon dần, có sóng; điểm chạm có vương miện nước và giọt văng nằm trong khung ly.
- [ ] Rót sữa vào trà (hoặc cà phê vào sữa) thấy mây loang rồi tan đều trong khoảng 1,5 s. Soda có bọt ga bay lên mạnh khi rót.
- [ ] Từ lúc ly được đặt lên lót (khoảng 7%), ly có tem tên người gọi; nhãn tên đọc được hiện dưới ly suốt lúc pha. VIP có tem phát sáng, Signature có tem vàng.
- [ ] Màn kết: nắp rơi xuống có "pop" nảy, ống hút cắm xuống có nảy lò xo, vệt sáng quét chéo, ly lắc nhẹ khi giơ lên.
- [ ] Dụng cụ: đánh matcha có bọt bắn; máy ép có giọt nước bắn; bình lắc có lớp sương lạnh và giọt đọng khi máy chạy.
- [ ] Không có cấp phát bộ nhớ mới trong code mỗi khung hình. Gradient và hình tĩnh được vẽ sẵn (cache). Tổng hạt vẫn ≤ 60.
- [ ] Ở khung 480×860 và khi hàng chờ đầy 24 khách, FPS không giảm so với trước khi sửa.
- [ ] Typecheck client và admin sạch, `vite build` chạy được. Chữ hiển thị mới có cả vi và en.

## 4. Công nghệ

Giữ nguyên stack: Canvas 2D vẽ tay trong `client/src/engine/*`. Không thêm thư viện hay ảnh bitmap; mọi thứ vẽ bằng path, giữ đúng phong cách viền nâu `#3B2820` hoạt hình.

**Quy tắc hiệu năng áp dụng cho mọi task:**
- Gradient theo màu món được tạo **một lần** cho mỗi món và lưu trong `Map<RecipeId, CanvasGradient>` (gradient dọc không phụ thuộc vị trí x nếu vẽ bằng `translate`).
- Phần kính tĩnh (viền, vệt bóng, phản chiếu) vẽ sẵn lên một canvas phụ, rồi `drawImage` mỗi khung hình.
- Dữ liệu ngẫu nhiên (giọt đọng, mây sữa) sinh từ seed theo `orderId`, lưu trong `Float32Array` cố định, không tạo object mỗi khung hình.
- Chuỗi chữ của tem tên chỉ tính lại khi đổi ly, như cách huy hiệu combo đang làm.

## 5. Cấu trúc file

```
apps/drink-bar/client/src/engine/
├── drawDrinkCup.ts        (sửa) gọi các lớp mới theo đúng thứ tự vẽ
├── cupGlassFx.ts          (mới) Phase 1: kính, gradient nước, mặt nước, giọt đọng, đá, trân châu
├── pourFx.ts              (mới) Phase 2: dòng rót, vương miện nước, mây sữa, bọt ga khi rót
├── cupNameSticker.ts      (mới) Phase 3: tem tên trên ly + nhãn tên dưới ly
├── cupFinaleFx.ts         (mới) Phase 4: pop nắp, nảy ống hút, vệt sáng, lắc ly
├── toolFx.ts              (mới) Phase 5: bọt matcha, giọt máy ép, sương bình lắc
├── brewEffects.ts         (sửa) drawPourLiquidEffect gọi pourFx; drawRealisticBobaShaker nhận cờ sương
└── drawBarScene.ts        (sửa) máy ép gọi toolFx
apps/drink-bar/shared/
├── config.ts              (sửa) hằng số mới: CUP_FX, POUR_FX, NAME_STICKER, FINALE_FX, TOOL_FX
└── i18n.ts                (sửa nếu cần chữ mới, ví dụ nhãn "Ly của")
apps/drink-bar/admin/public/drinks/*.png   (chụp lại ở Phase 6)
apps/drink-bar/scripts/capture-drink-thumbs.mjs   (mới, Phase 6)
```

Tách file mới để `drawDrinkCup.ts` (đã ~1.950 dòng) và `brewEffects.ts` (~1.970 dòng) không phình thêm.

## 6. Task breakdown

Mỗi task có **Đầu vào → Đầu ra → Cách kiểm tra**. Ảnh kiểm tra chụp bằng trang thử cô lập (chặn WebSocket, EventSource, `/socket.io` và `/api/drinkbar-sync`), không bao giờ gửi sự kiện tới sân khấu thật.

### Phase 0: Chuẩn bị (0,5 ngày)

| Task | Đầu vào | Đầu ra | Kiểm tra |
|---|---|---|---|
| 0.1 Bộ chụp cận ly | Script thử cô lập đã có ở phiên trước | Script chụp vùng ly phóng to 1,6×, mỗi 0,25 s, cho một danh sách món | Chụp được 1 món, trạng thái ban đầu rỗng, không có kết nối đồng bộ |
| 0.2 Ảnh gốc (trước khi sửa) | 0.1 | Bộ ảnh của 9 món đại diện: trà sữa, trà đào, matcha, cà phê sữa, bạc xỉu, cacao nóng, soda, nước cam, sinh tố bơ | Lưu ở thư mục tạm để so trước/sau |
| 0.3 Đo FPS gốc | Sân khấu với 24 khách | Số FPS trung bình và thấp nhất trong 20 s | Ghi lại số liệu |

### Phase 1: Ly đẹp hơn (1,5–2 ngày)

| Task | Đầu vào | Đầu ra | Kiểm tra |
|---|---|---|---|
| 1.1 Kính | `drawGlassReflections`, `drawOpenCupRim` | Viền miệng ly sáng (elip trắng mảnh), vệt bóng cong theo thân ly, ánh phản chiếu nhỏ ở đáy. Vẽ sẵn lên canvas phụ | Ảnh cận ly rỗng và ly đầy; không còn `createRadialGradient` mỗi khung hình ở lót ly và hào quang (chuyển sang cache) |
| 1.2 Nước chuyển màu + mặt nước | `drawLiquidLayersByRecipe` | Gradient dọc theo màu món (đáy đậm, trên nhạt), cache theo món. Mặt nước có đường sáng và gợn 1–2 px chạy ngang. Món nhiều lớp (matcha, bạc xỉu) giữ ranh giới lớp, chỉ thêm gradient trong từng lớp | So ảnh 9 món: lớp vẫn đúng màu, đúng thứ tự |
| 1.3 Giọt nước đọng / hơi nóng | `isHotDrinkOrder`, mốc cho đá | Ly lạnh: 6–8 giọt theo seed của `orderId`, hiện dần sau khi cho đá, trượt chậm xuống rồi xuất hiện lại. Ly nóng: không giọt; hơi nóng dày và mềm hơn | Ly đá có giọt, ly nóng không có; ly "không đá" vẫn có ít giọt (đồ uống lạnh) |
| 1.4 Đá | `drawIceDropAndFloatingCubes` | Đá bán trong suốt, ám màu nước, góc trên sáng, viền mảnh. Khi đang rót, đá lắc lư theo nhịp dòng chảy | Ảnh lúc rót: đá chuyển động; lúc không rót: đá trôi nhẹ như cũ |
| 1.5 Trân châu | `drawBobaPearls` | Điểm sáng nhỏ trên mỗi viên, viền sẫm hơn; trân châu trắng/vàng giữ màu riêng | Ảnh trà sữa trân châu và topping trân châu trắng |

### Phase 2: Rót nước "đã mắt" (1,5 ngày)

| Task | Đầu vào | Đầu ra | Kiểm tra |
|---|---|---|---|
| 2.1 Dòng rót | `drawPourLiquidEffect` | Dòng rót là một dải có bề rộng thay đổi (dày ở miệng bình, thon ở điểm chạm), có sóng và vệt sáng chạy xuống. Không còn vẽ bằng một đường stroke | Ảnh rót của mọi loại bình: ca đong, bình lắc, ca inox, chai soda |
| 2.2 Vương miện nước + giọt văng | `drawSurfaceSplashAndFizz` | Vương miện nhỏ ở điểm chạm, giọt văng dùng hạt `droplet` có giới hạn trong khung ly, mặt nước dâng gợn quanh điểm chạm | Giọt không văng ra ngoài ly; tổng hạt ≤ 60 khi đang rót và có hàng chờ đầy |
| 2.3 Mây sữa loang | Bước rót có hai màu (trà sữa, bạc xỉu, cà phê sữa, matcha latte) | Khi màu thứ hai rót vào, 5–7 cụm mây hình tròn loang ra và tan dần về màu trộn trong khoảng 1,5 s, cắt theo khung ly | Ảnh liên tiếp 0,25 s thấy mây nở rồi tan; ly kết thúc đúng màu như cũ |
| 2.4 Bọt ga soda | `drawFizzBubbles` | Lúc rót soda bọt bay lên dày gấp đôi, có lớp bọt mỏng trên mặt; hết rót thì giảm dần về mức cũ | Ảnh soda lúc rót và sau khi rót |
| 2.5 Trân châu dập dềnh | `drawBobaPearls` + trạng thái đang rót | Lúc dòng rót chạm, trân châu gần điểm chạm nảy lên vài px rồi chìm lại | Ảnh trà sữa trân châu lúc rót |

### Phase 3: Tem tên khách (1 ngày)

| Task | Đầu vào | Đầu ra | Kiểm tra |
|---|---|---|---|
| 3.1 Dữ liệu tem | `drink.user.nickname`, `isGlowUpgraded`, `isSignature` | Tên rút gọn ≤ 8 ký tự cho tem, tên đầy đủ (≤ 16 ký tự) cho nhãn dưới ly. Ba kiểu tem: thường (trắng hồng), VIP (phát sáng), Signature (vàng có ngôi sao). Chuỗi chỉ tính lại khi đổi ly | Tên có dấu tiếng Việt và emoji hiển thị đúng; tên dài bị rút gọn bằng "…" |
| 3.2 Hoạt ảnh dán tem | Mốc đặt ly lên lót (`CUP_PICKUP_END_PROGRESS`) | Tem bật lên từ cỡ 1,4× rồi dán vào thân ly có độ nảy, nghiêng nhẹ; nằm giữa thân ly, dưới các lớp phản chiếu kính | Ảnh 7–10%: tem dán vào; tem không che lớp kem hay topping trên miệng ly |
| 3.3 Nhãn tên đọc được | `drawUnderCupLabels` | Trong lúc pha, nhãn "Lan" (chữ 11 px) dưới lót ly; VIP và Signature dùng màu của tem. Khi xong ly, nhãn nhường chỗ cho nhãn "Xong rồi" như hiện nay | Ảnh 480×860 đọc được tên; nhãn không đè lên bảng tin dưới quầy |
| 3.4 Tem trên ly đã xong | Kệ thành phẩm, đoạn trao ly cho khách | Tem đi cùng ly tới tay khách | Ảnh lúc trao ly |

### Phase 4: Màn kết thúc (1 ngày)

| Task | Đầu vào | Đầu ra | Kiểm tra |
|---|---|---|---|
| 4.1 Nắp "pop" | `drawDomeSealingLid`, độ nảy khi đậy nắp hiện có | Nắp rơi có quá đà rồi bật về, thân ly nén nhẹ, vòng sáng nắp to hơn, kèm vài hạt `sparkle` | Ảnh 90–97% |
| 4.2 Ống hút nảy | `drawTakeawayStraw` | Ống hút cắm xuống rồi nảy lò xo 2–3 nhịp giảm dần | Ảnh 96–100% |
| 4.3 Vệt sáng quét | `drawCompletionShineSweep` | Một dải sáng chéo quét qua thân ly và nắp, có thêm một tia sáng nhỏ ở mép nắp | Ảnh 94–100% |
| 4.4 Ly lắc khi giơ lên | Giai đoạn `SHOWCASE` | Ly lắc nhẹ hai bên (xoay ±4°) trong lúc nhân vật giơ lên, cộng hạt lấp lánh | Ảnh giai đoạn showcase; ly không lệch khỏi tay nhân vật |

### Phase 5: Hiệu ứng tại dụng cụ (1 ngày)

| Task | Đầu vào | Đầu ra | Kiểm tra |
|---|---|---|---|
| 5.1 Bọt matcha | `drawMatchaChawanWithFrother` | Khi đánh, các hạt bọt xanh trắng nhỏ bắn lên khỏi miệng bát và rơi lại; mặt bọt có bong bóng nhỏ nổ | Ảnh bước đánh matcha |
| 5.2 Nước ép bắn | `drawCounterJuicerMachine` | Khi ép, giọt nước màu trái cây bắn từ vòi xuống ca đong; mặt nước trong ca gợn | Ảnh bước ép của nước cam và sinh tố |
| 5.3 Sương bình lắc | `drawRealisticBobaShaker`, máy lắc | Khi máy chạy, thân bình mờ sương và có giọt đọng; lúc mở nắp có làn hơi lạnh bay lên | Ảnh bước lắc và lúc nhấc bình |

### Phase 6: Ảnh món và tài liệu (0,5 ngày)

| Task | Đầu vào | Đầu ra | Kiểm tra |
|---|---|---|---|
| 6.1 Script chụp ảnh món | `?captureDrink=<recipeId>` | `scripts/capture-drink-thumbs.mjs` chụp 36 món ra `admin/public/drinks/*.png` | Đủ 36 file, nền trong suốt, kích thước 240×280 |
| 6.2 Chụp lại ảnh món | 6.1 sau khi xong Phase 1, 3 | Ảnh mới thay ảnh cũ (tem tên không xuất hiện trên ảnh menu) | Bảng MENU trên sân khấu và Admin hiển thị ảnh mới |
| 6.3 Tài liệu | `docs/GAMEPLAY_MECHANICS.md` mục 5 | Mô tả các lớp hiệu ứng mới, mốc tiến độ dán tem | Đọc lại khớp với code |

## 7. Thứ tự và phụ thuộc

```
Phase 0 ──► Phase 1 ──► Phase 2 ──► Phase 4
               │                       
               └──► Phase 3 ──► Phase 6.2
Phase 5 (độc lập, làm song song sau Phase 0)
```

- Phase 2 dùng gradient nước và mặt nước của Phase 1 (điểm chạm, mây sữa).
- Phase 3 cần biết lớp phản chiếu kính của Phase 1 để đặt tem đúng tầng.
- Phase 6.2 làm sau cùng, khi hình ly đã ổn định.

**Ước lượng tổng:** khoảng 7–8 ngày làm việc. Có thể duyệt theo từng phase: sau mỗi phase gửi ảnh trước/sau của 9 món đại diện.

## 8. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Nhiều lớp hiệu ứng làm giảm FPS khi hàng chờ đông | Cache gradient và kính; đo FPS sau mỗi phase so với số liệu ở 0.3 |
| Bể hạt 60 bị chiếm hết bởi giọt văng, làm mất hạt của điệu nhảy | Đặt hạn mức riêng cho hạt `brew` khi rót (ví dụ ≤ 16) |
| Ly quá nhỏ, chi tiết mới không thấy trên điện thoại | Ưu tiên chi tiết có tương phản cao (viền sáng, giọt đọng to vừa); kiểm tra ở khung 480×860; xem lại Q1 nếu vẫn khó thấy |
| Mây sữa làm sai màu cuối của ly | Mây chỉ là lớp phủ tạm, tan về đúng màu mà `drawLiquidLayersByRecipe` đang vẽ |
| Tem tên chứa ký tự lạ hoặc từ nhạy cảm | Dùng lại bộ lọc tên đang dùng cho giọng đọc; rút gọn độ dài |

## Phase X: Kiểm tra cuối

- [ ] `npx tsc --noEmit -p .` sạch ở `apps/drink-bar/client` và `apps/drink-bar/admin`.
- [ ] `npx vite build` chạy được ở `apps/drink-bar/client` và `apps/drink-bar/admin`.
- [ ] Bộ ảnh sau khi sửa của 9 món đại diện, so với ảnh gốc ở 0.2, cho từng bước pha.
- [ ] Ảnh khung 480×860: tên khách dưới ly đọc được; tem, giọt đọng, vệt sáng nhìn thấy được.
- [ ] FPS với 24 khách không thấp hơn số liệu ở 0.3.
- [ ] Không có `createRadialGradient` / `createLinearGradient`, mảng hay object literal mới trong code vẽ mỗi khung hình (rà bằng grep trên các file đã sửa).
- [ ] Chữ hiển thị mới có cả vi và en trong `shared/i18n.ts`.
- [ ] 36 ảnh món đã chụp lại và hiển thị đúng trong MENU và Admin.
- [ ] Không có sự kiện thử nào tới sân khấu thật (mọi lần chụp dùng trang thử cô lập).
