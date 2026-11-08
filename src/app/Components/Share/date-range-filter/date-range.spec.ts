// Đổi ngày của ô chọn ngày thành mốc ISO gửi backend.

import {
  createdRange,
  dayEndExclusiveLocal,
  dayRangeFrom,
  dayStartLocal,
  endOfDay,
  isDay,
  startOfDay
} from './date-range';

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

  // Khoảng mới (createdFrom/createdTo): Đến LOẠI TRỪ, chuỗi giữ độ lệch giờ máy.
  // Không viết cứng '+07:00' để spec chạy được trên máy ở múi giờ khác.
  const LOCAL = /^\d{4}-\d{2}-\d{2}T00:00:00[+-]\d{2}:\d{2}$/;

  it('khoảng mới: Từ là 00:00 ngày đó, Đến là 00:00 ngày HÔM SAU, kèm độ lệch', () => {
    const from = dayStartLocal('2026-11-01')!;
    const to = dayEndExclusiveLocal('2026-11-08')!;
    expect(from).toMatch(LOCAL);
    expect(from.startsWith('2026-11-01T')).toBeTrue();
    expect(to.startsWith('2026-11-09T')).toBeTrue();
    expect(Date.parse(from)).toBe(new Date(2026, 10, 1).getTime());
    expect(Date.parse(to)).toBe(new Date(2026, 10, 9).getTime());
  });

  it('khoảng mới: cuối năm tràn sang năm sau; cùng một ngày vẫn có From trước To', () => {
    expect(dayEndExclusiveLocal('2026-12-31')!.startsWith('2027-01-01T')).toBeTrue();
    const range = createdRange({from: '2026-11-05', to: '2026-11-05'});
    expect(Date.parse(range.createdFrom!)).toBeLessThan(Date.parse(range.createdTo!));
  });

  it('createdRange: đầu trống hoặc sai dạng thì vắng hẳn khỏi kết quả', () => {
    expect(createdRange({from: '', to: ''})).toEqual({});
    expect(Object.keys(createdRange({from: '2026-11-01', to: 'abc'}))).toEqual(['createdFrom']);
    expect(Object.keys(createdRange({from: '', to: '2026-11-01'}))).toEqual(['createdTo']);
  });

  it('dayRangeFrom: ngày sai dạng bị bỏ, khoảng ngược thì bỏ đầu cuối', () => {
    expect(dayRangeFrom('2026-11-01', '2026-11-08')).toEqual({from: '2026-11-01', to: '2026-11-08'});
    expect(dayRangeFrom('2026-11-08', '2026-11-01')).toEqual({from: '2026-11-08', to: ''});
    expect(dayRangeFrom('abc', '2026-11-01')).toEqual({from: '', to: '2026-11-01'});
    expect(dayRangeFrom(null, null)).toEqual({from: '', to: ''});
  });
});
