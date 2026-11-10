// Thanh tab chia một màn dài thành nhiều phần, theo mẫu tab của WAI-ARIA:
// một nút Tab vào thanh, mũi tên trái/phải để chuyển, Home/End về hai đầu.
// Component chỉ vẽ thanh và báo tab được chọn; phần nội dung do màn cha giữ,
// gắn id `<idPrefix>-panel-<key>` và aria-labelledby `<idPrefix>-tab-<key>`.

import {CommonModule} from '@angular/common';
import {Component, ElementRef, EventEmitter, Input, Output} from '@angular/core';

export interface ViewTab {
  key: string;
  label: string;
  /** Số nhỏ cạnh nhãn, ví dụ số việc đang chờ. null thì không hiện. */
  badge?: number | null;
}

@Component({
  selector: 'app-view-tabs',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './view-tabs.component.html',
  styleUrl: './view-tabs.component.scss'
})
export class ViewTabsComponent {
  @Input() tabs: ViewTab[] = [];
  @Input() active: string = '';
  @Input() idPrefix: string = 'view';
  @Input() label: string = '';
  @Output() activeChange = new EventEmitter<string>();

  constructor(private host: ElementRef<HTMLElement>) {
  }

  /**
   * Giữ nguyên nút theo key. Màn cha dựng mảng tab mới mỗi lần Angular soát
   * thay đổi (getter); không có trackBy thì mọi nút bị xoá và vẽ lại — chỉ cần
   * rê chuột qua biểu đồ là nút bị thay giữa lúc nhấn và lúc thả chuột, và
   * trình duyệt bỏ luôn cú click: bấm tab không chuyển được.
   */
  byKey(_: number, tab: ViewTab): string {
    return tab.key;
  }

  select(key: string): void {
    if (key !== this.active) {
      this.activeChange.emit(key);
    }
  }

  onKey(event: KeyboardEvent, index: number): void {
    const last = this.tabs.length - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = index === last ? 0 : index + 1;
        break;
      case 'ArrowLeft':
        next = index === 0 ? last : index - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.select(this.tabs[next].key);
    // Chuyển cả tiêu điểm theo, không thì người dùng bàn phím mất dấu tab đang chọn.
    const buttons = this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[next]?.focus();
  }
}
