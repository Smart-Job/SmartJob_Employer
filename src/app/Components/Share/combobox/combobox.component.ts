import {CommonModule} from '@angular/common';
import {
  AfterViewChecked,
  booleanAttribute,
  Component,
  ElementRef,
  EventEmitter,
  forwardRef,
  HostBinding,
  HostListener,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import {ControlValueAccessor, NG_VALUE_ACCESSOR} from '@angular/forms';
import {TranslateModule} from '@ngx-translate/core';

/**
 * Một mục trong danh sách. `value` giữ nguyên kiểu (số, chuỗi, null) và được
 * so bằng `===`, nên `null` hay `''` cũng là một mục bình thường ("Tất cả").
 */
export interface ComboOption {
  value: unknown;
  label: string;
  disabled?: boolean;
  /** Tên nhóm. Mục liền nhau cùng nhóm đứng dưới một tiêu đề nhóm. */
  group?: string;
}

/** Chiều cao tối đa của danh sách, khớp với max-height trong SCSS. */
const PANEL_MAX = 280;
/** Khoảng hở giữa ô và danh sách. */
const GAP = 4;
/** Chừa mép màn hình. */
const EDGE = 8;

let nextId = 0;

/**
 * Bỏ dấu để lọc: "ha noi" khớp "Hà Nội", "da nang" khớp "Đà Nẵng".
 * NFD tách dấu ra khỏi chữ rồi xoá; đ/Đ không tách được nên đổi tay.
 */
export function foldText(text: string): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Ô chọn gõ được để lọc (combobox theo mẫu WAI-ARIA), thay cho `<select>`.
 *
 *   <app-combobox inputId="provinceCode" name="provinceCode" [options]="provinceOptions"
 *                 [(ngModel)]="provinceCode" (changed)="onProvinceChange()"></app-combobox>
 *   <app-combobox [options]="hourOptions" [value]="hour" [searchable]="false"
 *                 (changed)="setTime('hour', $event)"></app-combobox>
 *
 * `(changed)` phát SAU khi model đã đổi, chỉ khi người dùng chọn mục khác mục
 * đang chọn — dùng thay cho `(change)` / `(ngModelChange)` của `<select>` cũ.
 *
 * Danh sách vẽ bằng position: fixed nên không bị cắt bởi hộp thoại hay khối
 * có thanh cuộn, và tự lật lên trên khi bên dưới không đủ chỗ.
 */
@Component({
  selector: 'app-combobox',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './combobox.component.html',
  styleUrl: './combobox.component.scss',
  providers: [{provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ComboboxComponent), multi: true}]
})
export class ComboboxComponent implements ControlValueAccessor, OnChanges, AfterViewChecked, OnDestroy {

  @Input() options: ComboOption[] = [];

  @Input() value: unknown = null;
  @Output() valueChange = new EventEmitter<unknown>();

  /** Phát sau khi giá trị (và ngModel) đã cập nhật, chỉ khi giá trị thật sự đổi. */
  @Output() changed = new EventEmitter<unknown>();

  @Input() placeholder: string = '';

  /** id gắn lên ô nhập, để `<label for>` trỏ tới được. */
  @Input() inputId: string = '';

  @Input() ariaLabel: string = '';

  /** false: không gõ được, chỉ chọn bằng chuột / phím — cho danh sách rất ngắn. */
  @Input({transform: booleanAttribute}) searchable: boolean = true;

  /** Hiện nút xoá; xoá xong giá trị là null. */
  @Input({transform: booleanAttribute}) clearable: boolean = false;

  @Input({transform: booleanAttribute}) invalid: boolean = false;

  @Input({transform: booleanAttribute}) disabled: boolean = false;

  /** Dáng gọn cho thanh lọc và ô nhỏ (giờ / phút): viết `compact` lên thẻ. */
  @HostBinding('class.combo-compact')
  @Input({transform: booleanAttribute}) compact: boolean = false;

  /** Dòng hiện khi lọc không ra mục nào. Bỏ trống thì lấy theo ngôn ngữ. */
  @Input() emptyText: string = '';

  @ViewChild('input', {static: true}) input!: ElementRef<HTMLInputElement>;
  @ViewChild('field', {static: true}) field!: ElementRef<HTMLElement>;
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;

  open: boolean = false;
  /** Người dùng đã gõ từ lúc mở chưa. Chưa gõ thì hiện đủ danh sách. */
  typing: boolean = false;
  query: string = '';
  /** Vị trí mục đang tô sáng trong `filtered`, -1 là chưa có. */
  activeIndex: number = -1;
  filtered: ComboOption[] = [];
  /** Danh sách đang lật lên trên ô. */
  above: boolean = false;

  readonly baseId = 'combo-' + (++nextId);
  readonly listId = this.baseId + '-list';

  private scrollPending = false;
  private detach: (() => void) | null = null;
  private onChange: (value: unknown) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor(private host: ElementRef<HTMLElement>, private zone: NgZone) {
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['options'] && this.open) {
      this.refilter(false);
    }
    if (changes['disabled'] && this.disabled) {
      this.close();
    }
  }

  ngAfterViewChecked(): void {
    if (!this.open) {
      return;
    }
    this.position();
    if (this.scrollPending) {
      this.scrollPending = false;
      this.scrollActiveIntoView();
    }
  }

  ngOnDestroy(): void {
    this.unlisten();
  }

  /* ---------- ControlValueAccessor ---------- */

  writeValue(value: unknown): void {
    this.value = value === undefined ? null : value;
  }

  registerOnChange(fn: (value: unknown) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) {
      this.close();
    }
  }

  /* ---------- Hiển thị ---------- */

  get selected(): ComboOption | undefined {
    return (this.options ?? []).find(option => option.value === this.value);
  }

  get selectedLabel(): string {
    return this.selected?.label ?? '';
  }

  /** Chữ trong ô: đang gõ thì là chữ gõ, còn lại là nhãn của mục đang chọn. */
  get inputText(): string {
    return this.open && this.typing ? this.query : this.selectedLabel;
  }

  get activeId(): string | null {
    return this.open && this.activeIndex >= 0 ? this.optionId(this.activeIndex) : null;
  }

  get showClear(): boolean {
    return this.clearable && !this.disabled && this.value !== null && this.value !== undefined && this.value !== '';
  }

  optionId(index: number): string {
    return this.baseId + '-opt-' + index;
  }

  isSelected(option: ComboOption): boolean {
    return option.value === this.value;
  }

  /** Rê chuột qua mục nào thì tô sáng mục đó, như danh sách gốc. */
  hover(index: number): void {
    if (index !== this.activeIndex && !this.filtered[index]?.disabled) {
      this.activeIndex = index;
    }
  }

  /** Mục đầu nhóm thì vẽ tiêu đề nhóm phía trên. */
  startsGroup(index: number): boolean {
    const group = this.filtered[index]?.group;
    return !!group && (index === 0 || this.filtered[index - 1].group !== group);
  }

  /* ---------- Thao tác ---------- */

  /** `selectText`: bôi đen nhãn đang có để gõ phát là thay luôn, khỏi phải xoá tay. */
  openList(selectText: boolean = true): void {
    if (this.disabled || this.open) {
      return;
    }
    this.open = true;
    this.typing = false;
    this.query = '';
    this.refilter(true);
    this.listen();
    const input = this.input.nativeElement;
    if (selectText && this.searchable && document.activeElement === input) {
      input.select();
    }
  }

  /** Đóng và trả chữ trong ô về nhãn của mục đang chọn. Không đổi giá trị. */
  close(): void {
    if (!this.open) {
      return;
    }
    this.open = false;
    this.typing = false;
    this.query = '';
    this.activeIndex = -1;
    this.above = false;
    this.unlisten();
  }

  toggle(): void {
    if (this.disabled) {
      return;
    }
    if (this.open) {
      this.close();
    } else {
      this.openList();
    }
    this.input.nativeElement.focus();
  }

  choose(option: ComboOption): void {
    if (!option || option.disabled) {
      return;
    }
    this.commit(option.value);
    this.close();
  }

  clear(): void {
    if (this.disabled) {
      return;
    }
    this.commit(null);
    this.close();
    this.input.nativeElement.focus();
  }

  onInputClick(): void {
    if (this.searchable) {
      this.openList();
    } else {
      this.toggle();
    }
  }

  onInput(event: Event): void {
    if (!this.searchable) {
      return;
    }
    if (!this.open) {
      this.openList(false);
    }
    this.query = (event.target as HTMLInputElement).value;
    this.typing = true;
    this.refilter(false);
  }

  onBlur(): void {
    this.close();
    this.onTouched();
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.disabled) {
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.open || event.altKey) {
          this.openList();
        } else {
          this.move(1);
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!this.open) {
          this.openList();
        } else {
          this.move(-1);
        }
        break;
      case 'Home':
      case 'End':
        if (this.open) {
          event.preventDefault();
          this.activate(event.key === 'Home' ? this.firstEnabled(0, 1) : this.firstEnabled(this.filtered.length - 1, -1));
        }
        break;
      case 'PageDown':
      case 'PageUp':
        if (this.open) {
          event.preventDefault();
          this.move(event.key === 'PageDown' ? 10 : -10);
        }
        break;
      case 'Enter':
        // Ô chọn không bao giờ gửi biểu mẫu khi bấm Enter, giữ đúng như <select>.
        event.preventDefault();
        if (!this.open) {
          this.openList();
        } else if (this.activeIndex >= 0) {
          this.choose(this.filtered[this.activeIndex]);
        } else {
          this.close();
        }
        break;
      case ' ':
        if (!this.searchable) {
          event.preventDefault();
          if (!this.open) {
            this.openList();
          } else if (this.activeIndex >= 0) {
            this.choose(this.filtered[this.activeIndex]);
          }
        }
        break;
      case 'Escape':
        if (this.open) {
          // Chặn để Escape không đóng luôn hộp thoại đang chứa ô này.
          event.preventDefault();
          event.stopPropagation();
          this.close();
        }
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  /** Bấm ra ngoài thì đóng. */
  @HostListener('document:click', ['$event'])
  closeOnOutsideClick(event: Event): void {
    if (!this.open) {
      return;
    }
    const target = event.target as Node | null;
    if (target && target.isConnected && !this.host.nativeElement.contains(target)) {
      this.close();
    }
  }

  /* ---------- Nội bộ ---------- */

  private commit(value: unknown): void {
    if (value === this.value) {
      return;
    }
    this.value = value;
    this.onChange(value);
    this.valueChange.emit(value);
    this.changed.emit(value);
  }

  /** Lọc lại theo chữ đang gõ. `toSelected`: tô sáng mục đang chọn thay vì mục khớp đầu tiên. */
  private refilter(toSelected: boolean): void {
    const options = this.options ?? [];
    const needle = this.typing ? foldText(this.query) : '';
    this.filtered = needle
      ? options.filter(option => foldText(option.label).includes(needle))
      : options.slice();
    let index = -1;
    if (toSelected || !needle) {
      index = this.filtered.findIndex(option => option.value === this.value && !option.disabled);
    }
    if (index < 0) {
      index = this.firstEnabled(0, 1);
    }
    this.activate(index);
  }

  private move(step: number): void {
    const count = this.filtered.length;
    if (!count) {
      return;
    }
    if (this.activeIndex < 0) {
      this.activate(step > 0 ? this.firstEnabled(0, 1) : this.firstEnabled(count - 1, -1));
      return;
    }
    const target = Math.min(count - 1, Math.max(0, this.activeIndex + step));
    const direction = step > 0 ? 1 : -1;
    let index = this.firstEnabled(target, direction);
    if (index < 0) {
      // Cuối danh sách toàn mục khoá: đứng yên ở mục bật được gần nhất.
      index = this.firstEnabled(target, -direction);
    }
    if (index >= 0) {
      this.activate(index);
    }
  }

  /** Mục bật được đầu tiên tính từ `start` theo hướng `step`. */
  private firstEnabled(start: number, step: number): number {
    for (let i = start; i >= 0 && i < this.filtered.length; i += step) {
      if (!this.filtered[i].disabled) {
        return i;
      }
    }
    return -1;
  }

  private activate(index: number): void {
    this.activeIndex = index;
    this.scrollPending = index >= 0;
  }

  private scrollActiveIntoView(): void {
    const list = this.panel?.nativeElement;
    const item = list?.querySelector<HTMLElement>('#' + this.optionId(this.activeIndex));
    if (!list || !item) {
      return;
    }
    // Tự cuộn trong danh sách, không dùng scrollIntoView: nó kéo cả trang theo.
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop) {
      list.scrollTop = top;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }

  /**
   * Đặt danh sách ngay dưới (hoặc trên) ô, theo toạ độ màn hình. Dùng fixed để
   * không bị khối cha overflow cắt mất. Nếu có tổ tiên dùng transform (fixed
   * khi đó tính theo tổ tiên ấy), đo độ lệch rồi bù lại.
   */
  private position(): void {
    const panel = this.panel?.nativeElement;
    if (!panel) {
      return;
    }
    const rect = this.field.nativeElement.getBoundingClientRect();
    const viewHeight = window.innerHeight || document.documentElement.clientHeight;
    const viewWidth = window.innerWidth || document.documentElement.clientWidth;

    const spaceBelow = viewHeight - rect.bottom - GAP - EDGE;
    const spaceAbove = rect.top - GAP - EDGE;
    const wanted = Math.min(panel.scrollHeight, PANEL_MAX);
    const above = spaceBelow < wanted && spaceAbove > spaceBelow;
    const maxHeight = Math.max(80, Math.min(PANEL_MAX, above ? spaceAbove : spaceBelow));

    const width = Math.max(rect.width, 96);
    let left = rect.left;
    if (left + width > viewWidth - EDGE) {
      left = Math.max(EDGE, viewWidth - EDGE - width);
    }

    const style = panel.style;
    style.maxHeight = maxHeight + 'px';
    style.width = width + 'px';
    style.left = '0px';
    style.top = '0px';
    const origin = panel.getBoundingClientRect();
    const height = panel.offsetHeight;
    const top = above ? rect.top - GAP - height : rect.bottom + GAP;
    style.left = (left - origin.left) + 'px';
    style.top = (top - origin.top) + 'px';
    // Đặt class thẳng lên DOM: hàm này chạy trong ngAfterViewChecked, đổi biến
    // gắn vào template ở đây là Angular báo lỗi "changed after checked".
    panel.classList.toggle('is-above', above);
    this.above = above;
  }

  /** Cuộn trang / khối cha hay đổi cỡ cửa sổ thì dời danh sách theo ô. */
  private listen(): void {
    this.unlisten();
    this.zone.runOutsideAngular(() => {
      const reposition = (event: Event) => {
        if (this.panel && event.target === this.panel.nativeElement) {
          return;
        }
        this.position();
      };
      window.addEventListener('scroll', reposition, true);
      window.addEventListener('resize', reposition);
      this.detach = () => {
        window.removeEventListener('scroll', reposition, true);
        window.removeEventListener('resize', reposition);
      };
    });
  }

  private unlisten(): void {
    this.detach?.();
    this.detach = null;
  }
}
