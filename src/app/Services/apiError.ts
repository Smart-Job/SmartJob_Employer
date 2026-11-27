// Đọc lỗi của backend.
//
// Tài liệu tích hợp nói rõ: bắt lỗi theo `data` và mã lỗi, ĐỪNG so chuỗi
// `message` — message đã dịch theo Accept-Language nên so chuỗi là hỏng ngay
// khi người dùng đổi sang tiếng Anh.
//
// Vấn đề: bao thư lỗi có `{data, errors, message, statusCode, success}` nhưng
// tài liệu không nói mã lỗi (`SUBSCRIPTION_QUOTA_EXCEEDED`...) nằm ở trường
// nào, và chưa gọi được API thật để xem. Nên ở đây:
//
//   - Nhận dạng CHÍNH theo HÌNH DẠNG của `data`, thứ tài liệu có ví dụ cụ thể.
//   - Mã lỗi chỉ là tín hiệu phụ, dò ở vài chỗ hay gặp.
//
// Hỏng theo chiều đó là màn hình rơi về câu báo lỗi chung của backend — vẫn
// đọc được, chỉ mất lối tắt. Nếu làm ngược lại, cắm vào một tên trường đoán
// mò, thì mọi hộp thoại gợi ý nâng cấp sẽ im lặng không bao giờ hiện.

import {HttpErrorResponse} from '@angular/common/http';

import {QuotaExceeded, QuotaFeature} from '../Models/payment';
import {SubscriptionQuote} from '../Models/subscription';

const FEATURES: QuotaFeature[] = ['POST_PUBLISH', 'FEATURED', 'INTERVIEW_MINUTES'];

/** Những trường của bao thư lỗi mà file này đọc tới. */
interface ErrorBody {
  code?: unknown;
  errorCode?: unknown;
  errors?: unknown;
  message?: unknown;
  data?: {feature?: unknown; planCode?: unknown; months?: unknown; amount?: unknown} | null;
}

/** Thân lỗi, hay chính là bao thư của backend. */
function body(error: HttpErrorResponse): ErrorBody | null {
  return error?.error ?? null;
}

/** Mã lỗi nếu đọc được, '' nếu không. Chỉ dùng làm tín hiệu phụ. */
export function errorCode(error: HttpErrorResponse): string {
  const data = body(error);
  if (!data) {
    return '';
  }
  const found = data.code ?? data.errorCode ?? (Array.isArray(data.errors) ? data.errors[0] : '');
  return typeof found === 'string' ? found : '';
}

/** Câu báo lỗi của backend, hay '' nếu không có. */
export function errorMessage(error: HttpErrorResponse): string {
  const text = body(error)?.message;
  return typeof text === 'string' ? text : '';
}

/**
 * Lỗi hết hạn mức, hay null.
 *
 * Dấu nhận biết là `data.feature` — ba chỗ tiêu hạn mức (đăng tin, đẩy nổi
 * bật, đặt lịch phỏng vấn trực tuyến) dùng chung đúng một hình dạng lỗi này.
 */
export function quotaFrom(error: HttpErrorResponse): QuotaExceeded | null {
  const data = body(error)?.data;
  if (!data || typeof data !== 'object') {
    return null;
  }
  return FEATURES.includes(data.feature as QuotaFeature) ? data as QuotaExceeded : null;
}

/**
 * Báo giá mới kèm lỗi "giá đã đổi", hay null.
 *
 * Backend trả cả báo giá mới trong `data` để màn hình hỏi lại người dùng với
 * con số đúng. Nhận biết bằng bộ ba planCode + months + amount; `feature` thì
 * không được có, để không nhầm với lỗi hết hạn mức ở trên.
 */
export function quoteFrom(error: HttpErrorResponse): SubscriptionQuote | null {
  const data = body(error)?.data;
  if (!data || typeof data !== 'object' || data.feature) {
    return null;
  }
  const enough = typeof data.planCode === 'string'
    && typeof data.months === 'number'
    && typeof data.amount === 'number';
  return enough ? data as SubscriptionQuote : null;
}
