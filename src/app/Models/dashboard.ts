// Tổng quan của doanh nghiệp — GET employer/dashboard/overview.

import {ApplicationStatus} from './application';
import {VerificationStatus} from './company';
import {PostStatus} from './post';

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
