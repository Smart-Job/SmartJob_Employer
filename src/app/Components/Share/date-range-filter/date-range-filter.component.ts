// Ô lọc theo khoảng ngày: hai ô chọn ngày "Từ ngày – Đến ngày" đứng chung một
// cụm, dùng cho các màn danh sách (hồ sơ, lịch phỏng vấn, đơn thanh toán).
//
// Tách thành thành phần riêng có stylesheet riêng vì các màn danh sách đã sát
// ngân sách 8 kB cho mỗi stylesheet; thêm cụm này vào từng màn là vượt.
//
// Chỉ giữ và phát ra ngày 'yyyy-MM-dd'. Đổi sang mốc giờ gửi backend là việc
// của màn gọi (xem date-range.ts), vì mỗi API đặt tên trường khác nhau.

import {CommonModule} from '@angular/common';
import {Component, EventEmitter, Input, Output} from '@angular/core';
import {TranslateModule} from '@ngx-translate/core';

import {DatePickerComponent} from '../date-picker/date-picker.component';
import {DayRange} from './date-range';

@Component({
  selector: 'app-date-range-filter',
  standalone: true,
  imports: [CommonModule, TranslateModule, DatePickerComponent],
  templateUrl: './date-range-filter.component.html',
  styleUrl: './date-range-filter.component.scss'
})
export class DateRangeFilterComponent {

  @Input() from: string = '';
  @Input() to: string = '';
  /** Tên cụm cho trình đọc màn hình, ví dụ "Ngày nộp". */
  @Input() label: string = '';
  /** Ngày muộn nhất chọn được ('yyyy-MM-dd'), ví dụ hôm nay cho số liệu đã qua. Rỗng là không chặn. */
  @Input() max: string = '';

  @Output() rangeChange = new EventEmitter<DayRange>();

  setFrom(value: string): void {
    this.from = value;
    // Đầu mới nằm sau đầu cuối thì khoảng rỗng — bỏ đầu cuối đi, đừng gửi một
    // câu hỏi chắc chắn không có kết quả.
    if (value && this.to && this.to < value) {
      this.to = '';
    }
    this.emit();
  }

  setTo(value: string): void {
    this.to = value;
    this.emit();
  }

  private emit(): void {
    this.rangeChange.emit({from: this.from, to: this.to});
  }
}
