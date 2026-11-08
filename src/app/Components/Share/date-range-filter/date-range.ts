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

/**
 * Khoảng ngày đọc từ đường dẫn: bỏ ngày sai dạng, và bỏ đầu cuối nếu nó đứng
 * trước đầu đầu — ai sửa tay ?from=&to= ngược thì cũng không gửi đi một khoảng
 * mà backend chắc chắn trả 400.
 */
export function dayRangeFrom(from: string | null | undefined, to: string | null | undefined): DayRange {
  const start = isDay(from) ? from : '';
  const end = isDay(to) && (!start || to >= start) ? to : '';
  return {from: start, to: end};
}

/* ---------- Khoảng mới: đầu cuối LOẠI TRỪ, giữ độ lệch giờ máy ---------- */
//
// Các khoảng mới của backend (createdFrom/createdTo, BaseFilter) so `>= From`
// và `< To`, khác khoảng cũ appliedFrom/appliedTo (lấy cả hai đầu, dùng
// startOfDay/endOfDay ở trên). Nên "đến 05/11" phải gửi 00:00 của NGÀY 06/11:
// gửi 23:59:59.999 thì hụt mili giây cuối, gửi 00:00 ngày 05/11 thì mất trọn
// ngày đó. Từ và Đến cùng một ngày vẫn hợp lệ vì Đến đã sang ngày sau, không bao
// giờ bằng Từ (backend trả 400 khi From không đứng TRƯỚC To).
//
// Giữ độ lệch giờ máy (+07:00) thay vì đổi sang Z để mốc gửi đi đọc ra đúng
// ngày người dùng đã chọn.

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 'yyyy-MM-ddTHH:mm:ss+07:00'. Độ lệch lấy theo chính ngày đó, phòng nơi có giờ mùa hè. */
function localIso(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const abs = Math.abs(offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    + `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    + `${offset >= 0 ? '+' : '-'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Đầu "Từ" (bao gồm) của khoảng mới: 00:00 giờ máy của ngày đó. Rỗng/sai dạng thì null. */
export function dayStartLocal(day: string | null | undefined): string | null {
  const p = parts(day);
  return p ? localIso(new Date(p[0], p[1] - 1, p[2])) : null;
}

/** Đầu "Đến" (loại trừ) của khoảng mới: 00:00 giờ máy của NGÀY HÔM SAU. Rỗng/sai dạng thì null. */
export function dayEndExclusiveLocal(day: string | null | undefined): string | null {
  const p = parts(day);
  // new Date tự tràn 31/12 sang 01/01 năm sau, nên cộng một ngày là đủ.
  return p ? localIso(new Date(p[0], p[1] - 1, p[2] + 1)) : null;
}

/** Cặp createdFrom/createdTo cho khoảng mới; đầu nào trống thì vắng hẳn khỏi kết quả. */
export function createdRange(range: DayRange): {createdFrom?: string; createdTo?: string} {
  const result: {createdFrom?: string; createdTo?: string} = {};
  const from = dayStartLocal(range.from);
  const to = dayEndExclusiveLocal(range.to);
  if (from) {
    result.createdFrom = from;
  }
  if (to) {
    result.createdTo = to;
  }
  return result;
}
