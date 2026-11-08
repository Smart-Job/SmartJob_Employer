// Chuông thông báo trong cột menu: huy hiệu số chưa đọc và bảng danh sách mở
// ra từ nó.
//
// Thành phần này KHÔNG giữ dữ liệu. Danh sách, số chưa đọc và kết nối realtime
// đều nằm ở NotificationHub — một bản duy nhất cho cả ứng dụng. Cột menu được
// dựng lại ở mỗi lần chuyển màn, nên nếu chuông tự giữ dữ liệu thì mỗi lần
// chuyển trang là mất hết và mở thêm một kết nối mới.
//
// Nút phải theo được cả ba dạng của cột menu — cột mở, cột thu gọn thành ô
// vuông, và thanh ngang ở khổ hẹp — nên nó nhận vào cờ collapsed thay vì tự
// đoán, đúng như .header-logout bên cạnh.

import {CommonModule} from '@angular/common';
import {Component, ElementRef, HostListener, Input, OnInit, ViewChild, computed} from '@angular/core';
import {TranslateModule, TranslateService} from '@ngx-translate/core';
import {NotificationItem} from '../../../Models/notification';
import {NotificationHub} from '../../../Services/notificationHub';
import {DayGroup, groupByDay} from './day-groups';
import {NotificationFilterComponent} from './notification-filter.component';

/** Quá số này thì huy hiệu thôi đếm chính xác, vì chỗ chỉ đủ hai chữ số. */
const BADGE_MAX = 99;

const MINUTE = 60000;
const HOUR = 3600000;
const DAY = 86400000;

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [CommonModule, TranslateModule, NotificationFilterComponent],
  templateUrl: './notification-bell.component.html',
  styleUrl: './notification-bell.component.scss'
})
export class NotificationBellComponent implements OnInit {

  /** Cột menu đang thu gọn: nút thành ô vuông và nhãn chữ ẩn đi. */
  @Input() collapsed: boolean = false;

  open: boolean = false;

  @ViewChild('box') box?: ElementRef<HTMLElement>;

  constructor(public hub: NotificationHub, private translate: TranslateService) {
  }

  /**
   * Thông báo chia theo ngày. computed để chỉ chia lại khi danh sách đổi, không
   * phải ở mỗi vòng vẽ lại của cả cột menu.
   */
  readonly groups = computed(() => groupByDay(this.hub.items()));

  /** Tiêu đề một nhóm: "Hôm nay", "Hôm qua", hoặc thứ + ngày tháng. */
  dayLabel(group: DayGroup): string {
    if (group.key === 'today' || group.key === 'yesterday') {
      return this.translate.instant('notif.' + group.key);
    }
    return new Date(group.time).toLocaleDateString(
      (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN',
      {weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric'});
  }

  ngOnInit() {
    // Gọi mỗi lần cột menu được dựng; hub tự bỏ qua lần thứ hai trở đi.
    this.hub.start();
  }

  get badge(): string {
    const count = this.hub.unreadCount();
    return count > BADGE_MAX ? BADGE_MAX + '+' : String(count);
  }

  toggle(): void {
    this.open = !this.open;
    // Mở bảng mà dòng realtime đang đứt thì danh sách trên màn có thể đã cũ:
    // lấy lại cho chắc. Còn đang nối thì nó vốn đã đúng tới từng giây.
    if (this.open && !this.hub.live()) {
      this.hub.reload();
    }
  }

  @HostListener('document:pointerdown', ['$event'])
  onOutside(event: Event): void {
    if (!this.open) {
      return;
    }
    if (!this.box?.nativeElement.contains(event.target as Node)) {
      this.open = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.open = false;
  }

  pick(item: NotificationItem): void {
    this.open = false;
    this.hub.open(item);
  }

  /** Xoá không được đóng bảng và không được tính là đã bấm vào thông báo. */
  drop(event: Event, item: NotificationItem): void {
    event.stopPropagation();
    this.hub.remove(item);
  }

  /**
   * "5 phút trước" thay vì một dấu thời gian đầy đủ: thông báo đáng đọc là
   * thông báo vừa tới, mà cái đó thì khoảng cách nói rõ hơn ngày tháng.
   */
  timeText(value: string): string {
    const time = new Date(value).getTime();
    if (Number.isNaN(time)) {
      return '';
    }
    const gap = Date.now() - time;

    if (gap < MINUTE) {
      return this.translate.instant('notif.justNow');
    }
    if (gap < HOUR) {
      return this.translate.instant('notif.minutes', {count: Math.floor(gap / MINUTE)});
    }
    if (gap < DAY) {
      return this.translate.instant('notif.hours', {count: Math.floor(gap / HOUR)});
    }
    if (gap < 7 * DAY) {
      return this.translate.instant('notif.days', {count: Math.floor(gap / DAY)});
    }
    // Quá một tuần thì khoảng cách thành vô nghĩa ("37 ngày trước"), lúc đó
    // ngày tháng mới là thứ đọc được.
    return new Date(time).toLocaleDateString(
      (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN',
      {day: '2-digit', month: '2-digit', year: 'numeric'});
  }
}
