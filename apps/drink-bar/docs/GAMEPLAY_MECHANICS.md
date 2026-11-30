# Phân Tích Chi Tiết Cơ Chế Gameplay — Drink Bar (`apps/drink-bar`)

Tài liệu này phân tích toàn bộ logic, công thức toán học, luồng xử lý trạng thái và thông số cân bằng của **Drink Bar** (TikTok LIVE Interactive Bartender Game).

---

## 1. Vòng Lặp Trò Chơi Cốt Lõi (Core Gameplay Loop)

```mermaid
flowchart TD
    A["Viewer Chat (Tên món, Đường, Đá)"] --> B{"Bộ lọc Anti-Spam & Quota"}
    B -- Hợp lệ --> C["Hàng Chờ Thường (normalQueue)"]
    B -- Spam / Quá hạn ngạch --> A
    
    D["Viewer Tặng Gift (TikTok Coins)"] --> E{"Xác định Tier Gift"}
    E --> F["Nâng cấp đơn thành VIP / Thêm Topping"]
    F --> G["Đưa vào Hàng Chờ VIP (vipQueue)"]
    E --> H["Kích hoạt TikTok Dance (Pause pha chế)"]
    E --> I["Bù kho +500ml nguyên liệu thấp nhất"]
    
    C --> J{"Quầy Bartender (activeDrink)"}
    G --> J
    
    J --> K["Pha chế 5 công đoạn (10s - 30s)"]
    K --> L["Đạt 100% -> Showcase (2.2s) & Kệ Thành Phẩm"]
    L --> M["Khách Chibi bước lên nhận ly -> Cảm ơn -> Rời quán"]
    M --> J
```

---

## 2. Cơ Chế Đặt Món Qua Live Chat (`shared/recipes.ts` & `shared/queue.ts`)

### 2.1. Phân Tích Ý Định & Menu 8 Món
Hệ thống sử dụng hàm `parseDrinkChat(cleanText)` chuẩn hóa regex không dấu và hỗ trợ đa từ khóa:
1. **Matcha** (`matcha`, `trà xanh`, `mat cha`, `latte`...) -> Dụng cụ: `chasen` (chổi đánh trà).
2. **Trà Sữa / Milk Tea** (`trà sữa`, `tra sua`, `trasua`, `milk tea`, `hồng trà`, `ts`...) -> Dụng cụ: `shaker` (máy lắc).
3. **Trà Đào** (`trà đào`, `tra dao`, `tradaocamsa`, `peach tea`...) -> Dụng cụ: `shaker`.
4. **Trà Chanh** (`trà chanh`, `tra chanh`, `trà tắc`, `lemon tea`...) -> Dụng cụ: `shaker`.
5. **Cà Phê** (`cà phê`, `cafe`, `cf`, `bạc xỉu`, `espresso`, `đen đá`...) -> Dụng cụ: `coffee_machine` (máy pha espresso).
6. **Cacao Đá** (`cacao`, `ca cao`, `socola`, `milo`, `chocolate`...) -> Dụng cụ: `chasen`.
7. **Berry Soda** (`soda`, `soda dâu`, `so da`, `sparkling`...) -> Dụng cụ: `soda_pour` (vòi rót có ga).
8. **Nước Cam Tươi** (`nước cam`, `cam ép`, `cam vắt`, `nuoc cam`, `orange`...) -> Dụng cụ: `juicer` (máy vắt cam).

### 2.2. Nhận Diện Số Lượng & Đặt Nhiều Ly (Multi-Drink Intent)
- Cho phép viewer đặt nhiều ly trong cùng 1 câu chat (ví dụ: *"cho em 1 matcha, 2 cf ít đá"*).
- **Giới hạn an toàn**: `MAX_CUPS_PER_COMMENT = 3` ly/lần chat để chống làm nghẽn hàng chờ.

### 2.3. Tùy Biến Đường & Đá (Custom Modifiers)
- **Mức đường (`SugarLevel`)**: `LESS` (Ít đường), `NORMAL` (Bình thường), `SWEET` (Nhiều đường).
- **Mức đá (`IceLevel`)**: `NONE` (Không đá), `LESS` (Ít đá), `NORMAL` (Đá vừa), `EXTRA` (Nhiều đá).
- Không chọn thì mặc định là `NORMAL`. Khi chọn `NONE`, công đoạn thả đá sẽ bỏ qua SFX va chạm đá `ice_clink`.

### 2.4. Chống Spam & Hạn Ngạch Đơn (Anti-Spam & Quota Rules)
Hệ thống tính toán số lượng đơn đang chờ của những người khác (`countOtherUsersQueuedOrders`):
- **Trường hợp quán vắng / không ai chờ (`isQueueFreeForUser = true`)**:
  - Cooldown trùng chat: giảm xuống **1.2s** (cho phép viewer test hoặc spam đặt liên tục).
  - Cooldown giữa 2 lần đặt: giảm xuống **1.2s**.
  - Hạn ngạch: cho phép 1 viewer đặt tối đa **10 ly**.
- **Trường hợp quán đông / có người khác đang chờ (`isQueueFreeForUser = false`)**:
  - Cooldown trùng chat (`DUPLICATE_CHAT_COOLDOWN_MS`): **10.0s**.
  - Cooldown đặt món (`ORDER_SPAM_COOLDOWN_MS`): **5.0s**.
  - Hạn ngạch: áp dụng nghiêm ngặt theo cấu hình `maxOrdersPerUser` (mặc định 1 ly, hoặc 2, 3, 5 ly; `0` là không giới hạn).

### 2.5. Đổi Món Khi Đang Chờ (Queued Flavor Switching)
- Nếu viewer đã có đơn trong hàng chờ (chưa lên quầy pha), họ có thể đổi món hoặc đổi lượng đường/đá bằng cách comment món mới (ví dụ đang chờ matcha đổi sang cà phê).
- **Cooldown đổi món**: `FLAVOR_SWITCH_COOLDOWN_MS = 2500ms`.
- Tự động hoàn trả tồn kho món cũ và trừ kho món mới (`refundDrinkStock` + `deductDrinkStock`).

---

## 3. Cơ Chế Quà Tặng (TikTok Gift), VIP & Nhảy TikTok (`shared/queue.ts`)

### 3.1. Phân Hạng Quà (Gift Tiers)
| Tier | Khoảng TikTok Coins | Loại Quà Mẫu | Quyền Lợi Pha Chế | Phong Cách Nhảy Bartender |
|---|---|---|---|---|
| **SMALL** | 1 – 4 coins | Hoa Hồng, TikTok Mini | Nâng cấp VIP, thêm 1 topping | `heart_sway` (3.8s) |
| **MEDIUM** | 5 – 9 coins | Nước Hoa, Doughnut | VIP + Ly phát sáng (`isGlowUpgraded`) + Thêm topping cao cấp | `groove_wave` (4.8s) |
| **LARGE** | 10+ coins | Mũ Vương Miện, Whale, Sư Tử | VIP + Ly Signature Hoàng Gia (`isSignature`) + Đủ 4 topping | `party_hype` (6.2s) |

### 3.2. Nguyên Tắc Nâng Cấp Đơn Hàng Thật (No Phantom Orders)
- **Tuyệt đối không tạo đơn ảo**: Khi có quà tặng, hệ thống tìm trong `vipQueue`, `normalQueue` hoặc ly đang pha trên quầy (`activeDrink`) của chính viewer đó để nâng cấp.
- Nếu viewer chưa từng đặt món trong chat, quà tặng vẫn kích hoạt nhảy TikTok + bù kho + hiệu ứng cảm ơn, nhưng **không tự ý chèn một ly ma vào hàng chờ**.
- Thứ tự ưu tiên trong hàng chờ VIP: Đơn được sắp xếp giảm dần theo cấp quà: `LARGE` > `MEDIUM` > `SMALL`.

### 3.3. Tạm Dừng Pha Chế Khi Nhảy TikTok (Dance Pausing)
- Khi có quà tặng, tâm trạng Bartender chuyển sang `TIKTOK_DANCE`.
- **Đóng băng tiến trình pha chế**: Toàn bộ tiến trình pha ly hiện tại tạm dừng (không tính thời gian) trong suốt thời gian nhảy.
- **Cơ chế cộng dồn (Burst Extension)**: Nếu viewer liên tục donate dồn dập khi đang nhảy, mỗi quà cộng thêm `1.2s` (`DANCE_BURST_EXTEND_MS`), nhưng tổng thời gian nhảy liên tục không vượt quá **7.5s** (`DANCE_MAX_DURATION_MS`) để tránh làm hàng chờ bị nghẽn (starvation).

---

## 4. Quản Lý Tồn Kho & Tiếp Liệu (`shared/inventory.ts`)

```plaintext
Dung tích mặc định: 1500ml / món (1000ml - 3000ml, bước nhảy 250ml)
Tiêu hao mỗi ly:    250ml
Số ly tối đa/bình:  6 ly (với bình 1500ml)
```

1. **Khấu trừ tồn kho**: Mỗi ly khi được đưa vào hàng chờ sẽ trừ ngay `250ml`.
2. **Cảnh báo sắp hết (`LOW_STOCK_THRESHOLD_ML`)**: Khi bình còn `≤ 250ml` (còn đúng 1 ly), icon sẽ hiển thị cảnh báo nhấp nháy.
3. **Tự động nấu mới (Auto-Restock)**:
   - Khi bình về `0ml`, nếu bật `autoRestockEnabled = true`, hệ thống đếm ngược **45 giây** (`AUTO_RESTOCK_DELAY_MS`).
   - Sau 45 giây, bình tự động đầy lại mức tối đa.
4. **Tiếp tế nhờ Quà Tặng (Gift Resupply)**: Mỗi lượt tặng quà TikTok bất kỳ tự động bơm **+500ml** (`GIFT_RESUPPLY_ML`) vào món đang có lượng tồn thấp nhất hoặc đang hết hàng.
5. **Cơ chế chống kẹt stream (Deadlock Safeguard)**: Nếu tất cả 8 món đều cạn kiệt cùng lúc, hệ thống lập tức kích hoạt `restockAllRecipes` hồi phục toàn bộ về 100%.

---

## 5. Quy Trình 5 Công Đoạn Pha Chế & Hoạt Họa Canvas (`recipes.ts`, `drawBartender.ts`, `brewEffects.ts`)

Tiến trình mỗi ly chạy từ `0%` đến `100%` trong khoảng thời gian cấu hình `brewDurationSec` (10s – 30s, mặc định **18s**):

| Giai đoạn | Khoảng % | Hành Động Kỹ Thuật | Động Tác Bartender & Hiệu Ứng | Âm Thanh (SFX) |
|---|---|---|---|---|
| **1. Dispense** | 0% – 20% | Lấy ly, hứng cốt trà/sữa, bấm syrup đường | Bartender đi sang kệ lấy ly, ấn vòi syrup, rót lớp nền | `cup_place`, `sugar_click`, `pour` / `cafe_drip` |
| **2. Tool Prep** | 20% – 42% | Chế biến nguyên liệu đặc thù theo từng món | Đánh chasen bọt mịn (Matcha/Cacao), máy lắc shaker đôi (Trà sữa/Trà đào), máy ép cam | `chasen`, `shaker`, `juicer`, `whip_froth` |
| **3. Add Ice** | 42% – 56% | Thêm đá viên & trân châu/thạch | Kẹp gắp đá viên thả vào ly; múc trân châu đen đáy ly | `ice_clink` (bỏ qua nếu không đá), `topping` |
| **4. Pour & Mix** | 56% – 84% | Rót hòa trộn phân tầng (Layering) | Rót sữa yến mạch Oatside phân tầng 2 màu sinh động | `pour`, `soda_fizz` |
| **5. Seal & Serve**| 84% – 100%| Đậy nắp ly, cắm ống hút & hoàn thiện | Bartender gài nắp nhựa `89%`, cắm ống hút `96%` | `lid_snap`, `straw_insert` |

### Showcase & Trả Ly Hoàn Tất:
- **Showcase (2.2s)**: Khi đạt `100%`, ly phát sáng hào quang hạt kim tuyến, Bartender giơ ly ra chào khán giả, đưa vào kệ thành phẩm `finishedShelf` (lưu tối đa 4 ly gần nhất).
- **Handoff Chibi**: Khách hàng ở hàng chờ tiến lên quầy `x = 360` cầm ly, hiển thị bong bóng chat *"Cảm ơn! ♡"*, sau đó rẽ sang cánh gà đi về.

---

## 6. Mô Hình Khách Chibi Trên Sàn Quán (`WaitingGuestsStrip.tsx`)

Sàn quán (`720×1080`) bố trí tối đa **24 vị trí khách đứng lưng**:
1. **Khu Vực Order Mặt Tiền (Slots 0..5)**:
   - Tọa độ: `y = 746`, scale phóng to `0.80`, phân bổ cân đối 2 bên counter (`x = [248, 472, 146, 574, 54, 666]`), chừa lối đi giữa `x = 360` để nhận ly.
2. **Khu Vực Đám Đông Phía Sau (Slots 6..23)**:
   - Tọa độ: `y = 844 – 922`, scale `0.56`, chia thành lưới 9 cột × 2 hàng kèm độ rung hữu cơ (`hashString(orderId)`).
3. **Danh Sách Tràn (> 24 đơn)**:
   - Thu gọn thành chuỗi avatar tròn kèm số lượng đơn `x2, x3...`.
4. **Bong Bóng Hội Thoại (Guest Bubbles)**:
   - Bất kỳ comment nào của khách đang đứng chờ sẽ hiện bong bóng thoại trên đầu trong **3.8s** (`GUEST_BUBBLE_TTL_MS`), tối đa 26 ký tự.

---

## 7. Âm Thanh & Hàng Đợi Ưu Tiên Giọng Nói TTS (`ttsEngine.ts`, `soundEngine.ts`)

### 7.1. Bậc Ưu Tiên Giọng Nói (Priority Scheduler)
```plaintext
Cấp 1: DONATE      (Cảm ơn người tặng quà & hô tên điệu nhảy) -> Ưu tiên tuyệt đối, ngắt lời idle
Cấp 2: READY       (chuông "ting ting" + Ly [món] của [bạn] đã xong!)
Cấp 3: START_BREW  (Bắt đầu pha [món] cho [bạn])
Cấp 4: ORDER       (Chốt đơn ly [món] cho [bạn])
Cấp 5: IDLE        (Câu mời gọi tương tác định kỳ 5.5s - 7.5s khi quán vắng)
```

### 7.2. Gộp Đơn Thông Minh (Coalescing)
Khi lượng comment dồn dập trong 1 giây, TTS không đọc từng câu rời rạc mà gộp lại:
- Tối đa 3 người tặng: *"Cảm ơn Minh Anh, Tuấn Kiệt và Bảo Ngọc đã tặng quà!"*
- Tối đa 3 món: *"Chốt đơn 2 ly Trà Đào và 1 ly Cà Phê cho Khánh Vy nè!"*

### 7.3. Âm Nhạc BGM & Tự Động Giảm Tiếng (Ducking)
- **BGM Quán Cafe**: Playlist Noel/Lofi MP3 phát ở mức gain `0.42`.
- **Ducking khi nói**: Khi Chị Google phát âm, âm lượng BGM tự động nén xuống còn **28%** (`TTS_DUCK_FACTOR = 0.28`) để giọng nói luôn rõ ràng.
- **Mic Mode**: Chế độ dành cho Streamer nói chuyện qua mic ngoài -> BGM giảm xuống còn `0.30` cố định.

---

## 8. Bảng Tổng Hợp Tham Số Gameplay (`shared/config.ts`)

| Hằng Số | Giá Trị | Ý Nghĩa / Mục Đích |
|---|---|---|
| `DEFAULT_BREW_DURATION_SEC` | 18 giây | Thời gian pha chế mặc định 1 ly |
| `MIN_BREW_DURATION_SEC` | 10 giây | Giới hạn pha nhanh nhất có thể chỉnh trên Admin |
| `MAX_BREW_DURATION_SEC` | 30 giây | Giới hạn pha chậm nhất có thể chỉnh trên Admin |
| `SHOWCASE_DURATION_MS` | 2200 ms | Thời gian giơ ly khoe thành phẩm trước khi trả khách |
| `ORDER_SPAM_COOLDOWN_MS` | 5000 ms | Cooldown giữa 2 lần đặt khi quán có người chờ |
| `DUPLICATE_CHAT_COOLDOWN_MS` | 10000 ms | Cooldown chat nội dung trùng lặp |
| `FLAVOR_SWITCH_COOLDOWN_MS` | 2500 ms | Cooldown giữa các lần đổi món trong hàng chờ |
| `MAX_CUPS_PER_COMMENT` | 3 ly | Giới hạn số ly tối đa phân tích từ 1 dòng chat |
| `DEFAULT_CAPACITY_ML` | 1500 ml | Dung tích bình nguyên liệu mặc định |
| `COST_PER_DRINK_ML` | 250 ml | Định lượng tiêu hao cho mỗi ly nước |
| `GIFT_RESUPPLY_ML` | 500 ml | Lượng nước bù vào kho khi nhận được gift |
| `AUTO_RESTOCK_DELAY_MS` | 45000 ms | Thời gian tự động nấu mới bình nước khi cạn |
| `MAX_QUEUE_TOTAL` | 80 đơn | Sức chứa tối đa của toàn bộ hàng chờ |
| `MAX_GUEST_SLOTS` | 24 khách | Số lượng nhân vật Chibi tối đa đứng trên sàn |
| `DANCE_MAX_DURATION_MS` | 7500 ms | Giới hạn trần thời gian nhảy Bartender liên tục |
| `SPEECH_TTL_MS` | 3200 ms | Thời gian hiển thị bong bóng thoại của Bartender |
| `GUEST_BUBBLE_TTL_MS` | 3800 ms | Thời gian hiển thị bong bóng chat của khách |
