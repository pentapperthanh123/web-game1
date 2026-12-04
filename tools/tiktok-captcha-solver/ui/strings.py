"""All user-facing UI text (Vietnamese) in one place."""

from __future__ import annotations

WINDOW_TITLE = "TikTok Captcha Solver — Studio Web & LIVE Studio"

SECTION_SETTINGS = "⚙️ Cấu hình"
SECTION_STATS = "📊 Thống kê"
SECTION_LOG = "📜 Nhật ký"
SECTION_PREVIEW = "🖼️ Captcha gần nhất"

BUTTON_START = "▶ Bắt đầu tự động"
BUTTON_STOP = "■ Dừng"
BUTTON_RUN_ONCE = "Quét 1 lần"
BUTTON_TEST_IMAGE = "Thử trên ảnh..."
BUTTON_LAUNCH_CHROME = "Mở Chrome (CDP)"
BUTTON_SAVE = "💾 Lưu cấu hình"
BUTTON_OPEN_DEBUG = "Mở thư mục debug"
BUTTON_SIMULATOR = "🧪 Giả lập Captcha"
BUTTON_PICK_ROI = "Chọn vùng (ROI)"
BUTTON_CLEAR_ROI = "Xoá ROI"

LABEL_ROI = "Vùng quét (Desktop)"
ROI_NOT_SET = "Tự động (cả cửa sổ)"
PREVIEW_EMPTY = "Chưa có captcha"

STATS_HEADER_TYPE = "Loại"
STATS_HEADER_SOLVED = "Qua"
STATS_HEADER_FAILED = "Trượt"
STATS_HEADER_ATTEMPTS = "Lượt"

ROI_PICKER_HINT = "Kéo chuột quanh hộp thoại captcha — Esc để huỷ"

LOG_SAVED = "Đã lưu cấu hình vào config.local.json"
LOG_STOPPED = "Đã dừng"
LOG_AUTOSTART = "Tự bắt đầu giải captcha (bật trong cấu hình)"
LOG_ALREADY_RUNNING = "Đang chạy — bấm Dừng trước"
LOG_ROI_SET = "Đã đặt ROI: {roi}"
LOG_ROI_CLEARED = "Đã xoá ROI, quay về tự dò cả cửa sổ"
LOG_CHROME_LAUNCHED = "Đã mở trình duyệt với CDP. Đăng nhập TikTok Studio rồi bấm Bắt đầu (chế độ web)"
LOG_INVALID_SETTING = "Giá trị không hợp lệ ở '{label}': {value}"
LOG_WORKER_CRASHED = "Lỗi: {error}"
LOG_TEST_IMAGE_START = "Phân tích ảnh: {name}"
TEST_IMAGE_DIALOG_TITLE = "Chọn ảnh chụp captcha"
TEST_IMAGE_FILE_TYPES = (("Ảnh", "*.png *.jpg *.jpeg *.bmp *.webp"),)

FIELD_MODE = "Chế độ"
FIELD_WINDOW_KEYWORD = "Tên cửa sổ chứa"
FIELD_CDP_URL = "CDP URL (web)"
FIELD_FORCE_TYPE = "Ép loại captcha"
FIELD_SCAN_INTERVAL = "Chu kỳ quét (giây)"
FIELD_VERIFY_DELAY = "Chờ kiểm tra (giây)"
FIELD_MAX_RETRIES = "Số lần thử"
FIELD_COOLDOWN = "Nghỉ khi bỏ cuộc (giây)"
FIELD_SLIDE_RATIO = "Hệ số kéo slide"
FIELD_SPEED = "Tốc độ chuột"
FIELD_DRY_RUN = "Dry-run (không di chuột)"
FIELD_SAVE_DEBUG = "Lưu ảnh debug"
FIELD_SOUND = "Kêu bíp khi bỏ cuộc"
FIELD_ROTATE_LOCAL = "Rotate local (thử nghiệm)"
FIELD_ACTIVATE_WINDOW = "Focus cửa sổ khi giải"
FIELD_AUTOSTART = "Tự giải khi mở app"
FIELD_TIKTOK_SERVER = "Server game (Node)"
FIELD_TIKTOK_AUTO_CONNECT = "Tự kết nối TikTok"

# ---- TikTok LIVE connection panel
SECTION_TIKTOK = "🔗 KẾT NỐI TIKTOK LIVE"
TIKTOK_USERNAME_LABEL = "TikTok username / link"
TIKTOK_USERNAME_PLACEHOLDER = "@username hoặc link livestream"
BUTTON_TIKTOK_CHECK = "Kiểm tra"
BUTTON_TIKTOK_CONNECT = "▶ Kết nối"
BUTTON_TIKTOK_DISCONNECT = "■ Ngắt"
TIKTOK_STATE_LABELS = {
    "CONNECTED": "Đã kết nối @{username}",
    "CONNECTING": "Đang kết nối @{username}...",
    "RECONNECTING": "Đang kết nối lại @{username}...",
    "DISCONNECTED": "Chưa kết nối",
    "ERROR": "Lỗi kết nối",
    "SERVER_OFFLINE": "Server game chưa chạy (pnpm dev:server)",
}
TIKTOK_STATE_CHANGED = "TikTok: {label}"
TIKTOK_NEED_USERNAME = "Nhập TikTok username trước khi kết nối"
TIKTOK_CONNECT_SENT = "Đã gửi lệnh kết nối @{username} — server tự chờ nếu kênh chưa lên LIVE"
TIKTOK_AUTO_CONNECT = "Tự kết nối TikTok @{username}..."
TIKTOK_DISCONNECT_SENT = "Đã ngắt kết nối TikTok LIVE"
TIKTOK_CHECK_RESULT = "[{status}] {message} ({latency} ms)"
TIKTOK_LINK_ERROR = "⚠️ {error}"

# ---- Provider pool (AI/LLM Vision + captcha services, many keys each)
BUTTON_MANAGE_PROVIDERS = "🔑 Provider & Keys..."
PROVIDER_SUMMARY = "{active}/{total} provider bật · {keys} key"
PROVIDER_SUMMARY_NONE = "Chưa có provider — chỉ giải local"
LOG_PROVIDERS_SAVED = "Đã lưu {count} provider vào config.local.json"

PROVIDER_DIALOG_TITLE = "Quản lý Provider & API Keys"
PROVIDER_LIST_TITLE = "Provider (thứ tự = ưu tiên)"
PROVIDER_LIST_ITEM = "{state} P{priority} · {name} ({keys} key)"
PROVIDER_STATE_ON = "●"
PROVIDER_STATE_OFF = "○"
PROVIDER_EMPTY_HINT = "Bấm “+ Thêm” để tạo provider đầu tiên"
BUTTON_PROVIDER_ADD = "+ Thêm"
BUTTON_PROVIDER_REMOVE = "Xoá"
BUTTON_PROVIDER_CHECK = "Kiểm tra keys"
BUTTON_PROVIDER_SAVE = "💾 Lưu & đóng"
BUTTON_PROVIDER_CANCEL = "Huỷ"
FIELD_PROVIDER_NAME = "Tên hiển thị"
FIELD_PROVIDER_TYPE = "Loại"
FIELD_PROVIDER_BASE_URL = "Base URL"
FIELD_PROVIDER_MODEL = "Model"
FIELD_PROVIDER_PRIORITY = "Ưu tiên (nhỏ = trước)"
FIELD_PROVIDER_ENABLED = "Bật provider này"
FIELD_PROVIDER_KEYS = "API keys — mỗi dòng 1 key (xoay vòng, lỗi 429/402/401/timeout tự đổi key)"
PROVIDER_MODEL_UNUSED = "(không dùng cho loại này)"
PROVIDER_TYPE_HINTS = {
    "gemini": "Vision LLM · giải cả 4 loại · key tại aistudio.google.com",
    "openrouter": "Vision LLM · giải cả 4 loại · có model :free",
    "openai_compatible": "Vision LLM · URL tuỳ chỉnh (Qwen DashScope, vLLM, ...)",
    "sadcaptcha": "Dịch vụ TikTok captcha · cả 4 loại · chính xác nhất",
    "capsolver": "Dịch vụ captcha · slide + rotate (VisionEngine)",
    "2captcha": "Người giải · rotate + 3D + icon · chậm (10-30s)",
}
PROVIDER_CHECKING = "Đang kiểm tra {count} key của {name}..."
PROVIDER_CHECK_LINE = "{key}: {message}"
PROVIDER_CHECK_NO_KEYS = "Chưa có key nào để kiểm tra"
PROVIDER_INVALID_PRIORITY = "Ưu tiên phải là số nguyên: {value}"

# ---- Captcha Simulator
SIM_TYPE_LABEL = "Loại đề"
SIM_TYPE_AUTO = "Ngẫu nhiên (Auto)"
SIM_BUTTON_NEW = "↻ Đổi đề mới"
SIM_AUTO_NEXT = "Tự bung đề mới sau PASS ({seconds:.1f}s)"
SIM_TOPMOST = "Luôn trên cùng"
SIM_STATUS_NEW = "{label}: {hint}"
SIM_STATUS_RESULT = "{label}: {message}"
SIM_SCORE = "PASS {passed} · FAIL {failed}"
SIM_OVERLAY_PASS = "✔ PASS"
SIM_OVERLAY_NEXT = "Đề mới sau {seconds:.1f}s"
SIM_OVERLAY_MANUAL = "Bấm “Đổi đề mới” để làm tiếp"
SIM_LOG_RESULT = "🧪 Giả lập · {label}: {message}"
SIM_HINT_SLIDE = "kéo nút trượt để mảnh ghép khớp lỗ (±8px)"
SIM_HINT_ROTATE = "kéo nút trượt để xoay vòng trong cho khớp (±15°)"
SIM_HINT_OBJECT_3D = "click 2 vật thể cùng hình dạng rồi bấm Confirm"
SIM_HINT_ICON = "click 3 ký tự theo thứ tự trên đầu rồi bấm Confirm"
SIM_FOOTER_HINT = (
    "Thử kéo/click bằng tay, hoặc ở app chính bấm “Quét 1 lần” / “▶ Bắt đầu tự động”\n"
    "để tool tự phát hiện → giải → di chuột thật trên cửa sổ này."
)
LOG_SIM_OPENED = (
    "🧪 Đã mở Giả lập Captcha. Bấm “Quét 1 lần” hoặc “▶ Bắt đầu tự động”: tool sẽ tự phát hiện cửa sổ giả lập, "
    "giải bằng OpenCV / Provider Pool rồi kéo, click chuột thật. Đừng động vào chuột khi tool đang giải."
)
LOG_SIM_WARN_MODE = "⚠️ Đang ở chế độ web — đổi Chế độ = desktop để tool quét cửa sổ giả lập"
LOG_SIM_WARN_DRY_RUN = "⚠️ Dry-run đang bật — tool chỉ vẽ kế hoạch, không di chuột (tắt để giải thật)"
LOG_SIM_WARN_ROI = "⚠️ Đang đặt ROI — bấm “Xoá ROI” để tool tự tìm cửa sổ giả lập"
LOG_SIM_WARN_KEYWORD = "⚠️ “Tên cửa sổ chứa” = “{keyword}” không khớp tiêu đề giả lập “{title}”"
LOG_SIM_NO_PROVIDER = "ℹ️ Chưa có provider có key: Slide/Rotate giải bằng OpenCV, còn 3D/Icon cần Gemini/OpenRouter... (🔑 Provider & Keys)"
