---
title: Drink Bar — Thang quà theo giá TikTok và khớp hiệu ứng với nhạc
date: 2026-12-06
status: implemented (Phase 0.1 / 0.3 and live checks pending)
app: apps/drink-bar
project_type: WEB (canvas 2D game overlay, React + Vite)
---

# Plan: Quà càng lớn hiệu ứng càng lớn, và mọi hiệu ứng khớp nhịp nhạc

## 1. Tổng quan

Plan gồm 2 phần, làm theo thứ tự:

| Phần | Nội dung | Phase |
|---|---|---|
| **A. Khớp nhạc** | BPM và điểm bắt đầu nhạc đúng với file mp3; vòng lặp `super_spin` đúng ô nhịp; fade-out ở ô nhịp cuối; ếch cổ vũ tính theo beat | Phase 0–1 |
| **B. Thang quà** | 9 nấc theo giá quà TikTok phổ biến. Mỗi nấc từ 30 xu trở lên có stinger mp3 riêng. Phần thưởng lớn nằm ở spectacle (không chặn pha chế) | Phase 2–5 |

## 2. Hiện trạng (đã khảo sát code và đo file nhạc)

**Đường đi của một món quà:**
1. `coreReceiver.ts:741` tính `coinValue` cho mỗi tick quà.
2. `store.processGift` gọi `applyGiftToState` trong `shared/queue.ts`.
3. Hàm này xử lý combo (`GIFT_COMBO_RULES`), nâng ly (`resolveGiftTier`, 4 nấc 1/5/10/20), điệu nhảy (`resolveDanceStyleForGift`) và spectacle (`applyGiftSpectacle`, theo `GIFT_SPECTACLE_LADDER` 100/200/500).
4. Side effect `burstKind` là `topping` hoặc `signature`, `spectacle` gửi sang TTS, `sfxToPlay` là `dance_jingle`.

**Hiệu ứng không tăng theo giá trị quà:**
- Quà từ 20 xu trở lên đều là `SUPER`, và mọi quà từ 10 xu trở lên đều nhảy `super_spin` 18s.
- Ếch cổ vũ có 4 mức cố định (3,0 / 3,6 / 4,6 / 6,0s), không liên quan đến nhạc.
- Trên 500 xu không có gì mới, chỉ cộng thêm thời gian, tối đa 300s.
- Spectacle không có âm thanh riêng, chỉ có TTS.

**Đo nhạc bằng librosa** (hồi quy trên thời điểm beat, hop 128 @ 44,1 kHz; cần nghe lại để xác nhận ở Phase 0):

| Điệu nhảy | BPM catalog | BPM đo được | Beat đầu | File | Độ dài điệu nhảy hiện tại | Vấn đề |
|---|---|---|---|---|---|---|
| heart_sway | 120 | **143,9** (lệch ±9 ms, tin cậy cao) | 0,26s | 19,0s | 8,0s | **Vũ đạo chạy 120, nhạc chạy 144: lệch phách hoàn toàn** |
| hay_hay | 128 | (synth) | – | – | 7,5s | OK |
| lang_la | 120 | **130,1** | **10,18s** | 57,5s | 20,0s | Lệch BPM; 10s đầu là intro không có beat, điệu nhảy bắt đầu khi nhạc chưa vào |
| apt | 148 | 149,0 | 0,33s | 173s, bắt đầu 5,8s | 19,5s | 5,8s không rơi vào beat (rơi ở beat 13,6) |
| cuoi_ngua | 132 | 130,1 (lệch ±29 ms) | ~0s | 9,07s | 18,2s | File dài ≈ 20 beat @132,35 nên lặp 2 lần gần khớp. Giữ nguyên, chỉ chỉnh BPM theo độ dài vòng lặp |
| super_spin | 160 | 160,8 | ~0s | 10,03s | 18,0s | **File dài 26,7 beat nên vòng lặp nhảy giữa ô nhịp; lượt 2 lệch phách** |

`routineBeats` hiện tại (16 / 40 / 48) đều là bội của 4, nên điệu nhảy vốn đã kết thúc đúng ô nhịp. Chỉ cần sửa BPM, điểm bắt đầu và điểm lặp; không phải đổi `routineBeats` và `DANCE_CUES`.

**Giá quà TikTok** (theo bảng giá công khai; giá có thể khác theo vùng nên phải xác nhận ở Phase 0):

| Quà | Xu | Độ tin cậy |
|---|---|---|
| Rose, TikTok, GG, Ice Cream Cone | 1 | Chắc chắn |
| Finger Heart | 5 | Chắc chắn |
| Doughnut | 30 | Chắc chắn |
| Hand Hearts | 100 (có nguồn ghi 10) | Cần xác nhận |
| Corgi | 299 | Một nguồn |
| Money Gun | 500 | Một nguồn |
| Galaxy | 1.000 | Chắc chắn |
| Lion | 29.999 | Chắc chắn |

Nguồn: [ThePricer](https://www.thepricer.org/how-much-is-a-rose-on-tiktok/), [Otto](https://joinotto.com/blog/tiktok-gifts-value/), [Growthscribe](https://growthscribe.com/tiktok-live-gifts/), [Captions](https://captions.ai/blog/tiktok-gifts).

## 3. Thang quà đề xuất

Thang tính theo **tổng xu của một combo**, giống `GIFT_SPECTACLE_LADDER` hiện tại. Mốc được đặt đúng giá quà, nên tặng một quà mốc là đạt nấc đó ngay; combo nhiều quà rẻ cũng đạt khi đủ xu.

| Nấc | Xu tối thiểu | Quà mốc | Điệu nhảy | Ếch cổ vũ | Hạt | Stinger mp3 | Spectacle |
|---|---|---|---|---|---|---|---|
| R1 | 1 | Rose, TikTok, GG, Ice Cream | theo tên quà (giữ nguyên) | 8 beat | topping ×1 | – (nhạc nhảy) | – |
| R2 | 5 | Finger Heart | `cuoi_ngua` | 8 beat | topping ×1 | – | – |
| R3 | 10 | quà 10 xu | `super_spin` | 12 beat | signature ×1 | – | – |
| R4 | 30 | Doughnut | theo nhóm giá | 16 beat | signature ×1,5 | `stinger-sparkle` (~2s) | – |
| R5 | 99 | Hand Hearts / quà 99 xu | theo nhóm giá | 16 beat + mắt sao | signature ×2 | `stinger-golden` (~3s) | GOLDEN_HOUR 60s |
| R6 | 199 | quà 199 xu, Corgi | theo nhóm giá | 16 beat | signature ×2 + confetti | `stinger-party` (~4s) | SHOP_PARTY 120s |
| R7 | 500 | Money Gun | theo nhóm giá | 16 beat | như R6 | `stinger-crown` (~5s) | HONORARY_OWNER 120s, biển tên 30 phút |
| R8 | 1.000 | Galaxy | **nhảy 2 lượt** | 24 beat | như R6 | `stinger-galaxy` (~6s) | **STAR_NIGHT** 180s (mới) |
| R9 | 29.999 | Lion | nhảy 2 lượt | 24 beat | như R6 | `stinger-legend` (~8s) | **LEGEND** 300s (mới) |

- **STAR_NIGHT** = HONORARY_OWNER + bầu trời đêm có sao và pháo hoa nhẹ ở cửa sổ quán + banner tím.
- **LEGEND** = STAR_NIGHT + viền vàng toàn sân khấu + banner riêng + biển tên 60 phút.
- `GiftTier` (4 nấc, dùng cho nâng ly, topping, VIP) **giữ nguyên**. Thang mới là một khái niệm riêng (`GiftRewardRank`) nên không đụng đến logic ly.

## 4. Quyết định cần chốt (plan đi theo mặc định bên dưới)

| # | Câu hỏi | Mặc định trong plan | Nếu chọn khác |
|---|---|---|---|
| Q1 | heart_sway: nhạc 144 BPM mà vũ đạo chạy 120 | **Đổi `bpm` thành 144.** Điệu nhảy ngắn lại còn 6,7s và động tác nhanh hơn 20%. Xem lại bằng mắt ở Phase 1 | Giữ 120 và phát nhạc chậm lại (`playbackRate` 0,83): giọng bị trầm |
| Q2 | Ngưỡng spectacle 100/200 | **Hạ thành 99/199** để quà giá 99 và 199 xu đạt nấc | Giữ 100/200: quà 99 xu không có Golden Hour |
| Q3 | Nhảy 2 lượt cho quà lớn | **Chỉ R8 trở lên** và chỉ khi tick đầu tiên đã đủ xu (Galaxy, Lion đến trong một tick). Tổng tối đa 40s. Combo vượt nấc giữa lúc đang nhảy **không** kéo dài điệu nhảy, phần thưởng đi vào spectacle | Kéo dài giữa chừng: phải lên lịch lại nhạc đang phát, phức tạp hơn nhiều |
| Q4 | Nguồn stinger | **Pixabay** (miễn phí, không bắt buộc ghi công) hoặc Kevin MacLeod (CC BY). Ghi vào `CREDITS.md` | Người dùng tự cung cấp file |
| Q5 | Thiếu file stinger | **Rơi về synth** (`playSignatureFanfare`) như cách điệu nhảy rơi về synth hiện nay | Im lặng |

## 5. Tiêu chí thành công

- [ ] Mỗi điệu nhảy có mp3 bắt đầu đúng downbeat, không có intro im lặng, và vũ đạo khớp phách suốt bài, kể cả lượt 2 của `super_spin`.
- [ ] Nhạc nhảy fade-out trong beat cuối của ô nhịp cuối, không bị cắt giữa nốt.
- [ ] Thời gian ếch cổ vũ là bội số beat của nhạc đang phát (hoặc 120 BPM khi không có nhạc nhảy).
- [ ] Rose → R1, Doughnut → R4, Hand Hearts → R5, Money Gun → R7, Galaxy → R8 (nhảy 2 lượt + STAR_NIGHT), Lion → R9. Rose ×30 trong một combo → R4.
- [ ] Mỗi lần lên nấc (R4+) phát đúng một stinger. Banner spectacle bật lên đúng điểm nhấn (`hitMs`) của stinger. TTS cảm ơn bắt đầu sau khi stinger kết thúc, không chồng lên.
- [ ] Bão quà: stinger chỉ phát khi nấc tăng. Lặp lại cùng nấc chỉ phát `stinger-sparkle`, tối đa một lần mỗi 3s. Hàng chờ nhảy vẫn tối đa 3.
- [ ] Spectacle không làm dừng pha chế. Chỉ nhảy 2 lượt (R8+) mới dừng pha chế, tối đa 40s.
- [ ] Bể hạt vẫn ≤ 60. Hạt mới bị bỏ khi đầy, không cắt hạt đang bay.
- [ ] Mọi chữ mới có cả VI và EN trong `shared/i18n.ts`. Admin có nút test cho đủ 9 nấc.
- [ ] `npx tsc --noEmit -p .` sạch ở `apps/drink-bar/client` và `apps/drink-bar/admin`; `npx vite build` ở client chạy được.

## 6. Phân rã task

### Phase 0: Xác nhận dữ liệu (chưa sửa code chạy)
| # | Task | Agent | File | Đầu ra |
|---|---|---|---|---|
| 0.1 | Lấy catalog quà thật trong một buổi live (server đã có `admin:gift-catalog-fetch`), ghi giá 9 quà mốc vào phụ lục của plan này. Nếu giá khác thì sửa bảng ở mục 3 | explorer-agent | `server/src/services/giftCatalogService.ts` (chỉ đọc) | Bảng giá đã xác nhận |
| 0.2 | Viết script đo nhạc: in BPM, beat đầu, downbeat ô nhịp 1, độ dài file và điểm nhấn của stinger. Lưu kết quả để dùng lại khi thay nhạc | game-developer | `apps/drink-bar/scripts/analyze-audio.py` (mới; chạy với `PYTHONUTF8=1 python -I`) | Bảng số liệu như mục 2 |
| 0.3 | Nghe từng bài với click track ở BPM đo được để xác nhận BPM và downbeat, nhất là heart_sway (Q1) và lang_la | game-developer | – | BPM và downbeat đã chốt |

### Phase 1: Khớp nhạc điệu nhảy (Phần A)
| # | Task | Agent | File |
|---|---|---|---|
| 1.1 | Thêm vào `DanceCatalogEntry` hai trường tùy chọn: `loopStartSec` và `loopEndSec` (vòng lặp đúng ô nhịp, không phải cắt file mp3) | game-developer | `shared/danceCatalog.ts` |
| 1.2 | Cập nhật catalog: heart_sway `bpm` 144; lang_la `bpm` 130, `musicStartSec` bằng downbeat sau intro (khoảng 10,18s); apt `bpm` 149, `musicStartSec` bằng downbeat gần 5,8s nhất (khoảng 5,16 hoặc 6,77s); cuoi_ngua `bpm` khớp độ dài vòng lặp 20 beat (khoảng 132,35); super_spin `loopEndSec` = beat đầu + 24 beat (khoảng 8,96s) | game-developer | `shared/danceCatalog.ts` |
| 1.3 | `scheduleCustomDanceTrack`: dùng `loopStartSec`/`loopEndSec` khi có. Fade-out kéo dài đúng 1 beat (`60/bpm`) ở cuối, thay cho 0,45s cố định | game-developer | `shared/soundEngine.ts` |
| 1.4 | Kiểm tra vũ đạo lấy pha theo `getDanceAudioCurrentTimeSec × bpm`, để đổi BPM thì vũ đạo tự đổi theo. Nếu chỗ nào tính theo ms cố định thì đổi sang beat | game-developer | `client/src/engine/drawBartender.ts` |
| 1.5 | Ếch cổ vũ theo beat: thay `FROG_MASCOT.CHEER.DURATION_MS` bằng `CHEER.BEATS` theo nấc, cộng thêm `REFERENCE_BPM: 120`. Lúc tặng quà, tính `giftCheerDurationMs` từ BPM của điệu nhảy đang phát và lưu vào state (state được đồng bộ snapshot nên OBS và admin thấy giống nhau). `frogMascotState` đọc giá trị đó | game-developer | `shared/config.ts`, `shared/queue.ts`, `shared/types.ts`, `client/src/engine/frogMascotState.ts` |

**Checkpoint 1:** dùng Admin cho chạy từng điệu nhảy, nghe và xem đủ một lượt (super_spin xem 2 vòng). Chưa qua checkpoint này thì chưa sang Phase 2.

### Phase 2: Mô hình thang quà (Phần B: logic)
| # | Task | Agent | File |
|---|---|---|---|
| 2.1 | Thêm `GIFT_REWARD_LADDER` (9 nấc: `minCoins`, `anchorGifts` để hiển thị, `cheerBeats`, `particleScale`, `stingerId?`, `spectacleKind?`, `danceRepeats`) và `GIFT_DANCE_REPEAT_MAX_MS: 40_000`. Gộp `GIFT_SPECTACLE_LADDER` vào thang mới: một nguồn duy nhất, có thêm STAR_NIGHT 180s và LEGEND 300s | game-developer | `shared/config.ts` |
| 2.2 | Thêm `GiftRewardRank` (1–9) và `GiftSpectacleKind` thêm `STAR_NIGHT`, `LEGEND`. Thêm `resolveGiftRewardRank(coins)` | game-developer | `shared/types.ts`, `shared/toppings.ts` (cạnh `resolveGiftTier`) |
| 2.3 | `applyGiftSpectacle`: xếp hạng theo thang mới. Biển tên của LEGEND kéo dài 60 phút. Khi nấc tăng thì side effect trả thêm `stinger: { id, rank }` | game-developer | `shared/queue.ts` |
| 2.4 | Nhảy 2 lượt: trong `applyGiftToStateCore`, nếu tick đầu ≥ R8 và 2 × độ dài điệu nhảy ≤ 40s thì `danceDurationMs = 2 × routine` (áp dụng cho cả điệu nhảy đang chờ trong hàng). `GAMEPLAY_LIMITS.DANCE_MAX_DURATION_MS` (30s) vẫn chỉ giới hạn một lượt | game-developer | `shared/queue.ts` |
| 2.5 | Chống bão: chỉ phát stinger khi nấc tăng; cùng nấc thì phát `sparkle` có throttle 3s (`GIFT_STINGER_RULES.SAME_RANK_THROTTLE_MS`) | game-developer | `shared/config.ts`, `shared/queue.ts` |

### Phase 3: Stinger âm thanh (Phần B: audio)
| # | Task | Agent | File |
|---|---|---|---|
| 3.1 | Chọn và cắt 6 stinger mp3: sparkle, golden, party, crown, galaxy, legend. Độ dài lần lượt khoảng 2/3/4/5/6/8s. Chuẩn hóa âm lượng (-14 LUFS), có fade-out sẵn. Ghi công vào `CREDITS.md` | game-developer | `shared/audio/stinger-*.mp3`, `admin/public/audio/CREDITS.md` |
| 3.2 | Thêm `GIFT_STINGERS` (`file`, `durationMs`, `hitMs`, `gain`), nạp bằng `new URL(..., import.meta.url)` như mp3 điệu nhảy. `durationMs` và `hitMs` lấy từ script 0.2, không đoán | game-developer | `shared/config.ts` hoặc `shared/giftStingers.ts` (mới) |
| 3.3 | `soundEngine.playStinger(id)`: nạp buffer cùng lúc với mp3 điệu nhảy; phát qua music bus; trong lúc phát, nhạc nhảy và BGM giảm còn khoảng 40% rồi trả lại; thiếu file thì dùng synth fanfare. Ghi nhận stinger cho đến khi xong để TTS biết chờ | game-developer | `shared/soundEngine.ts`, `client/src/services/audioManager.ts` |
| 3.4 | Nối side effect `stinger` trong store: phát stinger, rồi `enqueueGiftSpectacle` với độ trễ bằng `durationMs - 300ms` | game-developer | `client/src/store/drinkBarStore.ts`, `client/src/services/ttsEngine.ts` |

### Phase 4: Hình ảnh (Phần B: visual)
| # | Task | Agent | File |
|---|---|---|---|
| 4.1 | `emitBurst` nhận thêm `scale` (số hạt × scale). Khi bể đầy thì bỏ hạt mới, không cắt hạt đang bay | game-developer | `client/src/engine/particlePool.ts`, `client/src/store/drinkBarStore.ts` |
| 4.2 | Banner: thêm STAR_NIGHT và LEGEND vào `SPECTACLE_LOOK`; khi có stinger, hiệu ứng `animate-spectacle-pop` bắt đầu ở `hitMs` | frontend-specialist | `client/src/components/GiftSpectacleBanner.tsx` |
| 4.3 | Lớp STAR_NIGHT (sao và pháo hoa ở cửa sổ quán) và viền vàng LEGEND. Gradient và hình tĩnh vẽ sẵn một lần; mỗi khung hình chỉ đổi opacity và transform; dùng `FADE_MS` có sẵn | game-developer | `client/src/engine/drawGiftSpectacle.ts`, `client/src/engine/drawBarScene.ts` |
| 4.4 | Ếch: mắt sao từ R5 trở lên (thay cho `isBigCheerTier`) | game-developer | `client/src/engine/drawFrogMascot.ts` |

### Phase 5: Admin, i18n, TTS
| # | Task | Agent | File |
|---|---|---|---|
| 5.1 | Chữ VI/EN: `spectacleStarNight`, `spectacleLegend`, câu TTS cho 2 nấc mới, nhãn 9 nấc trên Admin | frontend-specialist | `shared/i18n.ts`, `client/src/services/ttsEngine.ts` |
| 5.2 | Admin: nút "Test nấc R1…R9" (giả lập quà mốc với đúng số xu, kể cả combo Rose ×30), và nút nghe thử từng stinger | frontend-specialist | `admin/src/components/AutoBotBarPanel.tsx`, `admin/src/services/adminBridge.ts` |
| 5.3 | Bảng quà trên sân khấu (nếu đang liệt kê quà → điệu nhảy): thêm dòng quà mốc R4/R5/R7/R8 nếu còn chỗ ở khung 480×860 | frontend-specialist | `client/src/components/LeftCtaGuidePanel.tsx` |

## 7. Rủi ro

| Rủi ro | Giảm thiểu |
|---|---|
| BPM đo bằng máy sai (nhạc có đoạn đổi nhịp, hoặc đo ra gấp đôi/một nửa) | Phase 0.3 nghe lại với click track trước khi sửa catalog |
| heart_sway ở 144 BPM trông quá vội | Q1: xem bằng mắt ở checkpoint 1; nếu không ổn thì dùng phương án `playbackRate` |
| Giá quà khác theo vùng | Phase 0.1 lấy từ catalog live; ngưỡng là config, sửa không cần code |
| Stinger, nhạc nhảy và TTS chồng nhau | Stinger giảm âm nhạc nhảy; TTS chờ stinger xong; chỉ phát stinger khi lên nấc |
| Nhảy 2 lượt làm quán đứng lâu | Chỉ ≥ 1.000 xu, tối đa 40s; turbo của spectacle bù lại thời gian pha |
| Đồng bộ OBS và admin preview | `giftCheerDurationMs` và kết quả chọn nấc nằm trong state đồng bộ; không tính lại ở client |

## Phase X: Kiểm tra cuối

- [ ] `cd apps/drink-bar/client && npx tsc --noEmit -p .` sạch
- [ ] `cd apps/drink-bar/admin && npx tsc --noEmit -p .` sạch
- [ ] `cd apps/drink-bar/client && npx vite build` thành công
- [ ] Chạy `scripts/analyze-audio.py`: `durationMs` và `hitMs` trong config khớp file (sai lệch ≤ 20 ms)
- [ ] Admin: chạy 5 điệu nhảy có mp3, nghe và xem đủ lượt; super_spin xem 2 vòng; không lệch phách, không click ở chỗ lặp
- [ ] Admin: test R1→R9 lần lượt, kiểm tra stinger, banner tại `hitMs`, TTS sau stinger, ếch, hạt, spectacle
- [ ] Bão quà: 20 Rose liên tiếp từ 5 người và một Galaxy giữa chừng. Hàng chờ nhảy ≤ 3, stinger không phát dồn, FPS ổn định ở 480×860
- [ ] Hai cửa sổ (OBS và admin preview) thấy cùng nấc, cùng thời gian ếch
- [ ] Tắt nhạc (`musicEnabled=false`) thì stinger cũng tắt; thiếu file stinger thì dùng synth fanfare
- [ ] Mọi chữ mới có VI và EN; không có chuỗi hard-code ngoài `shared/i18n.ts`

## Phụ lục: Kết quả triển khai (2026-12-06)

**Đã làm:** Phase 0.2, 1, 2, 3, 4.1–4.3, 5.1–5.2. Client và admin typecheck sạch, `vite build` chạy được. Giả lập 9 quà mốc và combo 30 Rose qua `applyGiftToState` cho kết quả đúng bảng ở mục 3 (Galaxy/Lion nhảy 2 lượt = 35,8s).

**Khác với plan:**
- **Stinger tự tổng hợp** bằng `scripts/render-stingers.mjs` (cách làm giống `render-sfx.mjs`), không lấy từ Pixabay. Không cần ghi công; đã ghi chú trong `CREDITS.md`. Chuẩn hóa loudness 2 lượt (gain cố định), đo được khoảng -16 LUFS vì giới hạn true peak.
- **Điểm nhấn đo được** (`analyze-audio.py --stingers`): sparkle 287, golden 807, party 1112, crown 1207, galaxy 1802, legend 2206 ms.
- **cuoi_ngua** giữ vòng lặp cả file (20 beat), BPM 132,35, bắt đầu ở 0,053s.
- **4.4 (mắt sao từ R5)** không cần sửa: mọi quà ≥ 20 xu đã là tier SUPER nên đã có mắt sao.
- **5.3 (bảng quà trên sân khấu)** chưa làm.
- **Nút Admin** "Giờ vàng / Tiệc / Chủ quán" cũ được thay bằng 9 nút R1–R9, nút combo 30 Rose và 6 nút nghe thử stinger.

**Còn phải làm bằng tay:**
- 0.1: lấy giá thật của Hand Hearts, Sunglasses, Corgi, Money Gun từ catalog lúc live.
- 0.3 và checkpoint 1: nghe và xem lại 5 điệu nhảy, nhất là heart_sway ở 144 BPM, lang_la bắt đầu ở 10,18s, apt ở 5,962s.
- Nghe thử 6 stinger. Kiểm tra trên OBS rằng banner bật đúng điểm nhấn và TTS chờ stinger xong.
