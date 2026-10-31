// Gói dịch vụ — employer/subscription/*.
//
// Mỗi công ty luôn có ĐÚNG MỘT gói hiệu lực. Chưa mua gì, hoặc gói đã hết hạn,
// thì là gói Miễn phí — backend vẫn trả về một gói đầy đủ chứ không trả rỗng,
// nên màn hình không cần trường hợp riêng cho "chưa có gói".
//
// Hai điều dễ sai:
//   1. `limit`/`remaining` bằng NULL nghĩa là KHÔNG GIỚI HẠN, không phải bằng 0.
//      Lấy `limit ?? 0` là biến gói cao nhất thành gói cạn hạn mức.
//   2. `prices[].amount` trong bảng gói CHƯA trừ bù trừ nâng cấp. Số phải trả
//      thật chỉ có ở báo giá (`SubscriptionQuote.amount`).
//
// Tiền là số nguyên VND. Thời gian là ISO-8601 giờ UTC.

/** Mua mới / gia hạn cùng gói / nâng cấp lên gói cao hơn. */
export type PurchaseType = 'NEW' | 'RENEW' | 'UPGRADE';

/** Tình trạng một lần đăng ký gói. */
export type SubscriptionStatus = 'ACTIVE' | 'EXPIRED' | 'REPLACED';

/**
 * Hạn mức một loại tài nguyên trong chu kỳ hiện tại.
 *
 * `limit = null` là không giới hạn — khi đó `remaining` cũng null và màn hình
 * KHÔNG vẽ thanh tiến độ, vì không có mẫu số.
 */
export interface Quota {
  limit?: number | null;
  used?: number | null;
  remaining?: number | null;
  /**
   * Phần đang bị giữ chỗ. Chỉ có ở phút phỏng vấn: buổi ONLINE giữ sẵn
   * `durationMinutes` ngay lúc đặt lịch, quyết toán theo giờ gọi thật sau.
   * `remaining = limit − used − reserved`.
   */
  reserved?: number | null;
}

/** Một mức số tháng bán kèm chiết khấu. */
export interface PlanPrice {
  months: number;
  discountPercent?: number;
  listAmount?: number;
  discountAmount?: number;
  amount: number;
}

/** Một gói trong bảng gói. */
export interface SubscriptionPlan {
  id?: number;
  code: string;
  name?: string;
  description?: string;
  monthlyPrice?: number;

  /** null = không giới hạn. Xem ghi chú ở đầu tệp. */
  postQuota?: number | null;
  featuredQuota?: number | null;
  interviewMinutes?: number | null;

  featuredDays?: number;
  postVisibleDays?: number;
  listingPriority?: number;
  badgeLabel?: string;

  free?: boolean;
  sortOrder?: number;
  active?: boolean;
  /** Gói công ty đang dùng. */
  current?: boolean;
  /**
   * Thiếu trường này nghĩa là KHÔNG mua được: gói Miễn phí, hoặc gói thấp hơn
   * gói đang chạy (không hạ gói giữa kỳ).
   */
  purchaseType?: PurchaseType;

  prices?: PlanPrice[];
}

/** Gói hiện tại và hạn mức còn lại — GET employer/subscription. */
export interface SubscriptionOverview {
  companyId?: number;
  companyName?: string;

  /** Gói Miễn phí không có subscriptionId, startsAt, endsAt, badgeLabel. */
  subscriptionId?: number;
  planCode?: string;
  planName?: string;
  free?: boolean;
  badgeLabel?: string;
  listingPriority?: number;
  postVisibleDays?: number;
  featuredDays?: number;

  startsAt?: string;
  endsAt?: string;
  /** Mốc hạn mức được cấp lại. Khác endsAt ở gói Miễn phí (theo tháng dương lịch). */
  cycleStart?: string;
  cycleEnd?: string;

  posts?: Quota;
  featured?: Quota;
  interviewMinutes?: Quota;
}

/**
 * Báo giá — GET employer/subscription/quote.
 *
 * Đây là NGUỒN DUY NHẤT của số tiền phải trả: bảng gói chỉ có giá niêm yết,
 * chưa trừ giá trị còn lại của gói cũ khi nâng cấp.
 */
export interface SubscriptionQuote {
  planId?: number;
  planCode: string;
  planName?: string;
  months: number;
  purchaseType?: PurchaseType;

  monthlyPrice?: number;
  listAmount?: number;
  discountPercent?: number;
  discountAmount?: number;
  /** Giá trị còn lại của gói đang dùng, chỉ có khi nâng cấp. */
  creditAmount?: number;
  /** listAmount − discountAmount − creditAmount, tối thiểu 10.000đ. */
  amount: number;

  startsAt?: string;
  endsAt?: string;

  currentPlanCode?: string;
  currentSubscriptionId?: number;
  currentEndsAt?: string;
}

/** Một dòng lịch sử gói — GET employer/subscription/history. */
export interface CompanySubscription {
  id?: number;
  companyId?: number;
  companyName?: string;

  planCode?: string;
  planName?: string;
  postQuota?: number | null;
  featuredQuota?: number | null;
  interviewMinutes?: number | null;
  postVisibleDays?: number;
  listingPriority?: number;
  badgeLabel?: string;

  months?: number;
  startsAt?: string;
  endsAt?: string;
  status?: SubscriptionStatus;

  /** GIÁ TRỊ GÓI (sau giảm giá, TRƯỚC bù trừ). Tiền thực trả nằm ở đơn. */
  amountPaid?: number;
  creditApplied?: number;
  lastPaymentOrderId?: number;
  /** Admin tặng, không phải mua. */
  granted?: boolean;
  /** Dòng đã bị thay bởi lần nâng cấp nào. */
  replacedById?: number;
  note?: string;
  createdAt?: string;
}
