// Ô chọn gõ để lọc: lọc bỏ dấu, phím mũi tên / Enter / Escape, ngModel,
// mục bị khoá, sự kiện `changed` và giá trị null.

import {Component} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {FormsModule} from '@angular/forms';
import {TranslateModule} from '@ngx-translate/core';

import {ComboboxComponent, ComboOption, foldText} from './combobox.component';

const PROVINCES: ComboOption[] = [
  {value: null, label: 'Tất cả'},
  {value: 1, label: 'Hà Nội'},
  {value: 48, label: 'Đà Nẵng'},
  {value: 79, label: 'Hồ Chí Minh'},
  {value: 92, label: 'Cần Thơ', disabled: true},
  {value: 95, label: 'Bạc Liêu'}
];

@Component({
  standalone: true,
  imports: [FormsModule, ComboboxComponent],
  template: `
    <div (keydown.escape)="dialogEscapes = dialogEscapes + 1">
      <label for="province">Tỉnh</label>
      <app-combobox inputId="province" name="province" [options]="options"
                    [(ngModel)]="province" [disabled]="locked"
                    (changed)="onChanged($event)"></app-combobox>
    </div>`
})
class HostComponent {
  options = PROVINCES;
  province: number | null = 1;
  locked = false;
  dialogEscapes = 0;
  /** Giá trị model đọc được NGAY lúc `changed` phát. */
  seen: Array<{event: unknown; model: unknown}> = [];

  onChanged(value: unknown): void {
    this.seen.push({event: value, model: this.province});
  }
}

describe('foldText', () => {
  it('bỏ dấu, đổi đ thành d và về chữ thường', () => {
    expect(foldText('Đà Nẵng')).toBe('da nang');
    expect(foldText('Hồ Chí Minh')).toBe('ho chi minh');
    expect(foldText('  CẦN Thơ ')).toBe('can tho');
  });
});

describe('ComboboxComponent', () => {

  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let el: HTMLElement;

  beforeEach(fakeAsync(() => {
    TestBed.configureTestingModule({imports: [HostComponent, TranslateModule.forRoot()]});
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
  }));

  afterEach(() => {
    // Danh sách vẽ position: fixed; dọn cho khỏi đè lên bài khác.
    fixture.destroy();
  });

  const input = () => el.querySelector('input[role="combobox"]') as HTMLInputElement;
  const options = () => Array.from(el.querySelectorAll<HTMLElement>('[role="option"]'));
  const labels = () => options().map(option => option.textContent!.trim());
  const active = () => el.querySelector('[role="option"].is-active') as HTMLElement | null;

  function key(name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {key: name, bubbles: true, cancelable: true});
    input().dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  function type(text: string): void {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('hiện nhãn của giá trị ngModel, đủ thuộc tính ARIA, label for trỏ tới ô', () => {
    expect(input().id).toBe('province');
    expect(input().value).toBe('Hà Nội');
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().getAttribute('aria-autocomplete')).toBe('list');
    expect(el.querySelector('[role="listbox"]')).toBeNull();

    input().click();
    fixture.detectChanges();
    const list = el.querySelector('[role="listbox"]')!;
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(input().getAttribute('aria-controls')).toBe(list.id);
    expect(labels().length).toBe(6);
    // Mở ra thì tô sáng sẵn mục đang chọn, có dấu chọn.
    expect(active()!.textContent!.trim()).toBe('Hà Nội');
    expect(active()!.getAttribute('aria-selected')).toBe('true');
    expect(active()!.querySelector('.combo-check')).not.toBeNull();
    expect(input().getAttribute('aria-activedescendant')).toBe(active()!.id);
  });

  it('gõ không dấu vẫn lọc ra mục có dấu, không khớp gì thì báo', () => {
    input().click();
    fixture.detectChanges();
    type('da nang');
    expect(labels()).toEqual(['Đà Nẵng']);
    type('HO CHI');
    expect(labels()).toEqual(['Hồ Chí Minh']);
    type('đà');
    expect(labels()).toEqual(['Đà Nẵng']);
    type('xyz');
    expect(labels()).toEqual([]);
    expect(el.querySelector('.combo-empty')!.textContent!.trim()).toBe('combobox.empty');
  });

  it('mũi tên, Home, End bỏ qua mục khoá; Enter chọn và cập nhật ngModel', fakeAsync(() => {
    input().focus();
    key('ArrowDown');
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(active()!.textContent!.trim()).toBe('Hà Nội');

    key('ArrowDown');
    key('ArrowDown');
    expect(active()!.textContent!.trim()).toBe('Hồ Chí Minh');
    // Cần Thơ bị khoá: nhảy qua.
    key('ArrowDown');
    expect(active()!.textContent!.trim()).toBe('Bạc Liêu');
    key('ArrowUp');
    expect(active()!.textContent!.trim()).toBe('Hồ Chí Minh');
    key('Home');
    expect(active()!.textContent!.trim()).toBe('Tất cả');
    key('End');
    expect(active()!.textContent!.trim()).toBe('Bạc Liêu');

    const enter = key('Enter');
    expect(enter.defaultPrevented).toBeTrue();
    tick();
    fixture.detectChanges();
    expect(host.province).toBe(95);
    expect(input().value).toBe('Bạc Liêu');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  }));

  it('gõ lọc rồi Enter chọn mục khớp đầu tiên', fakeAsync(() => {
    input().focus();
    type('can');
    // Cần Thơ khớp nhưng bị khoá nên không có mục nào được tô.
    expect(labels()).toEqual(['Cần Thơ']);
    expect(active()).toBeNull();
    type('liêu');
    key('Enter');
    tick();
    expect(host.province).toBe(95);
  }));

  it('Escape đóng danh sách, trả lại nhãn cũ, không lọt ra hộp thoại bọc ngoài', fakeAsync(() => {
    input().focus();
    type('hồ');
    key('ArrowDown');
    const escape = key('Escape');
    tick();
    expect(escape.defaultPrevented).toBeTrue();
    expect(host.dialogEscapes).toBe(0);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(input().value).toBe('Hà Nội');
    expect(host.province as unknown).toBe(1);

    // Đã đóng thì Escape đi tiếp ra ngoài như thường.
    key('Escape');
    expect(host.dialogEscapes).toBe(1);
  }));

  it('Tab / rời ô thì đóng mà không đổi giá trị', fakeAsync(() => {
    input().focus();
    key('ArrowDown');
    key('ArrowDown');
    key('Tab');
    tick();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(host.province as unknown).toBe(1);

    input().click();
    fixture.detectChanges();
    input().dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(host.province as unknown).toBe(1);
  }));

  it('bấm chuột vào mục khoá không chọn; bấm mục thường thì chọn', fakeAsync(() => {
    input().click();
    fixture.detectChanges();
    const disabled = options().find(option => option.textContent!.includes('Cần Thơ'))!;
    expect(disabled.getAttribute('aria-disabled')).toBe('true');
    disabled.click();
    fixture.detectChanges();
    expect(host.province as unknown).toBe(1);
    expect(host.seen).toEqual([]);

    options().find(option => option.textContent!.includes('Đà Nẵng'))!.click();
    tick();
    fixture.detectChanges();
    expect(host.province).toBe(48);
  }));

  it('changed phát sau khi model đã đổi, và chỉ khi giá trị thật sự đổi', fakeAsync(() => {
    input().click();
    fixture.detectChanges();
    options().find(option => option.textContent!.includes('Hồ Chí Minh'))!.click();
    tick();
    expect(host.seen).toEqual([{event: 79, model: 79}]);

    // Chọn lại đúng mục đang chọn: không phát.
    input().click();
    fixture.detectChanges();
    options().find(option => option.textContent!.includes('Hồ Chí Minh'))!.click();
    tick();
    expect(host.seen.length).toBe(1);
  }));

  it('null là một mục bình thường: hiện nhãn, chọn được, giữ đúng kiểu', fakeAsync(() => {
    host.province = null;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(input().value).toBe('Tất cả');

    input().focus();
    key('ArrowDown');
    key('ArrowDown');
    key('Enter');
    tick();
    expect(host.province as unknown).toBe(1);

    key('ArrowDown');
    key('Home');
    key('Enter');
    tick();
    expect(host.province).toBeNull();
    expect(host.seen.map(row => row.event)).toEqual([1, null]);
  }));

  it('[disabled] qua ngModel khoá ô và không mở được', fakeAsync(() => {
    host.locked = true;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(input().disabled).toBeTrue();
    input().click();
    key('ArrowDown');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  }));
});

describe('ComboboxComponent (dùng riêng)', () => {

  let fixture: ComponentFixture<ComboboxComponent>;
  let combo: ComboboxComponent;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({imports: [ComboboxComponent, TranslateModule.forRoot()]});
    fixture = TestBed.createComponent(ComboboxComponent);
    combo = fixture.componentInstance;
    el = fixture.nativeElement;
  });

  afterEach(() => fixture.destroy());

  it('searchable=false: không gõ được, Space mở và chọn; [(value)] phát valueChange', () => {
    combo.options = ['00', '01', '02'].map(h => ({value: h, label: h}));
    combo.searchable = false;
    combo.value = '';
    combo.placeholder = '--';
    fixture.detectChanges();
    const input = el.querySelector('input') as HTMLInputElement;
    expect(input.readOnly).toBeTrue();
    expect(input.placeholder).toBe('--');
    expect(input.value).toBe('');

    const emitted: unknown[] = [];
    combo.valueChange.subscribe(value => emitted.push(value));
    const press = (key: string) => {
      input.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}));
      fixture.detectChanges();
    };
    press(' ');
    expect(el.querySelector('[role="listbox"]')).not.toBeNull();
    press('ArrowDown');
    press(' ');
    expect(emitted).toEqual(['01']);
    expect(input.value).toBe('01');
  });

  it('nhóm: hiện tiêu đề nhóm trước mục đầu nhóm', () => {
    combo.options = [
      {value: 'a', label: 'A1', group: 'Nhóm A'},
      {value: 'b', label: 'A2', group: 'Nhóm A'},
      {value: 'c', label: 'B1', group: 'Nhóm B'}
    ];
    fixture.detectChanges();
    combo.openList();
    fixture.detectChanges();
    const groups = Array.from(el.querySelectorAll('.combo-group')).map(node => node.textContent!.trim());
    expect(groups).toEqual(['Nhóm A', 'Nhóm B']);
  });

  it('clearable: nút xoá đưa giá trị về null', () => {
    combo.options = [{value: 1, label: 'Một'}];
    combo.clearable = true;
    combo.value = 1;
    fixture.detectChanges();
    const emitted: unknown[] = [];
    combo.changed.subscribe(value => emitted.push(value));
    (el.querySelector('.combo-clear') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(combo.value).toBeNull();
    expect(emitted).toEqual([null]);
    expect(el.querySelector('.combo-clear')).toBeNull();
  });
});
