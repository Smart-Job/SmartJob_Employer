// Bài đăng tuyển dụng trả về từ employer/posts/search và employer/posts/{id}.

import {Lookup, Province, Ward} from './lookup';

/**
 * Lấy từ OpenAPI của backend (https://api.phhjob.click/v3/api-docs), schema
 * EmployerPostResponse / EmployerPostFilterRequest / UpdateEmployerPostStatusRequest
 * — cả ba đều dùng đúng bốn giá trị này, nên đây là danh sách ĐẦY ĐỦ.
 *
 * Chú ý: KHÔNG có trạng thái 'DELETED'. Xoá bài là xoá hẳn, không phải đổi
 * trạng thái, nên không có đường lấy lại. Muốn ẩn bài mà vẫn giữ dữ liệu thì
 * chuyển sang CLOSED bằng postService.updateStatus().
 */
export const POST_STATUSES = ['DRAFT', 'ACTIVE', 'CLOSED', 'EXPIRED'] as const;

export type PostStatus = typeof POST_STATUSES[number];

/** Cách tính lương. RANGE dùng min/max, FIXED dùng amount, NEGOTIABLE bỏ trống cả ba. */
export type SalaryMode = 'NEGOTIABLE' | 'RANGE' | 'FIXED';

/** Lương tính cho một người hay cho cả nhóm. */
export type SalaryTarget = 'PERSON' | 'GROUP';

/** EmployerSalaryResponse. */
export interface PostSalaryResponse {
  id?: number;
  min?: number;
  max?: number;
  amount?: number;
  currency?: string;
  period?: string;
  salaryMode?: SalaryMode;
  salaryTarget?: SalaryTarget;
}

/** AddressResponse — khác PostLocation của request: ward/province là object, không phải mã. */
export interface PostAddressResponse {
  id?: number;
  detailAddress?: string;
  longitude?: number;
  latitude?: number;
  ward?: Ward;
  province?: Province;
}

/** EmployerPostCompanyResponse. */
export interface PostCompanyResponse {
  id?: number;
  name?: string;
  tradeName?: string;
  logoUrl?: string;
  verificationStatus?: 'NOT_SUBMITTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
}

/**
 * Một bài đăng. Tên trường khớp schema EmployerPostResponse.
 *
 * Schema không khai `required` cho trường nào cả, nên tất cả đều để tuỳ chọn và
 * màn hình phải tự chịu được khi thiếu. Riêng `id` thì bắt buộc — không có nó
 * thì không gọi được API xoá hay sửa.
 *
 * Mỗi trường mã (`...Code`) đều có một object `LookupValueResponse` đi kèm để
 * lấy tên hiển thị: `jobPositionCode` ↔ `jobPosition.name`.
 */
export interface PostSummary {
  id: number;
  employerId?: number;
  company?: PostCompanyResponse;
  location?: PostAddressResponse;

  title?: string;
  workType?: string;
  jobType?: string;
  description?: string;
  salary?: PostSalaryResponse;
  positions?: number;

  minExperience?: number;
  maxExperience?: number;
  experienceLevelCode?: string;
  experienceLevel?: Lookup;

  skillCodes?: string[];
  skills?: Lookup[];
  benefitCodes?: string[];
  benefits?: Lookup[];

  jobPositionCode?: string;
  jobPosition?: Lookup;

  receiveNotifyNewApplication?: boolean;
  showContactInformation?: boolean;

  /** Cả ba đều là date-time ISO, không phải date trơn. */
  activeDate?: string;
  expireDate?: string;
  createdAt?: string;
  /** Tên là lastModifiedAt, KHÔNG phải updatedAt. */
  lastModifiedAt?: string;

  status?: PostStatus;

  /**
   * Số đợt tuyển hiện tại. Mỗi lần mở lại tin đã đóng/hết hạn là một đợt mới;
   * tin chưa từng đăng là 0.
   */
  recruitmentRound?: number;

  /* ---------- Gói dịch vụ (thêm 31/10/2026) ---------- */

  /**
   * Hết THỜI HẠN HIỂN THỊ của lần đăng hiện tại — 15/30/60 ngày tuỳ gói lúc
   * đăng. Khác `expireDate` (hạn nhận hồ sơ, do người đăng chọn) và
   * `expireDate` không được vượt quá nó.
   *
   * Quyết định việc mở lại tin có tốn lượt hay không: còn ở tương lai thì mở
   * lại miễn phí, đã qua thì tốn một lượt đăng tin.
   */
  paidUntil?: string;
  /** Gói của công ty LÚC ĐĂNG, không phải gói hiện tại. Tin cũ có thể trống. */
  planCode?: string;
  listingPriority?: number;

  featured?: boolean;
  featuredUntil?: string;
}

/**
 * Vỏ phân trang của Spring. API trả nguyên cả `pageable`, `sort`... nhưng màn
 * hình chỉ cần mấy trường dưới đây.
 */
/** Danh sách tin trong vỏ Page của Spring; vỏ rỗng hay sai hình dạng thì trả mảng rỗng. */
export function postsOf(data: unknown): PostSummary[] {
  const page = (data ?? {}) as Partial<PageResult<PostSummary>>;
  return Array.isArray(page.content) ? page.content : [];
}

export interface PageResult<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

/** Vì sao một đợt tuyển kết thúc. */
export type RoundCloseReason = 'FILLED' | 'MANUAL' | 'EXPIRED';

/**
 * Một đợt tuyển của tin — GET employer/posts/{id}/recruitment-rounds, số đợt
 * giảm dần. Dữ liệu `legacy` (trước khi có đợt tuyển) có thể thiếu hai mốc giờ:
 * vẫn hiện là đợt của nó, đừng đoán mốc từ ngày hiện tại của tin.
 */
export interface RecruitmentRound {
  number: number;
  openedAt?: string | null;
  /** Đợt hiện tại còn ACTIVE nhưng quá hạn thì backend tự điền mốc hết hạn. */
  closedAt?: string | null;
  closeReason?: RoundCloseReason | null;
  /** Chỉ tiêu của riêng đợt này. */
  positions: number;
  legacy: boolean;
  /** Chỉ đợt mới nhất mang true. */
  current: boolean;
}
