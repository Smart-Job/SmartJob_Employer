// Đổi ngày 'yyyy-MM-dd' của ô chọn ngày thành mốc thời gian gửi lên backend.
//
// Backend đọc các trường from/to, appliedFrom/appliedTo thành Instant (ISO-8601
// có múi giờ), nên KHÔNG gửi thẳng 'yyyy-MM-dd' — chuỗi đó là 'Invalid request
// body'. Ngày được hiểu theo giờ máy người dùng: "ngày 05/11" là từ 00:00 tới
// hết 23:59:59.999 của ngày đó ở chỗ họ đang ngồi, rồi mới đổi sang UTC.

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Đọc 'yyyy-MM-dd' thành ba số; sai dạng hoặc ngày không có thật thì null. */
function parts(day: string | null | undefined): [number, number, number] | null {
  const match = DAY_PATTERN.exec(day ?? '');
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const check = new Date(year, month - 1, date);
  // new Date tự tràn 31/02 sang tháng 3; so lại để loại những ngày như thế.
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== date) {
    return null;
  }
  return [year, month, date];
}

/** Ngày lấy từ đường dẫn có hợp lệ không, để ?from=abc không lọt vào thân yêu cầu. */
export function isDay(value: string | null | undefined): value is string {
  return parts(value) !== null;
}

/** Đầu ngày theo giờ máy, dạng ISO. Rỗng hoặc sai dạng thì null để bên gọi bỏ trường. */
export function startOfDay(day: string | null | undefined): string | null {
  const p = parts(day);
  return p ? new Date(p[0], p[1] - 1, p[2], 0, 0, 0, 0).toISOString() : null;
}

/**
 * Cuối ngày theo giờ máy, dạng ISO. Lấy 23:59:59.999 chứ không lấy 00:00 của
 * ngày đó: chọn "đến 05/11" mà gửi 00:00 thì mất trọn ngày 05/11.
 */
export function endOfDay(day: string | null | undefined): string | null {
  const p = parts(day);
  return p ? new Date(p[0], p[1] - 1, p[2], 23, 59, 59, 999).toISOString() : null;
}

/** Hai đầu khoảng ngày, dạng 'yyyy-MM-dd'; rỗng là không chặn đầu đó. */
export interface DayRange {
  from: string;
  to: string;
}
