// Dãy lọc trong bảng thông báo: "Chưa đọc" và loại đối tượng (hồ sơ, phỏng
// vấn, tin đăng, gói dịch vụ) — đúng hai trường notifications/search nhận.
//
// Tách thành thành phần riêng có stylesheet riêng vì stylesheet của chuông đã
// quá dày, thêm vào đó là vượt ngân sách 8 kB mỗi thành phần.
//
// Không giữ trạng thái: đọc và ghi thẳng bộ lọc ở NotificationHub, để đóng
// mở bảng hay chuyển màn (cột menu dựng lại) vẫn giữ nguyên lựa chọn.

import {CommonModule} from '@angular/common';
import {Component} from '@angular/core';
import {TranslateModule} from '@ngx-translate/core';

import {NotificationTargetType} from '../../../Models/notification';
import {NotificationHub} from '../../../Services/notificationHub';

/** Thứ tự chip, theo tần suất nhà tuyển dụng gặp: hồ sơ nhiều nhất. */
const TYPES: NotificationTargetType[] = ['APPLICATION', 'INTERVIEW', 'POST', 'SUBSCRIPTION'];

@Component({
  selector: 'app-notification-filter',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './notification-filter.component.html',
  styleUrl: './notification-filter.component.scss'
})
export class NotificationFilterComponent {

  readonly types = TYPES;

  constructor(public hub: NotificationHub) {
  }

  toggleUnread(): void {
    this.hub.setFilter(!this.hub.unreadOnly(), this.hub.targetType());
  }

  /** Bấm lại đúng loại đang chọn là bỏ lọc loại, như dãy trạng thái ở các màn khác. */
  pickType(type: NotificationTargetType | null): void {
    this.hub.setFilter(this.hub.unreadOnly(), type === this.hub.targetType() ? null : type);
  }
}
