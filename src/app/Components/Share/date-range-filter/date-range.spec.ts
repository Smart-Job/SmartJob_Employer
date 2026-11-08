// Đổi ngày của ô chọn ngày thành mốc ISO gửi backend.

import {endOfDay, isDay, startOfDay} from './date-range';

describe('date-range', () => {

  it('đầu ngày và cuối ngày theo giờ máy', () => {
    expect(startOfDay('2026-11-05')).toBe(new Date(2026, 10, 5, 0, 0, 0, 0).toISOString());
    expect(endOfDay('2026-11-05')).toBe(new Date(2026, 10, 5, 23, 59, 59, 999).toISOString());
  });

  it('rỗng hoặc sai dạng thì null, để bên gọi bỏ trường đi', () => {
    for (const value of ['', null, undefined, '2026-1-5', '05/11/2026', '2026-02-30']) {
      expect(startOfDay(value)).withContext(String(value)).toBeNull();
      expect(endOfDay(value)).withContext(String(value)).toBeNull();
      expect(isDay(value)).withContext(String(value)).toBeFalse();
    }
    expect(isDay('2028-02-29')).toBeTrue();
  });
});
