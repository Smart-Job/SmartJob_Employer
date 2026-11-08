// Chia thông báo theo ngày: Hôm nay / Hôm qua / một ngày cụ thể.
//
// Danh sách dài chỉ có "5 giờ trước", "2 ngày trước" thì mắt phải đọc từng
// dòng mới biết mình đã lướt tới đâu. Một dòng tiêu đề mỗi ngày cho mắt chỗ
// dừng, và tách được "việc của hôm nay" khỏi phần còn lại.
//
// Giữ nguyên thứ tự backend trả (mới nhất trước) — chỉ chèn tiêu đề khi sang
// ngày khác, không sắp xếp lại.

import {NotificationItem} from '../../../Models/notification';

export interface DayGroup {
  /** 'today', 'yesterday', hoặc 'yyyy-mm-dd' theo giờ máy. */
  key: string;
  /** Mốc đại diện của nhóm, để định dạng ngày khi không phải hôm nay / hôm qua. */
  time: number;
  items: NotificationItem[];
}

function dayKey(time: number): string {
  const date = new Date(time);
  return date.getFullYear() + '-' + (date.getMonth() + 1) + '-' + date.getDate();
}

export function groupByDay(items: NotificationItem[], now: number = Date.now()): DayGroup[] {
  const today = dayKey(now);
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = dayKey(yesterdayDate.getTime());

  const groups: DayGroup[] = [];
  for (const item of items) {
    const parsed = Date.parse(item.createdAt);
    // Mốc hỏng thì gộp vào nhóm đang mở chứ không dựng một nhóm "ngày lạ".
    const time = isNaN(parsed) ? (groups[groups.length - 1]?.time ?? now) : parsed;
    const raw = dayKey(time);
    const key = raw === today ? 'today' : raw === yesterday ? 'yesterday' : raw;
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.items.push(item);
    } else {
      groups.push({key: key, time: time, items: [item]});
    }
  }
  return groups;
}
