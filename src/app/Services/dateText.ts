// Cách hiện ngày giờ cho người dùng, dùng chung cho mọi màn.
//
// Người dùng muốn MỌI ngày đều đọc là ngày/tháng/năm (dd/MM/yyyy), bất kể
// ngôn ngữ ứng dụng hay ngôn ngữ trình duyệt. toLocaleString không giữ được
// điều đó: 'vi-VN' đặt giờ TRƯỚC ngày ("10:00 09/11/2026"), 'en-US' đảo thành
// tháng/ngày. Nên ở đây chỉ mượn Intl để tách ra từng phần (theo đúng múi giờ),
// rồi tự ghép lại theo một khuôn cố định.
//
// Chỉ để HIỆN. Giá trị gửi lên API không đi qua file này.

import {localeOf} from './textFormat';

/** Ngày lịch trần 'yyyy-MM-dd' — không có giờ, không được đổi múi giờ. */
const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

interface Parts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Tách một mốc thời gian thành từng phần. `timeZone` bỏ trống là giờ máy.
 * Chuỗi 'yyyy-MM-dd' được đọc như ngày lịch: `new Date('2026-11-10')` là nửa
 * đêm UTC, ở múi giờ âm nó lùi về hôm trước.
 */
function partsOf(value: string | Date | null | undefined, timeZone?: string): Parts | null {
  if (value == null || value === '') {
    return null;
  }
  if (typeof value === 'string') {
    const day = CALENDAR_DAY.exec(value);
    if (day) {
      return {year: day[1], month: day[2], day: day[3], hour: '00', minute: '00'};
    }
  }
  const time = value instanceof Date ? value : new Date(value);
  if (isNaN(time.getTime())) {
    return null;
  }
  if (!timeZone) {
    return {
      year: String(time.getFullYear()),
      month: pad(time.getMonth() + 1),
      day: pad(time.getDate()),
      hour: pad(time.getHours()),
      minute: pad(time.getMinutes())
    };
  }
  const found: Record<string, string> = {};
  new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(time).forEach(part => found[part.type] = part.value);
  return {
    year: found['year'],
    month: found['month'],
    day: found['day'],
    // Vài bản Intl cũ vẫn in "24" cho nửa đêm dù đã xin h23.
    hour: found['hour'] === '24' ? '00' : found['hour'],
    minute: found['minute']
  };
}

/** dd/MM/yyyy. Không đọc được thì trả ''. */
export function dateText(value: string | Date | null | undefined, timeZone?: string): string {
  const p = partsOf(value, timeZone);
  return p ? `${p.day}/${p.month}/${p.year}` : '';
}

/** dd/MM/yyyy HH:mm (24 giờ). */
export function dateTimeText(value: string | Date | null | undefined, timeZone?: string): string {
  const p = partsOf(value, timeZone);
  return p ? `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}` : '';
}

/** HH:mm (24 giờ). */
export function clockText(value: string | Date | null | undefined, timeZone?: string): string {
  const p = partsOf(value, timeZone);
  return p ? `${p.hour}:${p.minute}` : '';
}

/** MM/yyyy, cho các chỗ gom theo tháng. */
export function monthText(value: string | Date | null | undefined, timeZone?: string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}$/.test(value)) {
    return value.slice(5) + '/' + value.slice(0, 4);
  }
  const p = partsOf(value, timeZone);
  return p ? `${p.month}/${p.year}` : '';
}

/** Ngôn ngữ để đặt TÊN thứ — chỉ tên thứ theo ngôn ngữ, khuôn ngày vẫn cố định. */
export function weekdayLocale(lang: string | null | undefined): string {
  return localeOf(lang);
}

/** Tên thứ trong tuần theo ngôn ngữ ứng dụng ("Thứ Ba" / "Tuesday"). */
export function weekdayText(value: string | Date | null | undefined, lang: string | null | undefined,
                            style: 'long' | 'short' = 'long', timeZone?: string): string {
  if (value == null || value === '') {
    return '';
  }
  let time: Date;
  const day = typeof value === 'string' ? CALENDAR_DAY.exec(value) : null;
  if (day) {
    time = new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
  } else {
    time = value instanceof Date ? value : new Date(value);
  }
  if (isNaN(time.getTime())) {
    return '';
  }
  return time.toLocaleDateString(weekdayLocale(lang), {weekday: style, ...(timeZone && !day ? {timeZone} : {})});
}
