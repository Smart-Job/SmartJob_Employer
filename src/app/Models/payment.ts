// Đơn thanh toán — employer/payments/*, và hai thứ đi kèm gói dịch vụ: kết quả
// đẩy tin nổi bật và lỗi hết hạn mức.
//
// Luồng: báo giá → tạo đơn → nhảy sang trang VNPay → VNPay gọi IPN cho backend
// (server ↔ server) rồi chuyển trình duyệt về /payment/result?code=... → trang
// đó gọi lặp GET đơn cho tới khi có kết quả.
//
// TIN TRẠNG THÁI TỪ SERVER, không tin tham số trên URL. Return URL của VNPay là
// thứ khách hàng nhìn thấy và sửa được; cái quyết định là bản ghi đơn ở backend.

/**
 * PENDING  chờ thanh toán, hoặc đã trả nhưng chờ VNPay xác nhận
 * SUCCESS  đã thanh toán; có subscriptionId là gói đã kích hoạt
 * FAILED   thất bại; responseCode '24' là khách tự huỷ ở trang VNPay
 * EXPIRED  quá hạn và VNPay xác nhận không có giao dịch
 * REVIEW_REQUIRED  kết quả bất thường, chờ admin kiểm tra
 */
export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED' | 'REVIEW_REQUIRED';

/** MOCK chỉ có ở môi trường dev bật giả lập; server thật trả 404. */
export type PaymentGateway = 'VNPAY' | 'MOCK';

/** Mã VNPay trả về khi khách tự bấm huỷ ở trang thanh toán. */
export const VNPAY_USER_CANCELLED = '24';

/**
 * Việc người dùng đang làm dở lúc bị chặn vì hết hạn mức.
 *
 * Gửi kèm lúc tạo đơn, backend lưu rồi trả lại nguyên vẹn ở đơn — nó KHÔNG tự
 * thực hiện việc đó. Trang kết quả đọc lại để hiện nút "Tiếp tục".
 */
export interface ReturnContext {
  action: 'PUBLISH_POST' | 'FEATURE_POST' | 'SCHEDULE_INTERVIEW';
  postId?: number;
  applicationId?: number;
}

/** Thân gửi lên POST employer/subscription/orders. */
export interface CreateOrderRequest {
  planCode: string;
  months: number;
  /**
   * Phải bằng `amount` của báo giá. Backend tính lại và so: lệch thì trả 400
   * PAYMENT_PRICE_CHANGED kèm BÁO GIÁ MỚI trong `data` — hiện lại hộp xác nhận
   * với số mới chứ đừng gửi đè.
   */
  expectedAmount: number;
  gateway?: PaymentGateway;
  /** Rỗng = chọn ngân hàng ngay trên trang VNPay. */
  bankCode?: string;
  returnContext?: ReturnContext;
}

/** Một bản ghi thô mà cổng thanh toán gửi sang. Chỉ admin đọc được. */
export interface GatewayLog {
  id?: number;
  kind?: 'IPN' | 'RETURN' | 'QUERYDR';
  payload?: string;
  signatureValid?: boolean;
  resultCode?: string;
  resultMessage?: string;
  createdAt?: string;
}

/** Một đơn thanh toán. */
export interface PaymentOrder {
  id?: number;
  code: string;
  companyId?: number;
  companyName?: string;

  /** Đơn nạp ví của mô hình cũ (trước 28/10/2026) không có planCode. */
  planCode?: string;
  planName?: string;
  months?: number;
  purchaseType?: 'NEW' | 'RENEW' | 'UPGRADE';

  listAmount?: number;
  discountAmount?: number;
  creditAmount?: number;
  amount?: number;

  /** Có nghĩa là gói đã được kích hoạt. SUCCESS mà thiếu nó là ca cần hỗ trợ. */
  subscriptionId?: number;
  gateway?: PaymentGateway;
  status?: PaymentStatus;

  /**
   * CHỈ có khi đơn còn PENDING, chưa xin huỷ và chưa quá expiresAt (15 phút).
   * Không có nó mà đơn vẫn PENDING nghĩa là hết thời gian thanh toán.
   */
  paymentUrl?: string;
  expiresAt?: string;

  cancelRequestedAt?: string;
  paidAt?: string;
  finishedAt?: string;

  bankCode?: string;
  cardType?: string;
  responseCode?: string;
  transactionStatus?: string;

  returnContext?: ReturnContext;
  createdAt?: string;

  /* Mấy trường dưới đây chỉ có ở API admin, để đây cho đủ hình dạng. */
  gatewayTxnNo?: string;
  completedBy?: 'IPN' | 'QUERYDR' | 'RETURN' | 'MOCK' | 'ADMIN' | 'SYSTEM';
  reviewRequiredAt?: string;
  reviewReason?: string;
  note?: string;
  gatewayLogs?: GatewayLog[];
}

/** Thân gửi lên POST employer/payments/orders/search. */
export interface PaymentOrderFilter {
  page: number;
  size: number;
  status?: PaymentStatus | null;
  gateway?: PaymentGateway | null;
  code?: string;
  from?: string | null;
  to?: string | null;
}

/** Vỏ phân trang của đơn — items/totalItems, giống hồ sơ và lịch phỏng vấn. */
export interface PaymentPage {
  items?: PaymentOrder[];
  page?: number;
  size?: number;
  totalItems?: number;
  totalPages?: number;
  first?: boolean;
  last?: boolean;
}

/* ---------- Hết hạn mức ---------- */

/** Ba loại tài nguyên có hạn mức. */
export type QuotaFeature = 'POST_PUBLISH' | 'FEATURED' | 'INTERVIEW_MINUTES';

/**
 * `data` của lỗi 400 SUBSCRIPTION_QUOTA_EXCEEDED.
 *
 * Dùng chung cho cả ba chỗ tiêu hạn mức (đăng tin, đẩy nổi bật, đặt lịch phỏng
 * vấn trực tuyến) nên nhận ra nó ở một chỗ, hiện một hộp thoại.
 */
export interface QuotaExceeded {
  feature: QuotaFeature;
  planCode?: string;
  limit?: number | null;
  used?: number | null;
  resetAt?: string;
  /** false khi đã ở gói cao nhất — lúc đó đừng mời nâng cấp nữa. */
  upgradeSuggested?: boolean;
}

/** Kết quả POST employer/posts/{id}/feature. */
export interface PostFeatureResult {
  postId?: number;
  planCode?: string;
  startsAt?: string;
  endsAt?: string;
  paidUntil?: string;
  featuredUntil?: string;
  featuredLimit?: number | null;
  featuredUsed?: number | null;
  resetAt?: string;
}

/** Một ngày trong bảng hiệu quả tin. */
export interface StatsDay {
  date?: string;
  featuredImpressions?: number;
  detailViews?: number;
  applications?: number;
  featured?: boolean;
}

/** Trung bình một ngày của một nhóm ngày. null = chưa có ngày nào thuộc nhóm. */
export interface StatsAverage {
  days?: number;
  featuredImpressions?: number;
  detailViews?: number;
  applications?: number;
}

/** GET employer/posts/{id}/stats. */
export interface PostStats {
  postId?: number;
  featuredUntil?: string;
  days?: StatsDay[];
  /** Trung bình những ngày tin được đẩy nổi bật. */
  featuredAverage?: StatsAverage | null;
  /** Trung bình những ngày tin chạy bình thường. */
  normalAverage?: StatsAverage | null;
}
