// Mô hình hộp thư thông báo trong ứng dụng, theo nhóm lệnh /notifications.
//
// Thông báo LUÔN được backend lưu, kể cả lúc người nhận không mở trang. Đang mở
// thì nhận thêm một event SSE ngay tức thì — nên dòng realtime chỉ là đường đi
// nhanh, không phải nguồn duy nhất: mất kết nối thì mở lại trang vẫn thấy đủ.
//
// Tiêu đề và nội dung do backend dựng sẵn theo ngôn ngữ của người nhận lúc tạo,
// giống email. FE KHÔNG dịch lại — dịch lại là nói khác email đã gửi đi.

export type NotificationTargetType = 'APPLICATION' | 'INTERVIEW' | 'SUBSCRIPTION' | 'POST';

/**
 * Cả hệ thống có hai mươi ba loại; một ứng dụng chỉ nhận phần của mình, nhưng
 * hợp đồng của API là cả danh sách nên giữ nguyên ở đây.
 *
 * Ba loại OFFER_* đều có targetType = APPLICATION và targetId là mã đơn, nên
 * bảng điều hướng theo targetType đã lo được chúng mà không cần thêm gì.
 */
export type NotificationType =
  | 'APPLICATION_SUBMITTED'
  | 'APPLICATION_NEW_CANDIDATE'
  | 'APPLICATION_STATUS_CHANGED'
  | 'APPLICATION_WITHDRAWN'
  | 'INTERVIEW_INVITED'
  | 'INTERVIEW_RESCHEDULED'
  | 'INTERVIEW_UPDATED'
  | 'INTERVIEW_RESCHEDULE_ACCEPTED'
  | 'INTERVIEW_RESCHEDULE_REJECTED'
  | 'INTERVIEW_CANCELLED'
  | 'INTERVIEW_CONFIRMED'
  | 'INTERVIEW_DECLINED'
  | 'INTERVIEW_RESCHEDULE_REQUESTED'
  | 'INTERVIEW_REMINDER'
  | 'OFFER_SENT'
  | 'OFFER_ACCEPTED'
  | 'OFFER_DECLINED'
  | 'SUBSCRIPTION_ACTIVATED'
  | 'SUBSCRIPTION_EXPIRING'
  | 'SUBSCRIPTION_EXPIRED'
  | 'CALL_MINUTES_SHORTFALL'
  | 'POST_EXPIRING'
  | 'FEATURED_ENDED';

export interface NotificationItem {
  id: number;
  type: NotificationType;
  targetType: NotificationTargetType;
  /** Null ở loại không trỏ vào một bản ghi cụ thể, ví dụ CALL_MINUTES_SHORTFALL. */
  targetId: number | null;
  title: string;
  content: string;
  /**
   * Địa chỉ tuyệt đối, cùng đường với email. Không dùng để điều hướng trong
   * ứng dụng: nó trỏ sang tên miền của web ứng viên hoặc web nhà tuyển dụng,
   * mà đi bằng nó là nạp lại cả trang. Đi bằng targetType + targetId.
   */
  link: string;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

/** Thân của POST notifications/search. */
export interface NotificationFilter {
  page: number;
  size: number;
  unreadOnly?: boolean;
  targetType?: NotificationTargetType;
}

/**
 * Dữ liệu của ba event SSE. `connected` và `unread-count` chỉ có unreadCount;
 * `notification` có thêm thông báo mới.
 */
export interface NotificationEvent {
  notification?: NotificationItem;
  unreadCount: number;
}
