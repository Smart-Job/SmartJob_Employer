// Body của POST employer/posts (tạo) và PUT employer/posts/{id} (cập nhật).

import {PostStatus, SalaryMode, SalaryTarget} from '../../Models/post';

/**
 * Mức lương — schema EmployerSalaryRequest. `salaryMode` quyết định dùng ô nào:
 * - RANGE      → điền `min` và `max`, để `amount` null
 * - FIXED      → điền `amount`, để `min`/`max` null
 * - NEGOTIABLE → bỏ trống cả ba, chỉ hiện "thương lượng"
 */
export interface PostSalary {
  min: number | null;
  max: number | null;
  amount: number | null;
  /** Tối đa 10 ký tự. Ví dụ: 'VND'. */
  currency: string;
  /** Tối đa 30 ký tự, KHÔNG phải enum. Ví dụ: 'MONTH'. */
  period: string;
  salaryMode: SalaryMode;
  salaryTarget: SalaryTarget;
}

/**
 * Nơi làm việc. Cùng hình dạng với `address` trong UpdateCompanyRequest —
 * backend đặt tên khác nhau ở hai chỗ (`address` và `location`) nên để riêng,
 * không gộp chung một kiểu.
 */
export interface PostLocation {
  id: number | null;
  detailAddress: string;
  provinceCode: number | null;
  wardCode: number | null;
  longitude: number | null;
  latitude: number | null;
}

export interface CreatePostRequest {
  /** Bắt buộc, tối đa 200 ký tự. */
  title: string;
  /** Tối đa 50 ký tự, KHÔNG phải enum trong spec. Ví dụ: 'ONSITE'. */
  workType: string;
  /** Tối đa 50 ký tự, KHÔNG phải enum trong spec. Ví dụ: 'FULL_TIME'. */
  jobType: string;
  /** Bắt buộc, tối đa 10000 ký tự. */
  description: string;
  /** Bắt buộc. */
  salary: PostSalary;
  /** Bắt buộc, tối thiểu 1. */
  positions: number | null;
  minExperience: number | null;
  maxExperience: number | null;

  /* ---------- Bốn trường dưới đây lấy từ API lookups/{type} ---------- */

  /** code trong lookups/POST_EXPERIENCE_LEVEL. */
  experienceLevelCode: string;
  /** Các code trong lookups/POST_SKILL. */
  skillCodes: string[];
  /** Các code trong lookups/POST_BENEFIT. */
  benefitCodes: string[];
  /** code trong lookups/POST_JOB_POSITION. */
  jobPositionCode: string;

  receiveNotifyNewApplication: boolean;
  showContactInformation: boolean;
  /** Chuỗi ISO theo giờ UTC, ví dụ '2026-12-31T16:59:59Z'. */
  expireDate: string;
  location: PostLocation;
  status: PostStatus;
}

/**
 * Body của PUT employer/posts/{id}.
 *
 * Trong OpenAPI, UpdateEmployerPostRequest và CreateEmployerPostRequest giống
 * nhau TỪNG TRƯỜNG MỘT (đã đối chiếu cả tên, kiểu, required và giới hạn độ
 * dài), nên để một bí danh thay vì chép lại interface — chép ra là sớm muộn hai
 * bên lệch nhau. Nếu sau này backend tách hai schema thì mới viết riêng.
 *
 * Lưu ý: đây là PUT, không phải PATCH — phải gửi TOÀN BỘ các trường, trường nào
 * bỏ trống là backend hiểu thành xoá giá trị cũ.
 */
export type UpdatePostRequest = CreatePostRequest;
