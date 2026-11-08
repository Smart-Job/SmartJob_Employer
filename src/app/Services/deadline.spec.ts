// Đếm ngày theo tờ lịch, không theo số giờ chia 24.

import {daysLeft, daysLeftKey} from './deadline';

describe('daysLeft', () => {

  // 9:00 sáng thứ Hai 09/11/2026, giờ máy.
  const now = new Date(2026, 10, 9, 9, 0).getTime();
  const at = (day: number, hour: number) => new Date(2026, 10, day, hour, 0).toISOString();

  it('mốc ở ngày mai thì là 1, dù chỉ còn vài giờ', () => {
    expect(daysLeft(at(10, 1), now)).toBe(1);
  });

  it('hạn 23:59 ngày kia là 2, không làm tròn lên thành 3', () => {
    expect(daysLeft(at(11, 23), now)).toBe(2);
  });

  it('còn trong hôm nay là 0, đã qua là -1', () => {
    expect(daysLeft(at(9, 18), now)).toBe(0);
    expect(daysLeft(at(9, 8), now)).toBe(-1);
    expect(daysLeft(at(1, 8), now)).toBe(-1);
  });

  it('không có mốc hoặc mốc hỏng thì null', () => {
    expect(daysLeft(undefined, now)).toBeNull();
    expect(daysLeft('', now)).toBeNull();
    expect(daysLeft('không phải ngày', now)).toBeNull();
  });

  it('chọn đúng khoá dịch', () => {
    expect(daysLeftKey(null, 'x')).toBe('');
    expect(daysLeftKey(-1, 'x')).toBe('x.passed');
    expect(daysLeftKey(0, 'x')).toBe('x.today');
    expect(daysLeftKey(5, 'x')).toBe('x.days');
  });
});
