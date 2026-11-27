// Hằng số dùng chung toàn ứng dụng.
//
// PHẢI nằm riêng khỏi app.config.ts. app.config.ts import app.routes, mà
// app.routes import các component, mà component lại import service — nên nếu
// hằng số đặt trong app.config thì service import về sẽ đóng thành vòng.
// Giữ file này KHÔNG import gì từ trong dự án. Dockerfile thay dòng API_URL
// lúc build.

export const API_URL = 'https://api.phhjob.click/api/v1/';

export const SUPPORTED_LANGUAGES = ['vi', 'en'] as const;
export const DEFAULT_LANGUAGE = 'vi';

/**
 * Trang phòng họp dựng sẵn của VideoSDK.
 *
 * Ghim đúng số hiệu bản, giống bên web ứng viên: hai bên phải vào cùng một bản
 * thì hành vi trong phòng mới giống nhau, và bản mới của họ đổi tham số thì
 * phòng không tự hỏng dưới chân mình.
 *
 * DẤU GẠCH CHÉO CUỐI LÀ BẮT BUỘC. Thiếu nó thì máy chủ của VideoSDK trả 302 về
 * đúng địa chỉ có gạch chéo, mà `Location` của cú chuyển hướng ấy KHÔNG mang
 * theo query:
 *
 *   GET /rtc-js-prebuilt/0.3.43?token=...&meetingId=...
 *   302  Location: /rtc-js-prebuilt/0.3.43/        <- sạch trơn
 *
 * Trình duyệt đi tiếp và vào trang phòng họp với không một tham số nào — không
 * token, không mã phòng, không tên — nên SDK gãy ngay lúc dựng phòng. Lỗi trông
 * giống y như thiếu tên, nhưng thật ra cả URL đã bị tước trắng.
 */
export const VIDEO_ROOM_URL = 'https://embed.videosdk.live/rtc-js-prebuilt/0.3.43/';
