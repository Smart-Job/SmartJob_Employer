// Mọi ngày hiện ra đều là dd/MM/yyyy (kèm HH:mm khi có giờ), không theo ngôn ngữ.

import {clockText, dateText, dateTimeText, monthText, weekdayText} from './dateText';

describe('dateText', () => {

  it('ngày lịch trần giữ nguyên ngày, không lệch múi giờ', () => {
    expect(dateText('2026-03-07')).toBe('07/03/2026');
    expect(monthText('2026-03')).toBe('03/2026');
  });

  it('mốc giờ theo múi giờ chỉ định, 24 giờ', () => {
    expect(dateTimeText('2026-11-08T17:30:00Z', 'Asia/Ho_Chi_Minh')).toBe('09/11/2026 00:30');
    expect(clockText('2026-11-08T07:05:00Z', 'Asia/Ho_Chi_Minh')).toBe('14:05');
    expect(dateText('2026-11-08T17:30:00Z', 'Asia/Ho_Chi_Minh')).toBe('09/11/2026');
  });

  it('không có múi giờ thì theo giờ máy', () => {
    const local = new Date(2026, 0, 2, 3, 4);
    expect(dateTimeText(local)).toBe('02/01/2026 03:04');
  });

  it('rỗng hoặc không đọc được thì trả chuỗi rỗng', () => {
    expect(dateText('')).toBe('');
    expect(dateText(null)).toBe('');
    expect(dateTimeText('không phải ngày')).toBe('');
  });

  it('tên thứ theo ngôn ngữ ứng dụng', () => {
    expect(weekdayText('2026-11-10', 'en')).toBe('Tuesday');
    expect(weekdayText('2026-11-10', 'en', 'short')).toBe('Tue');
  });
});
