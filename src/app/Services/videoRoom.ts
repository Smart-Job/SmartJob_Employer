// Dựng địa chỉ phòng họp trực tuyến từ giấy vào phòng mà backend cấp.
//
// Backend trả mã phòng và token của VideoSDK nhưng không trả địa chỉ trang, vì
// trang là của VideoSDK chứ không phải của mình. Không cần cài gói nào: mở
// thẳng trang dựng sẵn của họ kèm tham số.
//
// Bản này khác bản bên web ứng viên ở quyền trong phòng: nhà tuyển dụng là CHỦ
// buổi phỏng vấn nên được kết thúc buổi và bật tắt ghi hình, ứng viên thì không.

import {JoinRoom} from '../Models/interview';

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

/**
 * `backUrl` là địa chỉ tuyệt đối để quay về sau khi rời phòng.
 *
 * `fallbackName` là tên dùng khi giấy vào phòng không kèm tên — xem chú thích
 * trong thân hàm, tên KHÔNG BAO GIỜ được để trống.
 *
 * `participantId` do backend cấp PHẢI được gửi đi: máy chủ phòng họp báo về
 * backend ai vào ai ra theo mã này, thiếu nó thì VideoSDK tự sinh một mã lạ và
 * backend không ghép được số phút có mặt vào đúng người — nhật ký cuộc gọi ở
 * màn chi tiết sẽ trống.
 */
export function roomUrl(room: JoinRoom, backUrl: string, language: string, fallbackName: string): string {
  const query = new URLSearchParams();
  query.set('token', room.token);
  query.set('meetingId', room.roomId);
  if (room.participantId) {
    query.set('participantId', room.participantId);
  }

  // Tên BẮT BUỘC, không được rỗng và không được bỏ tham số.
  //
  // Màn thử thiết bị có ô nhập tên nên khi nó hiện thì thiếu tên không chết
  // ngay — người dùng tự gõ vào. Nhưng tắt màn đó đi (joinScreenEnabled=false)
  // thì không còn chỗ nào gõ: VideoSDK vào thẳng phòng với tên rỗng và gãy ở
  // bước bắt tay, báo 4001. Nên ở đây luôn đặt tham số, và tên lấy theo thứ tự
  // giảm dần độ chính xác: tên backend cấp → tên người đang đăng nhập → một
  // nhãn chung chung. Một cái tên chung chung vẫn vào họp được; rỗng thì không.
  query.set('name', (room.displayName ?? '').trim() || fallbackName.trim() || 'SmartJob');

  // Bật sẵn mic và camera, nhưng joinScreenEnabled giữ lại màn thử thiết bị
  // trước khi vào — đây là buổi phỏng vấn, không ai muốn lọt vào phòng khi chưa
  // kịp nhìn mình trong khung hình.
  query.set('joinScreenEnabled', 'true');
  query.set('micEnabled', 'true');
  query.set('webcamEnabled', 'true');

  // Chia sẻ màn hình để ứng viên trình bày bài làm; chat để gửi đường dẫn.
  query.set('screenShareEnabled', 'true');
  query.set('chatEnabled', 'true');

  // Chủ buổi: được kết thúc buổi cho cả phòng và bật tắt ghi hình.
  query.set('participantCanEndMeeting', 'true');
  query.set('participantCanToggleRecording', 'true');

  // Lỡ tay đóng tab thì còn quay lại được — khác ứng viên, người phỏng vấn
  // thường ra vào vài lần trong một buổi.
  query.set('leftScreenRejoinButtonEnabled', 'true');

  query.set('redirectOnLeave', backUrl);
  query.set('language', language);

  // Tự vá lại gạch chéo cuối nếu ai đó sửa hằng số ở trên mà quên. Cả URL phụ
  // thuộc vào một ký tự, và mất nó thì hỏng ở tận trang của người khác — không
  // để chuyện đó tuỳ vào việc có đọc chú thích hay không.
  const base = VIDEO_ROOM_URL.endsWith('/') ? VIDEO_ROOM_URL : VIDEO_ROOM_URL + '/';
  return base + '?' + query.toString();
}
