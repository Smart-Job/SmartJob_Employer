import {CommonModule} from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  forwardRef,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  ViewChild
} from '@angular/core';
import {ControlValueAccessor, NG_VALUE_ACCESSOR} from '@angular/forms';
import {TranslateModule, TranslateService} from '@ngx-translate/core';
import {Subscription} from 'rxjs';

import {ComboboxComponent, ComboOption} from '../combobox/combobox.component';

/** Một ô trong lưới ngày. `key` rỗng là ô đệm đầu/cuối tháng. */
export interface DayCell {
  key: string;
  day: number;
  disabled: boolean;
  today: boolean;
}

/** Một ô trong lưới tháng (chế độ `month`). */
export interface MonthCell {
  key: string;
  name: string;
  disabled: boolean;
  current: boolean;
}

export type DatePickerMode = 'date' | 'datetime' | 'month';

/** Giờ mặc định khi chọn ngày ở chế độ `datetime` mà chưa có giờ. */
const DEFAULT_TIME = '09:00';

let nextId = 0;

/**
 * Ô chọn ngày tự vẽ — mọi ngày hiện ra đều là ngày/tháng/năm.
 *
 *   <app-date-picker [(value)]="expireDate" [min]="today"></app-date-picker>
 *   <app-date-picker name="startsAt" mode="datetime" [(ngModel)]="startsAt"></app-date-picker>
 *   <app-date-picker mode="month" [(value)]="month"></app-date-picker>
 *
 * Giá trị giữ đúng dạng của ô nhập gốc mà nó thay, nên chỗ gửi dữ liệu đi
 * không phải sửa gì:
 *   - `date`     'yyyy-MM-dd'        (như type="date"),           hiện dd/MM/yyyy
 *   - `datetime` 'yyyy-MM-ddTHH:mm'  (như type="datetime-local"), hiện dd/MM/yyyy HH:mm
 *   - `month`    'yyyy-MM'           (như type="month"),          hiện MM/yyyy
 * `min` / `max` dùng cùng dạng với `value`.
 *
 * Tự vẽ thay vì dùng ô nhập gốc vì ô gốc hiện ngày theo ngôn ngữ trình duyệt
 * (máy tiếng Anh ra tháng/ngày/năm) và không theo được bộ màu của dự án.
 *
 * Dùng được cả `[(value)]` lẫn `[(ngModel)]` / `name` / `[disabled]`
 * (ControlValueAccessor).
 */
@Component({
  selector: 'app-date-picker',
  standalone: true,
  imports: [CommonModule, TranslateModule, ComboboxComponent],
  templateUrl: './date-picker.component.html',
  styleUrl: './date-picker.component.scss',
  providers: [{provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DatePickerComponent), multi: true}]
})
export class DatePickerComponent implements OnInit, OnChanges, OnDestroy, ControlValueAccessor {

  /** Giá trị đang chọn, dạng theo `mode`. Rỗng là chưa chọn. */
  @Input() value: string = '';
  @Output() valueChange = new EventEmitter<string>();

  @Input() mode: DatePickerMode = 'date';

  /** Không cho chọn trước / sau mốc này, cùng dạng với `value`. */
  @Input() min: string = '';
  @Input() max: string = '';

  @Input() placeholder: string = '';

  /** id gắn lên nút bấm, để `<label for>` trỏ tới được. */
  @Input() inputId: string = '';

  /** Tên ô cho trình đọc màn hình, ví dụ "Ngày bắt đầu". */
  @Input() ariaLabel: string = '';

  @Input() disabled: boolean = false;

  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;

  open: boolean = false;

  /** Tháng (và năm) đang xem trong bảng, không phải của ngày đã chọn. */
  viewYear: number = new Date().getFullYear();
  viewMonth: number = new Date().getMonth();

  weekdays: string[] = [];
  monthLabel: string = '';
  cells: DayCell[] = [];
  months: MonthCell[] = [];

  readonly hours: string[] = Array.from({length: 24}, (_, i) => pad(i));
  readonly minutes: string[] = Array.from({length: 60}, (_, i) => pad(i));
  readonly hourOptions: ComboOption[] = this.hours.map(h => ({value: h, label: h}));
  readonly minuteOptions: ComboOption[] = this.minutes.map(m => ({value: m, label: m}));

  readonly panelId = 'dp-panel-' + (++nextId);

  private langChange?: Subscription;
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor(private translate: TranslateService, private host: ElementRef<HTMLElement>) {
  }

  ngOnInit(): void {
    this.jumpToValue();
    this.rebuild();
    // Tên tháng và thứ lấy từ Intl theo ngôn ngữ đang dùng, nên đổi ngôn ngữ
    // là phải dựng lại. Khuôn ngày trên nút thì cố định, không theo ngôn ngữ.
    this.langChange = this.translate.onLangChange.subscribe(() => this.rebuild());
  }

  ngOnChanges(): void {
    // min/max đổi (ví dụ ngày bắt đầu đổi kéo theo trần của hạn trả lời) thì
    // các ô bị khoá cũng phải đổi theo.
    this.rebuild();
  }

  ngOnDestroy(): void {
    this.langChange?.unsubscribe();
  }

  /* ---------- ControlValueAccessor ---------- */

  writeValue(value: string | null | undefined): void {
    this.value = value ?? '';
    this.jumpToValue();
    this.rebuild();
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) {
      this.open = false;
    }
  }

  /* ---------- Hiển thị ---------- */

  /** Chuỗi hiện trên nút bấm, luôn dd/MM/yyyy dù ngôn ngữ nào. */
  get label(): string {
    return this.value ? formatValue(this.value, this.mode) : this.placeholder;
  }

  /** Tên đọc cho trình đọc màn hình: tên ô, rồi giá trị (hoặc "chưa chọn"). */
  get triggerLabel(): string {
    const name = this.ariaLabel || this.placeholder || this.translate.instant('datePicker.choose');
    const current = this.value
      ? formatValue(this.value, this.mode)
      : this.translate.instant('datePicker.empty');
    return name + ': ' + current;
  }

  get pickedDay(): string {
    return this.value.slice(0, 10);
  }

  get pickedMonth(): string {
    return this.value.slice(0, 7);
  }

  get hour(): string {
    return this.mode === 'datetime' && this.value.length >= 16 ? this.value.slice(11, 13) : '';
  }

  get minute(): string {
    return this.mode === 'datetime' && this.value.length >= 16 ? this.value.slice(14, 16) : '';
  }

  /** Nhãn đọc cho từng ô ngày: dd/MM/yyyy, để trình đọc không chỉ đọc "12". */
  dayLabel(cell: DayCell): string {
    return formatValue(cell.key, 'date');
  }

  /* ---------- Thao tác ---------- */

  toggle(): void {
    if (this.disabled) {
      return;
    }
    if (this.open) {
      this.close();
      return;
    }
    this.open = true;
    this.jumpToValue();
    this.rebuild();
    this.focusInPanel();
  }

  choose(cell: DayCell): void {
    if (cell.disabled || !cell.key) {
      return;
    }
    if (this.mode === 'datetime') {
      // Còn phải chọn giờ nên bảng vẫn mở.
      const time = this.value.length >= 16 ? this.value.slice(11, 16) : DEFAULT_TIME;
      this.commit(this.clamp(cell.key + 'T' + time));
      return;
    }
    this.commit(cell.key);
    this.close(true);
  }

  chooseMonth(cell: MonthCell): void {
    if (cell.disabled) {
      return;
    }
    this.commit(cell.key);
    this.close(true);
  }

  /** Đổi giờ hoặc phút ở chế độ `datetime`. Chưa chọn ngày thì lấy hôm nay. */
  setTime(part: 'hour' | 'minute', value: unknown): void {
    const raw = value as string;
    const day = this.pickedDay || this.fallbackDay();
    const hour = part === 'hour' ? raw : (this.hour || DEFAULT_TIME.slice(0, 2));
    const minute = part === 'minute' ? raw : (this.minute || DEFAULT_TIME.slice(3, 5));
    this.commit(this.clamp(day + 'T' + hour + ':' + minute));
    this.jumpToValue();
    this.rebuild();
  }

  clear(): void {
    this.commit('');
    this.close(true);
  }

  goToday(): void {
    const now = new Date();
    this.viewYear = now.getFullYear();
    this.viewMonth = now.getMonth();
    this.rebuild();
  }

  /** Lật tháng (chế độ ngày) hoặc lật năm (chế độ tháng). */
  shift(step: number): void {
    if (this.mode === 'month') {
      this.viewYear += step;
    } else {
      const moved = new Date(this.viewYear, this.viewMonth + step, 1);
      this.viewYear = moved.getFullYear();
      this.viewMonth = moved.getMonth();
    }
    this.rebuild();
  }

  close(focusTrigger: boolean = false): void {
    if (!this.open) {
      return;
    }
    this.open = false;
    this.onTouched();
    if (focusTrigger) {
      this.trigger?.nativeElement.focus();
    }
  }

  /** Bấm ra ngoài thì đóng. Bấm bên trong (kể cả ô chọn giờ) thì không. */
  @HostListener('document:click', ['$event'])
  closeOnOutsideClick(event: Event): void {
    const target = event.target as Node | null;
    // isConnected: nút vừa bị gỡ khỏi DOM sau cú bấm (ví dụ nút Xoá) không tính là bấm ra ngoài.
    if (target && target.isConnected && !this.host.nativeElement.contains(target)) {
      this.close();
    }
  }

  @HostListener('keydown.escape', ['$event'])
  closeOnEscape(event: Event): void {
    if (this.open) {
      // Chặn để Escape không đóng luôn hộp thoại đang chứa ô này.
      event.stopPropagation();
      this.close(true);
    }
  }

  /* ---------- Nội bộ ---------- */

  private commit(value: string): void {
    this.value = value;
    this.valueChange.emit(value);
    this.onChange(value);
  }

  /** Kéo giá trị về trong [min, max]. So chuỗi được vì các dạng đều xếp theo thời gian. */
  private clamp(value: string): string {
    if (this.min && value < this.min) {
      return this.min;
    }
    if (this.max && value > this.max) {
      return this.max;
    }
    return value;
  }

  /** Ngày dùng khi đổi giờ mà chưa chọn ngày: hôm nay, hoặc ngày sớm nhất được phép. */
  private fallbackDay(): string {
    const today = toKey(new Date());
    const minDay = this.min.slice(0, 10);
    return minDay && minDay > today ? minDay : today;
  }

  /** Mở bảng thì nhảy tới tháng của giá trị đã chọn cho khỏi phải lật. */
  private jumpToValue(): void {
    const match = /^(\d{4})-(\d{2})/.exec(this.value);
    if (match) {
      this.viewYear = Number(match[1]);
      this.viewMonth = Number(match[2]) - 1;
    }
  }

  private focusInPanel(): void {
    // Đợi Angular vẽ bảng xong rồi mới đặt tiêu điểm vào ô đang chọn (hay hôm nay).
    setTimeout(() => {
      const panel = this.panel?.nativeElement;
      const target = panel?.querySelector<HTMLElement>('.is-picked:not(:disabled)')
        ?? panel?.querySelector<HTMLElement>('.is-today:not(:disabled)')
        ?? panel?.querySelector<HTMLElement>('.date-day:not(:disabled), .date-mon:not(:disabled)');
      target?.focus({preventScroll: true});
      // Trong hộp thoại có thanh cuộn (đề nghị làm việc, đặt lịch phỏng vấn),
      // bảng có thể rơi xuống dưới mép: cuộn vừa đủ cho thấy trọn bảng.
      panel?.scrollIntoView?.({block: 'nearest'});
    });
  }

  private rebuild(): void {
    const locale = this.locale();

    if (this.mode === 'month') {
      this.monthLabel = String(this.viewYear);
      const minKey = this.min.slice(0, 7);
      const maxKey = this.max.slice(0, 7);
      const now = new Date();
      const currentKey = now.getFullYear() + '-' + pad(now.getMonth() + 1);
      this.months = Array.from({length: 12}, (_, i) => {
        const key = this.viewYear + '-' + pad(i + 1);
        return {
          key,
          name: new Date(this.viewYear, i, 1).toLocaleDateString(locale, {month: 'short'}),
          disabled: (!!minKey && key < minKey) || (!!maxKey && key > maxKey),
          current: key === currentKey
        };
      });
      return;
    }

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
    // Chế độ datetime: min/max có kèm giờ, khoá ô theo phần ngày của chúng.
    const minKey = this.min.slice(0, 10);
    const maxKey = this.max.slice(0, 10);
    const todayKey = toKey(new Date());

    this.cells = [];
    for (let i = 0; i < lead; i++) {
      this.cells.push({key: '', day: 0, disabled: true, today: false});
    }
    for (let day = 1; day <= total; day++) {
      const key = toKey(new Date(this.viewYear, this.viewMonth, day));
      this.cells.push({
        key,
        day,
        // So sánh chuỗi 'yyyy-MM-dd' là so sánh đúng thứ tự ngày.
        disabled: (!!minKey && key < minKey) || (!!maxKey && key > maxKey),
        today: key === todayKey
      });
    }
  }

  private locale(): string {
    return this.translate.currentLang || this.translate.defaultLang || 'vi';
  }
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Định dạng theo giờ MÁY, không dùng toISOString: toISOString đổi sang UTC
 * nên ở múi giờ dương nó lùi mất một ngày.
 */
function toKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Giá trị → chữ hiện ra, ghép tay để không phụ thuộc ngôn ngữ trình duyệt. */
export function formatValue(value: string, mode: DatePickerMode): string {
  const match = /^(\d{4})-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2}))?)?$/.exec(value ?? '');
  if (!match) {
    return value ?? '';
  }
  const [, year, month, day, hour, minute] = match;
  if (mode === 'month' || !day) {
    return `${month}/${year}`;
  }
  const date = `${day}/${month}/${year}`;
  return mode === 'datetime' && hour ? `${date} ${hour}:${minute}` : date;
}
