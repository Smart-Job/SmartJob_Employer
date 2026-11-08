// Đếm ngày còn lại tới một mốc — dùng chung cho hạn nhận hồ sơ (`expireDate`)
// và thời hạn hiển thị (`paidUntil`) của tin.
//
// VÌ SAO ĐẾM THEO NGÀY LỊCH chứ không chia mili giây cho 24 giờ: hạn là 23:59
// thứ Sáu mà bây giờ là 9:00 thứ Năm thì còn 39 tiếng — chia rồi làm tròn lên
// ra "còn 2 ngày", trong khi người đọc nhìn lịch thấy đúng là "mai". Đếm từ đầu
// ngày tới đầu ngày thì con số khớp với tờ lịch.

const DAY_MS = 86400000;

function startOfDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/**
 * Số ngày lịch từ hôm nay tới mốc `iso`.
 *
 *   null  — không có mốc, hoặc chuỗi không đọc được.
 *   -1    — mốc đã qua (kể cả qua vài phút trong hôm nay).
 *   0     — hôm nay là ngày cuối, mốc vẫn còn ở phía trước.
 *   N > 0 — còn N ngày.
 */
export function daysLeft(iso?: string | null, now: number = Date.now()): number | null {
  if (!iso) {
    return null;
  }
  const time = Date.parse(iso);
  if (isNaN(time)) {
    return null;
  }
  if (time <= now) {
    return -1;
  }
  // Làm tròn chứ không cắt: ngày đổi giờ mùa hè dài 23 hoặc 25 tiếng.
  return Math.round((startOfDay(time) - startOfDay(now)) / DAY_MS);
}

/** Khoá dịch tương ứng với kết quả của daysLeft, kèm tham số `count`. */
export function daysLeftKey(left: number | null, prefix: string): string {
  if (left === null) {
    return '';
  }
  if (left < 0) {
    return prefix + '.passed';
  }
  return prefix + (left === 0 ? '.today' : '.days');
}
