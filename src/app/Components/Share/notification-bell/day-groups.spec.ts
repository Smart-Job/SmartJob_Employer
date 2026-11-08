// Chia thông báo theo ngày, giữ nguyên thứ tự backend trả.

import {NotificationItem} from '../../../Models/notification';
import {groupByDay} from './day-groups';

describe('groupByDay', () => {

  const now = new Date(2026, 10, 9, 9, 0).getTime();
  let next = 0;
  const item = (day: number, hour: number): NotificationItem => ({
    id: ++next, type: 'APPLICATION_SUBMITTED', targetType: 'APPLICATION', targetId: 1,
    title: 't', content: 'c', link: '', read: false, readAt: null,
    createdAt: new Date(2026, 10, day, hour, 0).toISOString()
  } as NotificationItem);

  it('hôm nay, hôm qua, rồi từng ngày cụ thể', () => {
    const groups = groupByDay([item(9, 8), item(9, 1), item(8, 22), item(6, 10), item(6, 9)], now);
    expect(groups.map(group => group.key)).toEqual(['today', 'yesterday', '2026-11-6']);
    expect(groups.map(group => group.items.length)).toEqual([2, 1, 2]);
  });

  it('qua nửa đêm đầu tháng vẫn nhận đúng hôm qua', () => {
    const first = new Date(2026, 11, 1, 7, 0).getTime();
    const yesterday = {...item(30, 23)};
    expect(groupByDay([yesterday], first)[0].key).toBe('yesterday');
  });

  it('mốc hỏng thì gộp vào nhóm đang mở', () => {
    const broken = {...item(9, 7), createdAt: 'x'};
    const groups = groupByDay([item(9, 8), broken], now);
    expect(groups.length).toBe(1);
    expect(groups[0].items.length).toBe(2);
  });

  it('danh sách rỗng thì không có nhóm nào', () => {
    expect(groupByDay([], now)).toEqual([]);
  });
});
