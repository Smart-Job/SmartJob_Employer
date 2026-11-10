// Hàm dùng chung của màn tổng quan: khoảng ngày theo luật BE, thời gian còn
// lại đo từ generatedAt, giờ Việt Nam, và lỗi từng phần.

import {HttpErrorResponse} from '@angular/common/http';

import {applicationsParams} from '../../Services/dashboardService';
import {
  applyRangeError, numText, quickRange, rangeError, sectionErrorKey, shiftDay, timeLeft, todayVn, vnDateTime
} from './dash-format';

describe('dash-format', () => {

  it('khoảng ngày: bỏ trống là hợp lệ, không quá hôm nay, đúng thứ tự, tối đa 366 ngày tính cả hai đầu', () => {
    const today = '2026-11-09';
    expect(rangeError('', '', today)).toBe('');
    expect(rangeError('2026-10-01', '2026-10-31', today)).toBe('');
    expect(rangeError('', '2026-11-10', today)).toBe('dash.trend.errFuture');
    expect(rangeError('2026-11-10', '', today)).toBe('dash.trend.errFuture');
    expect(rangeError('2026-10-31', '2026-10-01', today)).toBe('dash.trend.errOrder');
    // 2025-11-09 → 2026-11-09 là 366 ngày (cả hai đầu): BE nhận; lùi thêm một ngày thì không.
    expect(rangeError('2025-11-09', '2026-11-09', today)).toBe('');
    expect(rangeError('2025-11-08', '2026-11-09', today)).toBe('dash.trend.errTooLong');
    // Chỉ có "từ" thì "đến" là hôm nay.
    expect(rangeError('2025-11-08', '', today)).toBe('dash.trend.errTooLong');
  });

  it('Áp dụng: phải chọn đủ hai ô hoặc bỏ trống cả hai', () => {
    const today = '2026-11-09';
    expect(applyRangeError('', '', today)).toBe('');
    expect(applyRangeError('2026-11-01', '', today)).toBe('dash.trend.errBoth');
    expect(applyRangeError('', '2026-11-01', today)).toBe('dash.trend.errBoth');
    expect(applyRangeError('2026-11-09', '2026-11-09', today)).toBe('');
    expect(applyRangeError('2026-11-01', '2026-11-10', today)).toBe('dash.trend.errFuture');
  });

  it('mốc nhanh tính trên ngày lịch Việt Nam, kể cả qua đầu tháng/đầu năm', () => {
    expect(quickRange('today', '2026-11-09')).toEqual({from: '2026-11-09', to: '2026-11-09'});
    expect(quickRange('last7', '2026-11-09')).toEqual({from: '2026-11-03', to: '2026-11-09'});
    expect(quickRange('last30', '2026-11-09')).toEqual({from: '2026-10-11', to: '2026-11-09'});
    expect(quickRange('thisMonth', '2026-11-09')).toEqual({from: '2026-11-01', to: '2026-11-09'});
    expect(quickRange('last7', '2026-01-03')).toEqual({from: '2025-12-28', to: '2026-01-03'});
    expect(shiftDay('2028-03-01', -1)).toBe('2028-02-29');
    // 00:30 giờ Việt Nam ngày 01/12 vẫn là 30/11 theo UTC — mốc "Tháng này" phải là tháng 12.
    const today = todayVn(Date.parse('2026-11-30T17:30:00Z'));
    expect(quickRange('thisMonth', today)).toEqual({from: '2026-12-01', to: '2026-12-01'});
  });

  it('thời gian còn lại tính từ generatedAt chứ không từ đồng hồ máy', () => {
    const at = '2026-11-09T03:00:00Z';
    expect(timeLeft('2026-11-12T05:00:00Z', at)).toEqual({key: 'dash.left.days', count: 3});
    expect(timeLeft('2026-11-09T08:30:00Z', at)).toEqual({key: 'dash.left.hours', count: 5});
    expect(timeLeft('2026-11-09T03:20:00Z', at)).toEqual({key: 'dash.left.underHour', count: 1});
    expect(timeLeft('2026-11-09T02:00:00Z', at)).toEqual({key: 'dash.left.passed', count: 0});
    expect(timeLeft(null, at)).toBeNull();
  });

  it('giờ UTC hiện theo giờ Việt Nam, số theo vi-VN', () => {
    // 17:30 UTC là 00:30 ngày hôm sau ở Việt Nam.
    expect(vnDateTime('2026-11-08T17:30:00Z')).toContain('09/11/2026');
    expect(vnDateTime('2026-11-08T17:30:00Z')).toContain('00:30');
    expect(todayVn(Date.parse('2026-11-08T17:30:00Z'))).toBe('2026-11-09');
    expect(numText(1234)).toBe('1.234');
  });

  it('404 không lọc là API chưa có; 404 khi lọc bài/đợt là không tìm thấy', () => {
    const notFound = new HttpErrorResponse({status: 404});
    expect(sectionErrorKey(notFound)).toBe('dash.err.unavailable');
    expect(sectionErrorKey(notFound, true)).toBe('dash.err.notFound');
    expect(sectionErrorKey(new HttpErrorResponse({status: 500}))).toBe('dash.err.failed');
    expect(sectionErrorKey(new HttpErrorResponse({status: 400}))).toBe('dash.err.badRequest');
    expect(sectionErrorKey(new HttpErrorResponse({status: 403}))).toBe('dash.err.forbidden');
  });

  it('tham số biểu đồ: mặc định chỉ groupBy; đợt không đi một mình', () => {
    const base = {from: '', to: '', groupBy: 'DAY' as const, postId: null, recruitmentRound: null};
    expect(applicationsParams(base).toString()).toBe('groupBy=DAY');
    expect(applicationsParams({...base, recruitmentRound: 2}).toString()).toBe('groupBy=DAY');
    expect(applicationsParams({from: '2026-10-01', to: '2026-10-31', groupBy: 'MONTH', postId: 42, recruitmentRound: 2})
      .toString()).toBe('from=2026-10-01&to=2026-10-31&groupBy=MONTH&postId=42&recruitmentRound=2');
  });
});
