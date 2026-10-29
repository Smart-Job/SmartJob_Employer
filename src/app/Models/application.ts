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

/** Việc đã xảy ra với một đơn. */
export type ApplicationAction = 'SUBMITTED' | 'STATUS_CHANGED' | 'RESUME_CHANGED' | 'WITHDRAWN';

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
export interface Application {
  id: number;
  status?: ApplicationStatus;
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
}

/** Thân gửi lên employer/applications/search. Trường nào không lọc thì bỏ đi. */
export interface ApplicationFilter {
  page: number;
  size: number;
  keyword?: string;
  postId?: number | null;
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
