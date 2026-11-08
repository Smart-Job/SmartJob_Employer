// Bảng cột hồ sơ: chia đúng cột, số đầu cột lấy từ overview, hai điểm dừng
// gập ở cuối, và thẻ là liên kết sang chi tiết đơn.

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {Application} from '../../../Models/application';
import {ApplicationBoardComponent, boardColumns} from './application-board.component';

const ITEMS: Application[] = [
  {id: 1, status: 'APPLIED', fullName: 'An', viewed: false, postTitle: 'Dev'},
  {id: 2, status: 'APPLIED', fullName: 'Bình', viewed: true},
  {id: 3, status: 'INTERVIEW', fullName: 'Chi'},
  {id: 4, status: 'REJECTED', fullName: 'Dũng'}
];

describe('ApplicationBoardComponent', () => {

  let fixture: ComponentFixture<ApplicationBoardComponent>;
  let el: HTMLElement;

  const heads = () => Array.from(el.querySelectorAll('.bd > .bd-col .bd-head'))
    .map(node => node.textContent!.replace(/\s+/g, ' ').trim());

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ApplicationBoardComponent, TranslateModule.forRoot()],
      providers: [provideRouter([])]
    });
    fixture = TestBed.createComponent(ApplicationBoardComponent);
    el = fixture.nativeElement;
    fixture.componentRef.setInput('items', ITEMS);
  });

  it('chia đơn vào cột theo trạng thái, giữ thứ tự', () => {
    const columns = boardColumns(ITEMS, ['APPLIED', 'INTERVIEW', 'HIRED']);
    expect(columns.map(column => column.items.map(row => row.id))).toEqual([[1, 2], [3], []]);
  });

  it('năm bước là năm cột, từ chối và tự rút gập ở cuối', () => {
    fixture.detectChanges();
    expect(heads().length).toBe(5);
    const stops = el.querySelectorAll('.bd-stops details');
    expect(stops.length).toBe(2);
    expect((stops[0] as HTMLDetailsElement).open).toBeFalse();
    expect(stops[0].textContent).toContain('Dũng');
  });

  it('số đầu cột lấy từ overview chứ không đếm thẻ', () => {
    fixture.componentRef.setInput('overview', {total: 30, byStatus: {APPLIED: 12}});
    fixture.detectChanges();
    expect(heads()[0]).toContain('12');
    // Chưa có overview cho trạng thái đó thì về 0 chứ không đếm thẻ.
    expect(heads()[2]).toContain('0');
  });

  it('chưa có overview thì đếm thẻ đang có', () => {
    fixture.detectChanges();
    expect(heads()[0]).toContain('2');
  });

  it('đang lọc trạng thái thì chỉ dựng cột của trạng thái đó', () => {
    fixture.componentRef.setInput('picked', ['INTERVIEW']);
    fixture.detectChanges();
    expect(heads().length).toBe(1);
    expect(el.querySelector('.bd-stops')).toBeNull();
  });

  it('thẻ là liên kết sang chi tiết đơn, có chấm chưa xem', () => {
    fixture.detectChanges();
    const first = el.querySelector('.bd-card') as HTMLElement;
    expect(first.querySelector('a')!.getAttribute('href')).toBe('/applications/1');
    expect(first.querySelector('.bd-dot')).not.toBeNull();
    expect(first.querySelector('app-ai-assessment')).not.toBeNull();
    expect(el.querySelectorAll('.bd-dot').length).toBe(1);
  });

  it('đang lọc một tin thì không lặp tên tin trên thẻ', () => {
    fixture.componentRef.setInput('showPost', false);
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Dev');
  });
});
