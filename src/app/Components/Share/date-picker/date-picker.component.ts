import {CommonModule} from '@angular/common';
import {Component, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output} from '@angular/core';
import {TranslateModule, TranslateService} from '@ngx-translate/core';
import {Subscription} from 'rxjs';

/** Một ô trong lưới ngày. `date` rỗng là ô đệm đầu/cuối tháng. */
interface DayCell {
  key: string;
  day: number;
  disabled: boolean;
  today: boolean;
}

/**
 * Ô chọn ngày tự vẽ.
 *
 *   <app-date-picker [(value)]="expireDate" [min]="today"></app-date-picker>
 *
 * `value` là chuỗi 'yyyy-MM-dd' — cùng định dạng <input type="date"> trả về,
 * nên thay thẳng được mà không phải sửa chỗ gửi dữ liệu đi.
 *
 * Tự vẽ thay vì dùng <input type="date"> vì mỗi trình duyệt vẽ một kiểu và
 * không theo được bộ màu của dự án. Dự án cũng chưa import thư viện UI nào,
 * kéo cả PrimeNG hay Material về chỉ để lấy một ô lịch thì không đáng.
 */
@Component({
  selector: 'app-date-picker',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './date-picker.component.html',
  styleUrl: './date-picker.component.scss'
})
export class DatePickerComponent implements OnInit, OnDestroy {

  /** Ngày đang chọn, dạng 'yyyy-MM-dd'. Rỗng là chưa chọn. */
  @Input() value: string = '';
  @Output() valueChange = new EventEmitter<string>();

  /** Không cho chọn trước ngày này, cũng dạng 'yyyy-MM-dd'. */
  @Input() min: string = '';

  @Input() placeholder: string = '';

  open: boolean = false;

  /** Tháng đang xem trong bảng lịch, không phải tháng của ngày đã chọn. */
  viewYear: number = new Date().getFullYear();
  viewMonth: number = new Date().getMonth();

  weekdays: string[] = [];
  monthLabel: string = '';
  cells: DayCell[] = [];

  private langChange?: Subscription;

  constructor(private translate: TranslateService) {
  }

  ngOnInit(): void {
    this.jumpToValue();
    this.rebuild();
    // Tên tháng và thứ lấy từ Intl theo ngôn ngữ đang dùng, nên đổi ngôn ngữ
    // là phải dựng lại nhãn.
    this.langChange = this.translate.onLangChange.subscribe(() => this.rebuild());
  }

  ngOnDestroy(): void {
    this.langChange?.unsubscribe();
  }

  /** Chuỗi hiện trên nút bấm: ngày đã chọn, hoặc chữ gợi ý khi chưa chọn. */
  get label(): string {
    if (!this.value) {
      return this.placeholder;
    }
    const date = this.parse(this.value);
    return date ? date.toLocaleDateString(this.locale(), {day: '2-digit', month: '2-digit', year: 'numeric'}) : this.value;
  }

  toggle(event: MouseEvent): void {
    // Chặn sự kiện nổi lên document, nếu không thì listener đóng bên dưới bắt
    // được ngay chính cú bấm này và đóng lại lập tức.
    event.stopPropagation();
    this.open = !this.open;
    if (this.open) {
      this.jumpToValue();
      this.rebuild();
    }
  }

  choose(cell: DayCell): void {
    if (cell.disabled) {
      return;
    }
    this.value = cell.key;
    this.valueChange.emit(cell.key);
    this.open = false;
  }

  clear(event: MouseEvent): void {
    event.stopPropagation();
    this.value = '';
    this.valueChange.emit('');
    this.open = false;
  }

  goToday(event: MouseEvent): void {
    event.stopPropagation();
    const now = new Date();
    this.viewYear = now.getFullYear();
    this.viewMonth = now.getMonth();
    this.rebuild();
  }

  shiftMonth(step: number, event: MouseEvent): void {
    event.stopPropagation();
    const moved = new Date(this.viewYear, this.viewMonth + step, 1);
    this.viewYear = moved.getFullYear();
    this.viewMonth = moved.getMonth();
    this.rebuild();
  }

  @HostListener('document:click')
  closeOnOutsideClick(): void {
    this.open = false;
  }

  @HostListener('document:keydown.escape')
  closeOnEscape(): void {
    this.open = false;
  }

  /** Mở bảng lịch thì nhảy tới tháng của ngày đã chọn cho khỏi phải lật. */
  private jumpToValue(): void {
    const date = this.parse(this.value);
    if (date) {
      this.viewYear = date.getFullYear();
      this.viewMonth = date.getMonth();
    }
  }

  private rebuild(): void {
    const locale = this.locale();

    this.monthLabel = new Date(this.viewYear, this.viewMonth, 1)
      .toLocaleDateString(locale, {month: 'long', year: 'numeric'});

    // Tuần bắt đầu từ thứ Hai. Lấy một Chủ nhật đã biết (04/01/1970) rồi cộng
    // dần, khỏi phải viết cứng tên thứ cho từng ngôn ngữ.
    this.weekdays = [1, 2, 3, 4, 5, 6, 0].map(weekday =>
      new Date(1970, 0, 4 + weekday).toLocaleDateString(locale, {weekday: 'short'}));

    const first = new Date(this.viewYear, this.viewMonth, 1);
    // getDay() trả 0 cho Chủ nhật; đổi sang 6 để Chủ nhật nằm cuối tuần.
    const lead = (first.getDay() + 6) % 7;
    const total = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();
    const minKey = this.min;
    const todayKey = this.toKey(new Date());

    this.cells = [];
    for (let i = 0; i < lead; i++) {
      this.cells.push({key: '', day: 0, disabled: true, today: false});
    }
    for (let day = 1; day <= total; day++) {
      const key = this.toKey(new Date(this.viewYear, this.viewMonth, day));
      this.cells.push({
        key,
        day,
        // So sánh chuỗi 'yyyy-MM-dd' là so sánh đúng thứ tự ngày, khỏi dựng
        // thêm đối tượng Date chỉ để đối chiếu.
        disabled: !!minKey && key < minKey,
        today: key === todayKey
      });
    }
  }

  private locale(): string {
    return this.translate.currentLang || this.translate.defaultLang || 'vi';
  }

  private parse(key: string): Date | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
      return null;
    }
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  /**
   * Định dạng theo giờ MÁY, không dùng toISOString: toISOString đổi sang UTC
   * nên ở múi giờ dương nó lùi mất một ngày.
   */
  private toKey(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }
}
