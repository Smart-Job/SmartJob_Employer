// Ô chọn ngày: luôn hiện ngày/tháng/năm dù ngôn ngữ nào, min/max khoá đúng ô,
// ba chế độ date / datetime / month, và dùng được với ngModel.

import {Component} from '@angular/core';
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {FormsModule} from '@angular/forms';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {DatePickerComponent, formatValue} from './date-picker.component';

describe('DatePickerComponent', () => {

  let fixture: ComponentFixture<DatePickerComponent>;
  let picker: DatePickerComponent;
  let el: HTMLElement;

  function make(setup: Partial<DatePickerComponent> = {}, lang: string = 'en') {
    TestBed.configureTestingModule({imports: [DatePickerComponent, TranslateModule.forRoot()]});
    TestBed.inject(TranslateService).use(lang);
    fixture = TestBed.createComponent(DatePickerComponent);
    picker = fixture.componentInstance;
    Object.assign(picker, setup);
    fixture.detectChanges();
    el = fixture.nativeElement;
  }

  const trigger = () => el.querySelector('.date-trigger') as HTMLButtonElement;
  const days = () => Array.from(el.querySelectorAll<HTMLButtonElement>('.date-day'));
  const day = (n: number) => days().find(button => button.textContent!.trim() === String(n))!;

  function openPanel(): void {
    trigger().click();
    fixture.detectChanges();
  }

  it('định dạng giá trị bằng tay, không theo ngôn ngữ', () => {
    expect(formatValue('2026-03-07', 'date')).toBe('07/03/2026');
    expect(formatValue('2026-03-07T08:05', 'datetime')).toBe('07/03/2026 08:05');
    expect(formatValue('2026-03', 'month')).toBe('03/2026');
    expect(formatValue('', 'date')).toBe('');
  });

  it('tiếng Anh vẫn hiện dd/MM/yyyy trên nút, có aria-label', () => {
    make({value: '2026-03-07'}, 'en');
    expect(trigger().textContent!.trim()).toBe('07/03/2026');
    expect(trigger().getAttribute('aria-label')).toContain('07/03/2026');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('min và max khoá các ngày nằm ngoài', () => {
    make({value: '2026-03-10', min: '2026-03-05', max: '2026-03-20'});
    openPanel();
    expect(day(4).disabled).toBeTrue();
    expect(day(5).disabled).toBeFalse();
    expect(day(20).disabled).toBeFalse();
    expect(day(21).disabled).toBeTrue();
  });

  it('chọn ngày thì phát giá trị yyyy-MM-dd và đóng bảng', () => {
    make({value: '2026-03-10'});
    const emitted: string[] = [];
    picker.valueChange.subscribe(value => emitted.push(value));
    openPanel();
    day(12).click();
    fixture.detectChanges();
    expect(emitted).toEqual(['2026-03-12']);
    expect(el.querySelector('.date-panel')).toBeNull();
  });

  it('Escape đóng bảng', () => {
    make({value: '2026-03-10'});
    openPanel();
    el.querySelector('.date-panel')!.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    fixture.detectChanges();
    expect(picker.open).toBeFalse();
    expect(el.querySelector('.date-panel')).toBeNull();
  });

  it('datetime: chọn ngày giữ giờ, đổi giờ phút, hiện dd/MM/yyyy HH:mm', () => {
    make({mode: 'datetime', value: '2026-03-10T14:30'});
    expect(trigger().textContent!.trim()).toBe('10/03/2026 14:30');
    openPanel();
    day(11).click();
    expect(picker.value).toBe('2026-03-11T14:30');
    // Bảng vẫn mở để còn chọn giờ.
    expect(picker.open).toBeTrue();
    picker.setTime('hour', '09');
    picker.setTime('minute', '05');
    expect(picker.value).toBe('2026-03-11T09:05');
  });

  it('datetime: kéo giá trị về trong min/max', () => {
    make({mode: 'datetime', value: '', min: '2026-03-10T12:00', max: '2026-03-12T23:59'});
    picker.viewYear = 2026;
    picker.viewMonth = 2;
    openPanel();
    picker.viewYear = 2026;
    picker.viewMonth = 2;
    picker.shift(0);
    fixture.detectChanges();
    day(10).click();
    // Giờ mặc định 09:00 sớm hơn min, nên lấy đúng min.
    expect(picker.value).toBe('2026-03-10T12:00');
    expect(day(13).disabled).toBeTrue();
  });

  it('month: lưới 12 tháng, giá trị yyyy-MM, hiện MM/yyyy', () => {
    make({mode: 'month', value: '2026-05', max: '2026-08'});
    expect(trigger().textContent!.trim()).toBe('05/2026');
    openPanel();
    const months = Array.from(el.querySelectorAll<HTMLButtonElement>('.date-mon'));
    expect(months.length).toBe(12);
    expect(months[8].disabled).toBeTrue();
    months[6].click();
    expect(picker.value).toBe('2026-07');
  });

  it('khoá thì không mở được', () => {
    make({value: '2026-03-10', disabled: true});
    expect(trigger().disabled).toBeTrue();
    picker.toggle();
    expect(picker.open).toBeFalse();
  });
});

@Component({
  standalone: true,
  imports: [FormsModule, DatePickerComponent],
  template: `
    <app-date-picker name="d" [(ngModel)]="day" [disabled]="off"></app-date-picker>`
})
class HostComponent {
  day: string = '2026-01-15';
  off: boolean = false;
}

describe('DatePickerComponent với ngModel', () => {
  it('nhận giá trị, ghi ngược lại khi chọn, và theo [disabled]', fakeAsync(() => {
    TestBed.configureTestingModule({imports: [HostComponent, TranslateModule.forRoot()]});
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const trigger = el.querySelector('.date-trigger') as HTMLButtonElement;
    expect(trigger.textContent!.trim()).toBe('15/01/2026');

    trigger.click();
    fixture.detectChanges();
    tick();
    const twenty = Array.from(el.querySelectorAll<HTMLButtonElement>('.date-day'))
      .find(button => button.textContent!.trim() === '20')!;
    twenty.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.day).toBe('2026-01-20');

    fixture.componentInstance.off = true;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(trigger.disabled).toBeTrue();
  }));
});
