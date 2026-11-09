// Tổng quan của doanh nghiệp — GET employer/dashboard/overview.

import {ApplicationStatus} from './application';
import {VerificationStatus} from './company';
import {PostStatus, RecruitmentRound} from './post';

export interface EmployerOverview {
  /** Ba trường công ty là null khi tài khoản chưa có công ty. */
  companyId: number | null;
  companyName: string | null;
  companyVerificationStatus: VerificationStatus | null;
  totalPosts: number;
  postsByStatus: Partial<Record<PostStatus, number>>;
  totalApplications: number;
  applicationsByStatus: Partial<Record<ApplicationStatus, number>>;
  /** Buổi phỏng vấn còn hiệu lực và chưa tới giờ. */
  upcomingInterviews: number;
}

/* ---------- Ba API đọc mới của dashboard (BE nhánh dev, commit 4b31647) ----------
 *
 * Đối chiếu từng tên trường với EmployerDashboardDetails.java chứ không chỉ
 * theo tài liệu. Mọi mốc thời điểm là Instant → chuỗi ISO giờ UTC; ngày lịch
 * (bucketStart, period.from/to) là LocalDate 'yyyy-MM-dd' theo giờ Việt Nam.
 */

/** Một hồ sơ còn APPLIED trong danh sách xem trước. */
export interface DashboardApplicationPreview {
  applicationId: number;
  postId: number;
  postTitle: string | null;
  /** Đợt tuyển của BÀI mà đơn thuộc về. */
  recruitmentRound: number;
  candidateName: string | null;
  appliedAt: string | null;
  status: ApplicationStatus;
}

/** Một buổi phỏng vấn sắp tới. */
export interface DashboardInterviewPreview {
  interviewId: number;
  applicationId: number;
  postId: number;
  postTitle: string | null;
  /** Đợt tuyển của bài — "Đợt N". */
  recruitmentRound: number;
  /** Vòng phỏng vấn của đơn — "Vòng N". Hai số này KHÁC nhau, đừng gộp. */
  interviewRoundNo: number;
  candidateName: string | null;
  scheduledAt: string | null;
  endsAt: string | null;
  status: string;
}

/** Tin đang nhận hồ sơ, hết hạn trong `expiringWithinDays` ngày tới. */
export interface DashboardExpiringPost {
  postId: number;
  title: string | null;
  recruitmentRound: number;
  /** Mốc sớm hơn giữa expireDate và paidUntil. */
  expiresAt: string | null;
}

/** GET employer/dashboard/tasks — việc cần xử lý HIỆN TẠI, không theo khoảng ngày. */
export interface DashboardTasks {
  generatedAt: string;
  companyId: number;
  /** Tổng chính xác; previewLimit chỉ cắt các danh sách xem trước. */
  newApplications: number;
  upcomingInterviews: number;
  expiringPosts: number;
  expiringWithinDays: number;
  recentApplications: DashboardApplicationPreview[];
  nextInterviews: DashboardInterviewPreview[];
  soonExpiringPosts: DashboardExpiringPost[];
}

export type DashboardGroupBy = 'DAY' | 'MONTH';

export interface DashboardPeriod {
  from: string;
  to: string;
  zoneId: string;
  groupBy: DashboardGroupBy;
  fromInclusive: string;
  toExclusive: string;
}

export interface DashboardTrendPoint {
  bucketStart: string;
  bucketEndExclusive: string;
  count: number;
}

/** GET employer/dashboard/applications — số LƯỢT nộp (không phải số người) theo thời gian. */
export interface DashboardApplications {
  generatedAt: string;
  companyId: number;
  postId: number | null;
  recruitmentRound: number | null;
  period: DashboardPeriod;
  total: number;
  series: DashboardTrendPoint[];
}

/** Bộ lọc của biểu đồ. Chuỗi rỗng / null là không gửi tham số đó. */
export interface DashboardApplicationsFilter {
  from: string;
  to: string;
  groupBy: DashboardGroupBy;
  postId: number | null;
  recruitmentRound: number | null;
}

/** Một dòng của employer/dashboard/posts (PageResponse items/page/size/totalItems/totalPages). */
export interface DashboardPostPerformance {
  postId: number;
  title: string | null;
  /** Trạng thái HIỆN TẠI của bài, kể cả khi đang xem đợt cũ. */
  postStatus: PostStatus;
  /** null khi tin chưa có đợt tuyển (bản nháp chưa đăng). */
  round: RecruitmentRound | null;
  /** Số đơn của CẢ đợt đang xem, không theo khoảng ngày của biểu đồ. */
  applications: number;
  hired: number;
  remainingPositions: number;
  acceptingApplications: boolean;
  /** Chỉ có ở đợt hiện tại; đợt cũ thì null, dùng round.closedAt. */
  expiresAt: string | null;
}
