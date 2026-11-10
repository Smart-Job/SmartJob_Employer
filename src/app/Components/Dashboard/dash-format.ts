// Hàm dùng chung cho các phần của màn tổng quan: giờ Việt Nam, số theo ngôn
// ngữ, thời gian còn lại, kiểm tra khoảng ngày, và đọc lỗi của từng phần.
//
// Vì sao ép múi giờ Asia/Ho_Chi_Minh thay vì để giờ máy: BE gom số liệu theo
// ngày lịch Việt Nam (DashboardPeriod.ZONE). Người dùng mở máy ở múi khác mà
// hiện theo giờ máy thì "hồ sơ nộp lúc 23:30" nhảy sang ngày hôm sau, lệch với
// cột biểu đồ BE đã đếm.

import {HttpErrorResponse} from '@angular/common/http';

import {clockText, dateText, dateTimeText} from '../../Services/dateText';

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

// Khuôn ngày cố định dd/MM/yyyy (xem Services/dateText), chỉ ép múi giờ Việt Nam.
// Tham số lang giữ lại cho chữ ký cũ; khuôn ngày không còn theo ngôn ngữ.

/** Ngày giờ theo giờ Việt Nam, ví dụ 09/11/2026 10:00. */
export function vnDateTime(iso: string | null | undefined, _lang?: string | null): string {
  return dateTimeText(iso, VN_ZONE);
}

/** Chỉ giờ phút theo giờ Việt Nam, dùng cho giờ kết thúc buổi phỏng vấn. */
export function vnTime(iso: string | null | undefined, _lang?: string | null): string {
  return clockText(iso, VN_ZONE);
}

export function vnDate(iso: string | null | undefined, _lang?: string | null): string {
  return dateText(iso, VN_ZONE);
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

/** Ngày 'yyyy-MM-dd' cộng/trừ `days` ngày lịch — tính trên số ngày, không qua giờ máy. */
export function shiftDay(day: string, days: number): string {
  const time = new Date((dayNumber(day) + days) * DAY_MS);
  return time.getUTCFullYear() + '-' + String(time.getUTCMonth() + 1).padStart(2, '0')
    + '-' + String(time.getUTCDate()).padStart(2, '0');
}

/** Các mốc nhanh của bộ lọc ngày. */
export const QUICK_RANGES = ['today', 'last7', 'last30', 'thisMonth'] as const;
export type QuickRange = typeof QUICK_RANGES[number];

/**
 * Khoảng ngày của một mốc nhanh, tính trên `today` là ngày Việt Nam (todayVn),
 * không cắt chuỗi từ toISOString() — làm thế thì trước 7 giờ sáng sẽ ra hôm qua.
 * 7 ngày = hôm nay lùi 6 ngày đến hôm nay; 30 ngày = lùi 29 ngày.
 */
export function quickRange(key: QuickRange, today: string): {from: string; to: string} {
  switch (key) {
    case 'today':
      return {from: today, to: today};
    case 'last7':
      return {from: shiftDay(today, -6), to: today};
    case 'last30':
      return {from: shiftDay(today, -29), to: today};
    case 'thisMonth':
      return {from: today.slice(0, 8) + '01', to: today};
  }
}

/**
 * Lỗi khi bấm Áp dụng: phải chọn đủ cả hai ô (hoặc bỏ trống cả hai để BE lấy
 * 30 ngày gần nhất), rồi mới tới luật khoảng ngày của BE.
 */
export function applyRangeError(from: string, to: string, today: string): string {
  if (!!from !== !!to) {
    return 'dash.trend.errBoth';
  }
  return rangeError(from, to, today);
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
 * Khoá dịch cho lỗi của một phần. Lỗi mạng hay lỗi máy chủ đều báo lỗi, không
 * bao giờ hiện thành số 0 (số 0 chỉ đến từ HTTP 200). 404 khi KHÔNG lọc gì nghĩa là máy chủ chưa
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
    // 400: tham số không hợp lệ — bộ lọc vẫn giữ nguyên để người dùng sửa.
    if (error.status === 400) {
      return 'dash.err.badRequest';
    }
    // 403: thiếu quyền / sai vai trò, chỉ báo ở phần bị lỗi.
    if (error.status === 403) {
      return 'dash.err.forbidden';
    }
  }
  return 'dash.err.failed';
}
