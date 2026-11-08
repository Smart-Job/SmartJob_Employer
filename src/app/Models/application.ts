// Hồ sơ ứng tuyển, phía nhà tuyển dụng — employer/applications/*.
//
// Tên trường lấy từ OpenAPI của backend (schema ApplicationResponse), không
// phải suy đoán. Ứng viên và nhà tuyển dụng dùng CHUNG một kiểu bản ghi; khác
// nhau ở chỗ ai được làm gì với nó.

import {Lookup} from './lookup';

/**
 * Bảy trạng thái của một đơn, theo đúng enum backend.
 *
 * Năm bước tiến nằm trong STATUS_TRACK; REJECTED và WITHDRAWN là hai điểm dừng
 * rẽ ngang, không phải một bước tiến nên không nằm trong vạch tiến trình.
 */
export type ApplicationStatus =
  | 'APPLIED'
  | 'REVIEWING'
  | 'INTERVIEW'
  | 'OFFER'
  | 'HIRED'
  | 'REJECTED'
  | 'WITHDRAWN';

/** Đường đi bình thường của một đơn, dùng để vẽ vạch tiến trình. */
export const STATUS_TRACK: ApplicationStatus[] = ['APPLIED', 'REVIEWING', 'INTERVIEW', 'OFFER', 'HIRED'];

/** Dải lọc trên thanh tab: năm bước của vạch cộng hai điểm dừng. */
export const STATUS_TABS: ApplicationStatus[] = [...STATUS_TRACK, 'REJECTED', 'WITHDRAWN'];

/**
 * Việc đã xảy ra với một đơn.
 *
 * OFFER_SENT là lúc gửi (hoặc gửi lại) nội dung đề nghị làm việc. Gửi đề nghị
 * từ một đơn INTERVIEW ghi HAI dòng: STATUS_CHANGED rồi OFFER_SENT.
 */
export type ApplicationAction =
  | 'SUBMITTED'
  | 'STATUS_CHANGED'
  | 'RESUME_CHANGED'
  | 'WITHDRAWN'
  | 'OFFER_SENT';

/** Ai gây ra việc đó. */
export type ActorType = 'CANDIDATE' | 'EMPLOYER' | 'SYSTEM';

/** Trạng thái một buổi phỏng vấn. Đợt này chỉ đọc để hiển thị, chưa quản lý. */
export type InterviewStatus =
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'RESCHEDULE_REQUESTED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'NO_SHOW';

/**
 * Trạng thái một lời đề nghị làm việc.
 *
 * CANCELLED là khi đơn rời OFFER trước lúc ứng viên trả lời — nhà tuyển dụng
 * từ chối đơn, hoặc ứng viên rút hồ sơ.
 */
export type OfferStatus = 'SENT' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';

/**
 * Nội dung lời đề nghị làm việc. CHỈ có ở API chi tiết đơn và response của các
 * lệnh ghi; `employer/applications/search` không trả.
 */
export interface ApplicationOffer {
  id?: number;
  position?: string;
  /** VND / tháng (gross). Số thô, FE tự định dạng. */
  salary?: number;
  /** yyyy-MM-dd, KHÔNG có giờ và múi giờ. */
  startDate?: string;
  note?: string;
  /** ISO-8601 UTC. Hạn ứng viên phải trả lời. */
  expiresAt?: string;
  status?: OfferStatus;
  /**
   * true khi status = SENT và đã quá expiresAt. Ứng viên không chấp nhận được
   * nữa nhưng vẫn từ chối được; muốn cứu thì gửi lại với hạn mới.
   */
  expired?: boolean;
  sentAt?: string;
  respondedAt?: string;
  declineReason?: string;
  /** Số bản của OFFER. Không dùng để gửi lại — lệnh gửi cần version của ĐƠN. */
  version?: number;
}

/**
 * Thân gửi lên PUT employer/applications/{id}/offer.
 *
 * `version` là số bản của ĐƠN, không phải của offer: đây là chỗ dễ nhầm nhất
 * của nhóm lệnh này.
 */
export interface SendOffer {
  /** ≤ 200 ký tự. Gợi ý điền sẵn postTitle. */
  position: string;
  /** Số nguyên > 0, VND / tháng. */
  salary: number;
  /** yyyy-MM-dd, không trước hôm nay (giờ Việt Nam). */
  startDate: string;
  /** ISO-8601, sau bây giờ và không muộn hơn 23:59 ngày startDate. */
  expiresAt: string;
  /** ≤ 2000 ký tự. */
  note?: string;
  /** Số bản của ĐƠN đọc được gần nhất. */
  version: number;
}

/** Công ty gắn với đơn — cùng kiểu với company trong bài đăng. */
export interface ApplicationCompany {
  id?: number;
  name?: string;
  tradeName?: string;
  logoUrl?: string;
  verificationStatus?: 'NOT_SUBMITTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
}

/** Một mốc trong lịch sử đơn. Chỉ có khi lấy chi tiết hoặc gọi .../histories. */
export interface ApplicationHistory {
  id?: number;
  action?: ApplicationAction;
  fromStatus?: ApplicationStatus;
  toStatus?: ApplicationStatus;
  actorType?: ActorType;
  actorName?: string;
  reasonCode?: string;
  note?: string;
  createdAt?: string;
}

/** Tóm tắt tình hình phỏng vấn của một đơn. */
export interface InterviewSummary {
  currentRoundNo?: number;
  completedRounds?: number;
  openInterviewId?: number;
  latestInterviewId?: number;
  latestInterviewStatus?: InterviewStatus;
}

/** Ghi chú nội bộ của nhà tuyển dụng. Ứng viên KHÔNG đọc được. */
export interface ApplicationNote {
  id: number;
  content?: string;
  authorId?: number;
  authorName?: string;
  createdAt?: string;
  lastModifiedAt?: string;
}

/**
 * Một đơn ứng tuyển.
 *
 * `employer/applications/search` và `employer/applications/{id}` trả cùng kiểu
 * này; bản chi tiết có thêm `histories` và `previousApplications`.
 *
 * Schema không khai `required` cho trường nào nên để tuỳ chọn hết, trừ `id` —
 * không có nó thì không gọi được lệnh nào lên đơn.
 */
/** Trạng thái CHẤM AI, độc lập với trạng thái tuyển dụng của đơn. */
export type AiStatus = 'PENDING' | 'COMPLETED' | 'UNAVAILABLE' | 'FAILED';

/** Nhận xét một mục CV. `key` là chỉ số trong bản CV đã nộp, không tự tính lại. */
export interface CvReview {
  key: string;
  section: string;
  title?: string;
  score?: number;
  strengths?: string;
  gaps?: string;
  suggestion?: string;
}

/** Đơn cũ không có khối này. Mọi trường ngoài `status` đều có thể vắng. */
/** Tệp CV gốc kèm đơn. `filePath` đã trỏ tới API theo đơn, tải bằng token. */
export interface ResumeSourceFile {
  id: number;
  fileName: string;
  type: string;
  filePath: string;
  key: string;
}

export interface AiAssessment {
  status: AiStatus;
  score?: number;
  note?: string;
  scoredAt?: string;
  /** Chỉ có ở API chi tiết, khi đã chấm xong. */
  reviews?: CvReview[];
}

export interface Application {
  id: number;
  status?: ApplicationStatus;
  /**
   * Đợt tuyển của tin lúc đơn được nộp, đánh số từ 1. Khác hẳn
   * `interviewSummary.currentRoundNo` là vòng phỏng vấn của riêng đơn này.
   */
  recruitmentRound?: number;
  appliedAt?: string;
  statusChangedAt?: string;

  /** Nhà tuyển dụng đã mở đơn này ra xem chưa. */
  viewed?: boolean;

  /**
   * Số bản của đơn. BẮT BUỘC gửi lại khi đổi trạng thái — backend dùng nó để
   * chặn hai người cùng sửa một đơn. Gửi số cũ thì bị từ chối, không ghi đè.
   */
  version?: number;

  postId?: number;
  postTitle?: string;
  postStatus?: 'DRAFT' | 'ACTIVE' | 'CLOSED' | 'EXPIRED';
  company?: ApplicationCompany;

  candidateId?: number;
  fullName?: string;
  email?: string;
  phone?: string;
  resumeId?: number;
  coverLetter?: string;

  rejectionReasonCode?: string;
  rejectionNote?: string;
  /** Ứng viên có được xem lý do từ chối hay không. */
  rejectionShared?: boolean;

  withdrawReason?: string;
  reapplyAvailableAt?: string;

  canChangeResume?: boolean;
  canWithdraw?: boolean;

  /**
   * Những trạng thái backend cho phép chuyển tới từ trạng thái hiện tại.
   *
   * ĐỌC MẢNG NÀY, đừng tự dựng bảng chuyển trạng thái ở FE: luật nằm ở backend
   * và nó còn phụ thuộc vào tin đã tuyển đủ người hay chưa.
   */
  allowedNextStatuses?: ApplicationStatus[];

  /** Tin đăng đã tuyển đủ số lượng — ảnh hưởng tới việc có cho HIRED tiếp không. */
  positionsFilled?: boolean;

  interviewSummary?: InterviewSummary;
  previousApplications?: Application[];
  histories?: ApplicationHistory[];

  /**
   * Lời đề nghị làm việc đã gửi. Vắng mặt khi chưa gửi nội dung đề nghị, kể cả
   * lúc đơn đã sang OFFER qua đánh giá phỏng vấn (nextStep = OFFER đẩy đơn đi
   * trước, nội dung tới sau) — đó là lúc phải hiện lời nhắc chưa gửi nội dung.
   *
   * CHỈ có ở API chi tiết, không có ở danh sách.
   */
  offer?: ApplicationOffer;

  /**
   * Gửi được đề nghị hay không. true khi đơn INTERVIEW đủ điều kiện (buổi
   * COMPLETED gần nhất được đánh giá Đạt, không còn buổi đang mở), hoặc đơn
   * OFFER mà ứng viên chưa trả lời — lúc đó là sửa / gửi lại.
   *
   * ĐỌC CỜ NÀY, đừng suy từ status: điều kiện nằm ở phía buổi phỏng vấn và màn
   * hình không nhìn thấy nó.
   */
  canSendOffer?: boolean;

  /** Dành cho web ứng viên; phía nhà tuyển dụng backend không trả. */
  canRespondOffer?: boolean;

  aiAssessment?: AiAssessment;
}

/** Thân gửi lên employer/applications/search. Trường nào không lọc thì bỏ đi. */
export interface ApplicationFilter {
  page: number;
  size: number;
  keyword?: string;
  postId?: number | null;
  /** Một đợt của tin; null là mọi đợt, kể cả khi có postId. */
  recruitmentRound?: number | null;
  statuses?: ApplicationStatus[] | null;
  appliedFrom?: string | null;
  appliedTo?: string | null;
}

/** Thân gửi lên PATCH employer/applications/{id}/status. */
export interface UpdateApplicationStatus {
  toStatus: ApplicationStatus;
  /** Số bản đọc được gần nhất. Bắt buộc. */
  version: number;
  /** Ba trường dưới chỉ dùng khi toStatus là REJECTED. */
  rejectionReasonCode?: string;
  rejectionNote?: string;
  shareReasonWithCandidate?: boolean;
}

/** Thống kê từ employer/applications/overview, cho dãy thẻ đếm trên đầu trang. */
export interface ApplicationOverview {
  total?: number;
  /** Khoá là ApplicationStatus, giá trị là số đơn. */
  byStatus?: Record<string, number>;
}

/**
 * Vỏ phân trang của các API hồ sơ và phỏng vấn.
 *
 * CẨN THẬN: KHÁC vỏ của tin đăng. `employer/posts/search` trả Page thô của
 * Spring (`content` / `totalElements` / `number`), còn nhánh này trả vỏ riêng
 * dưới đây. Đừng dùng lại `PageResult<T>` trong Models/post.ts.
 */
export interface PageEnvelope<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

/** Lý do từ chối lấy từ lookups/APPLICATION_REJECTION_REASON. */
export type RejectionReason = Lookup;
