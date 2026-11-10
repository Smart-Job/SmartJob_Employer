// Lịch phỏng vấn, phía nhà tuyển dụng — employer/interviews/*.
//
// Tên trường lấy từ OpenAPI (InterviewResponse), không phải suy đoán.
//
// BA điều khác hẳn các phần trước, đừng mang thói quen cũ sang:
//
//   1. Thời gian do MÁY CHỦ quyết, không phải đồng hồ máy người dùng. Mỗi bản
//      trả về kèm `serverTime` chính là để bù lệch đồng hồ. Máy chạy sai giờ
//      không được phép làm nút "Vào phòng" mở sớm hay khoá muộn.
//
//   2. Đổi giờ là THƯƠNG LƯỢNG HAI CHIỀU. Ứng viên đề xuất vài mốc giờ
//      (`pendingRescheduleRequest.proposedTimes`), nhà tuyển dụng chọn một mốc
//      để đồng ý hoặc từ chối giữ giờ cũ. Không phải một bên tự đặt.
//
//   3. Đánh giá sau phỏng vấn CÓ THỂ TỰ ĐẨY TRẠNG THÁI ĐƠN. Bản trả về mang
//      `applicationUpdated` / `applicationStatus` / `nextRoundNo` — phải nói ra
//      cho người dùng biết, không thì họ sửa đơn ở màn khác mà không hiểu vì
//      sao nó đã nhảy trạng thái.

import {PostAddressResponse} from './post';

/** Phỏng vấn tại chỗ hay trực tuyến. Quyết định hiện địa chỉ hay nút vào phòng. */
export type InterviewType = 'ONSITE' | 'ONLINE';

/**
 * Bảy trạng thái của một buổi phỏng vấn.
 *
 * SCHEDULED            đã đặt, chờ ứng viên xác nhận
 * CONFIRMED            ứng viên đã nhận lời
 * RESCHEDULE_REQUESTED ứng viên xin đổi giờ, đang chờ mình trả lời
 * DECLINED             ứng viên từ chối
 * CANCELLED            đã huỷ
 * COMPLETED            đã diễn ra
 * NO_SHOW              ứng viên không tới
 */
export type InterviewStatus =
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'RESCHEDULE_REQUESTED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'NO_SHOW';

/** Thứ tự bày trên dãy lọc. */
export const INTERVIEW_STATUSES: InterviewStatus[] = [
  'SCHEDULED', 'CONFIRMED', 'RESCHEDULE_REQUESTED', 'COMPLETED', 'NO_SHOW', 'DECLINED', 'CANCELLED'
];

/** Buổi đã khép lại, không còn thao tác gì ngoài xem lại. */
export const CLOSED_STATUSES: InterviewStatus[] = ['DECLINED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'];

export type CancelledBy = 'CANDIDATE' | 'EMPLOYER' | 'SYSTEM';

/** Kết luận sau buổi phỏng vấn. */
export type FeedbackResult = 'PASS' | 'FAIL';

/** Việc làm tiếp sau buổi phỏng vấn. Backend dùng nó để đẩy trạng thái đơn. */
export type FeedbackNextStep = 'NEXT_ROUND' | 'OFFER' | 'REJECT' | 'DECIDE_LATER';

export const NEXT_STEPS: FeedbackNextStep[] = ['NEXT_ROUND', 'OFFER', 'REJECT', 'DECIDE_LATER'];

/** Tình trạng một lần ứng viên xin đổi giờ. */
export type RescheduleStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN' | 'CLOSED';

/** Một lần ứng viên xin đổi giờ. */
export interface RescheduleRequest {
  id?: number;
  /** Những mốc giờ ứng viên đề xuất. Mình chọn ĐÚNG MỘT mốc trong đây. */
  proposedTimes?: string[];
  reason?: string;
  originalScheduledAt?: string;
  status?: RescheduleStatus;
  /** Mốc đã chọn, có khi đã đồng ý. */
  selectedTime?: string;
  responseNote?: string;
  createdAt?: string;
  respondedAt?: string;
}

/** Một mốc trong nhật ký cuộc gọi trực tuyến. */
export interface CallEvent {
  type?: 'SESSION_STARTED' | 'SESSION_ENDED' | 'PARTICIPANT_JOINED' | 'PARTICIPANT_LEFT';
  participant?: 'CANDIDATE' | 'EMPLOYER' | 'SYSTEM';
  reason?: string;
  occurredAt?: string;
}

/** Đánh giá sau phỏng vấn, bản đọc về. */
export interface InterviewFeedback {
  id?: number;
  interviewId?: number;
  technicalScore?: number;
  communicationScore?: number;
  englishScore?: number;
  comment?: string;
  result?: FeedbackResult;
  nextStep?: FeedbackNextStep;
  shareResultWithCandidate?: boolean;
  appliedToApplicationAt?: string;
  authorName?: string;
  createdAt?: string;
  lastModifiedAt?: string;

  /** Đánh giá này có làm đơn ứng tuyển đổi trạng thái hay không. */
  applicationUpdated?: boolean;
  /** Trạng thái đơn SAU khi đánh giá được áp vào. */
  applicationStatus?: string;
  /** Vòng kế tiếp, khi nextStep là NEXT_ROUND. */
  nextRoundNo?: number;
}

export interface InterviewCandidate {
  id?: number;
  fullName?: string;
  email?: string;
  phone?: string;
}

export interface InterviewPost {
  id?: number;
  title?: string;
}

/** Một buổi phỏng vấn. */
export interface Interview {
  id: number;
  applicationId?: number;

  /**
   * Đợt TUYỂN của hồ sơ (số đợt trong tin) — khác `roundNo` là vòng PHỎNG VẤN
   * thứ mấy của hồ sơ đó. Hiện là "Đợt N"; đừng suy từ ngày phỏng vấn.
   */
  recruitmentRound?: number;
  roundNo?: number;
  roundTitle?: string;
  type?: InterviewType;
  status?: InterviewStatus;

  scheduledAt?: string;
  durationMinutes?: number;
  endsAt?: string;

  /** Chỉ có nghĩa khi type là ONSITE. */
  address?: PostAddressResponse;
  contactInfo?: string;
  noteForCandidate?: string;

  confirmedAt?: string;
  declineReason?: string;
  /** Ứng viên nhận lời rồi mới rút — khác hẳn từ chối ngay từ đầu. */
  declinedAfterConfirm?: boolean;

  cancelledBy?: CancelledBy;
  cancelReason?: string;
  endedAt?: string;
  createdAt?: string;

  post?: InterviewPost;
  company?: {id?: number; name?: string; tradeName?: string; logoUrl?: string};
  candidate?: InterviewCandidate;

  /* ---------- Cửa vào phòng trực tuyến ---------- */

  /** Phán quyết của máy chủ NGAY LÚC trả lời. Hết hạn rất nhanh, phải tự tính lại. */
  canJoin?: boolean;
  joinOpensAt?: string;
  joinClosesAt?: string;
  /** Giờ của máy chủ lúc trả lời. Dùng nó để bù lệch đồng hồ máy người dùng. */
  serverTime?: string;

  /* ---------- Đổi giờ ---------- */

  /** Yêu cầu đang chờ mình trả lời. Khác null là có việc phải làm. */
  pendingRescheduleRequest?: RescheduleRequest;
  /** Ứng viên còn được xin đổi giờ mấy lần nữa. */
  rescheduleRequestsLeft?: number;
  rescheduleRequests?: RescheduleRequest[];

  /** Backend tự tính: buổi này có đang chờ mình làm gì không. */
  needsAction?: boolean;

  /* ---------- Nhật ký cuộc gọi ---------- */

  employerJoinedAt?: string;
  candidateJoinedAt?: string;
  callStartedAt?: string;
  callEndedAt?: string;
  callDurationSeconds?: number;
  employerAttendedSeconds?: number;
  candidateAttendedSeconds?: number;
  /** Số giây hai bên CÙNG có mặt — con số đáng tin nhất về buổi đã diễn ra. */
  bothAttendedSeconds?: number;
  callSyncedAt?: string;
  callEvents?: CallEvent[];

  feedback?: InterviewFeedback;
}

/**
 * Thân gửi lên khi tạo mới hoặc sửa buổi phỏng vấn.
 *
 * `confirmConflict` là cái gật đầu "biết là trùng giờ buổi khác, vẫn đặt".
 * Chỉ gửi true khi người dùng đã thấy lời báo trùng và bấm đồng ý.
 */
export interface InterviewRequest {
  type: InterviewType;
  /** ISO đầy đủ kèm múi giờ. */
  scheduledAt: string;
  /** 15 đến 240 phút. */
  durationMinutes: number;
  roundTitle?: string;
  address?: {
    id?: number | null;
    detailAddress: string;
    provinceCode: number | null;
    wardCode: number | null;
    longitude?: number | null;
    latitude?: number | null;
  } | null;
  contactInfo?: string;
  noteForCandidate?: string;
  confirmConflict?: boolean;
}

/** Thân gửi lên employer/interviews/search. Trường nào không lọc thì bỏ đi. */
export interface InterviewFilter {
  page: number;
  size: number;
  statuses?: InterviewStatus[] | null;
  /** Chỉ lấy buổi đang chờ mình làm gì đó. */
  needsAction?: boolean | null;
  /**
   * Chỉ lấy buổi chưa diễn ra. LƯU Ý: phía nhà tuyển dụng backend ghi đè
   * trường này thành null nên gửi đi không có tác dụng — muốn "sắp tới" thì
   * dùng `from` + `statuses` (xem InterviewListComponent.currentFilter()).
   */
  upcoming?: boolean | null;
  postId?: number | null;
  /** Một đợt tuyển của tin; chỉ có nghĩa khi có postId. Bỏ là mọi đợt. */
  recruitmentRound?: number | null;
  applicationId?: number | null;
  from?: string | null;
  to?: string | null;
  keyword?: string;
}

/** Thân gửi lên .../reschedule-request/accept. */
export interface RescheduleAccept {
  /** PHẢI là một mốc có trong proposedTimes, không phải giờ tự nghĩ ra. */
  selectedTime: string;
  confirmConflict?: boolean;
}

/** Thân gửi lên PUT .../feedback. Bốn trường đầu bắt buộc. */
export interface FeedbackRequest {
  technicalScore: number;
  communicationScore: number;
  englishScore?: number | null;
  comment?: string;
  result: FeedbackResult;
  nextStep: FeedbackNextStep;
  shareResultWithCandidate?: boolean;
}

/** Giấy vào phòng họp trực tuyến, từ POST .../join. */
export interface JoinRoom {
  roomId: string;
  token: string;
  participantId?: string;
  displayName?: string;
  joinClosesAt?: string;
  serverTime?: string;
}
