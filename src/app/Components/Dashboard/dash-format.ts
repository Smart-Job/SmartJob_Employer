// Hàm dùng chung cho các phần của màn tổng quan: giờ Việt Nam, số theo ngôn
// ngữ, thời gian còn lại, kiểm tra khoảng ngày, và đọc lỗi của từng phần.
//
// Vì sao ép múi giờ Asia/Ho_Chi_Minh thay vì để giờ máy: BE gom số liệu theo
// ngày lịch Việt Nam (DashboardPeriod.ZONE). Người dùng mở máy ở múi khác mà
// hiện theo giờ máy thì "hồ sơ nộp lúc 23:30" nhảy sang ngày hôm sau, lệch với
// cột biểu đồ BE đã đếm.

import {HttpErrorResponse} from '@angular/common/http';

export const VN_ZONE = 'Asia/Ho_Chi_Minh';

const DAY_MS = 86400000;
const HOUR_MS = 3600000;
/** BE chặn DAYS.between(from, to) >= 366, tức tối đa 366 ngày tính cả hai đầu. */
export const MAX_RANGE_DAYS = 366;

export function localeOf(lang: string | null | undefined): string {
  return (lang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
}

/** Số đọc theo ngôn ngữ đang dùng (vi: 1.234). */
export function numText(value: number | null | undefined, lang?: string | null): string {
  return value == null ? '' : value.toLocaleString(localeOf(lang));
}

function format(iso: string | null | undefined, lang: string | null | undefined,
                options: Intl.DateTimeFormatOptions): string {
  if (!iso) {
    return '';
  }
  const time = new Date(iso);
  return isNaN(time.getTime()) ? '' : time.toLocaleString(localeOf(lang), {...options, timeZone: VN_ZONE});
}

/** Ngày giờ theo giờ Việt Nam, ví dụ 09/11/2026, 10:00. */
export function vnDateTime(iso: string | null | undefined, lang?: string | null): string {
  return format(iso, lang, {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
}

/** Chỉ giờ phút theo giờ Việt Nam, dùng cho giờ kết thúc buổi phỏng vấn. */
export function vnTime(iso: string | null | undefined, lang?: string | null): string {
  return format(iso, lang, {hour: '2-digit', minute: '2-digit'});
}

export function vnDate(iso: string | null | undefined, lang?: string | null): string {
  return format(iso, lang, {day: '2-digit', month: '2-digit', year: 'numeric'});
}

/** Một ngày lịch 'yyyy-MM-dd' (không có giờ) hiện ra dd/MM/yyyy — không đổi múi giờ. */
export function dayText(day: string | null | undefined, month: boolean = false): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '');
  if (!match) {
    return day ?? '';
  }
  return month ? match[2] + '/' + match[1] : match[3] + '/' + match[2] + '/' + match[1];
}

/** Hôm nay theo giờ Việt Nam, dạng 'yyyy-MM-dd' (en-CA cho đúng thứ tự năm-tháng-ngày). */
export function todayVn(now: number = Date.now()): string {
  return new Date(now).toLocaleDateString('en-CA', {timeZone: VN_ZONE});
}

function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/**
 * Lỗi của khoảng ngày theo đúng luật BE (DashboardPeriod.resolve), hay '' nếu
 * hợp lệ. Kiểm trước khi gửi để người dùng thấy ngay lý do, khỏi chờ 400.
 * Thiếu một đầu thì BE tự điền: thiếu "đến" là hôm nay, thiếu "từ" là 29 ngày
 * trước "đến" — nên chỉ còn phải kiểm các đầu đã chọn.
 */
export function rangeError(from: string, to: string, today: string): string {
  const end = to || today;
  if (to && to > today) {
    return 'dash.trend.errFuture';
  }
  if (from && from > end) {
    return from > today ? 'dash.trend.errFuture' : 'dash.trend.errOrder';
  }
  if (from && dayNumber(end) - dayNumber(from) + 1 > MAX_RANGE_DAYS) {
    return 'dash.trend.errTooLong';
  }
  return '';
}

/** Thời gian còn lại tới `expiresAt`, đo từ `generatedAt` của BE chứ không từ đồng hồ máy. */
export interface TimeLeft {
  key: string;
  count: number;
}

export function timeLeft(expiresAt: string | null | undefined, generatedAt: string | null | undefined): TimeLeft | null {
  const end = Date.parse(expiresAt ?? '');
  const start = Date.parse(generatedAt ?? '');
  if (isNaN(end) || isNaN(start)) {
    return null;
  }
  const diff = end - start;
  if (diff <= 0) {
    return {key: 'dash.left.passed', count: 0};
  }
  if (diff < HOUR_MS) {
    return {key: 'dash.left.underHour', count: 1};
  }
  // Dưới một ngày thì đếm giờ: "còn 0 ngày" không nói được gì.
  if (diff < DAY_MS) {
    return {key: 'dash.left.hours', count: Math.floor(diff / HOUR_MS)};
  }
  return {key: 'dash.left.days', count: Math.floor(diff / DAY_MS)};
}

/**
 * Khoá dịch cho lỗi của một phần. 404 khi KHÔNG lọc gì nghĩa là máy chủ chưa
 * có API này (BE chưa triển khai) — nói rõ để người dùng không tưởng dữ liệu
 * rỗng. 404 khi đang lọc theo bài/đợt là bài hay đợt đó không còn.
 */
export function sectionErrorKey(error: unknown, filtered: boolean = false): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 404) {
      return filtered ? 'dash.err.notFound' : 'dash.err.unavailable';
    }
    if (error.status === 0) {
      return 'common.networkError';
    }
  }
  return 'dash.err.failed';
}
