// Hàng tin đăng: số ngày còn nhận hồ sơ và số đợt — đọc thẳng từ bản ghi tin,
// không gọi thêm API nào cho từng hàng.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {PostListComponent} from './post-list.component';

describe('PostListComponent — hạn và đợt trên hàng', () => {

  let fixture: ComponentFixture<PostListComponent>;
  let http: HttpTestingController;

  const today = new Date(2026, 10, 9, 9, 0);
  const inDays = (days: number) => new Date(2026, 10, 9 + days, 23, 0).toISOString();

  const rowOf = (id: number) => {
    const rows = Array.from(fixture.nativeElement.querySelectorAll('tbody tr')) as HTMLElement[];
    return rows.find(row => row.textContent!.includes('Tin ' + id))!;
  };

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(today);
    TestBed.configureTestingModule({
      imports: [PostListComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PostListComponent);
    fixture.detectChanges();
    http.expectOne(request => request.url.endsWith('/employer/posts/search')).flush({
      success: true, statusCode: 200, message: '',
      data: {
        content: [
          {id: 1, title: 'Tin 1', status: 'ACTIVE', expireDate: inDays(10), recruitmentRound: 1},
          {id: 2, title: 'Tin 2', status: 'ACTIVE', expireDate: inDays(2), recruitmentRound: 3},
          {id: 3, title: 'Tin 3', status: 'CLOSED', expireDate: inDays(2), recruitmentRound: 2},
          {id: 4, title: 'Tin 4', status: 'ACTIVE', expireDate: inDays(-1)}
        ],
        totalElements: 4, totalPages: 1, number: 0
      }
    });
    fixture.detectChanges();
  });

  afterEach(() => jasmine.clock().uninstall());

  it('tin đang mở thì nói số ngày còn lại, sắp hết thì tô nhắc', () => {
    const far = rowOf(1).querySelector('.post-left')!;
    expect(far.textContent).toContain('postList.left.days');
    expect(far.classList).not.toContain('is-soon');

    expect(rowOf(2).querySelector('.post-left')!.classList).toContain('is-soon');
    expect(rowOf(4).querySelector('.post-left')!.textContent).toContain('postList.left.passed');
  });

  it('tin đã đóng thì không đếm ngày', () => {
    expect(rowOf(3).querySelector('.post-left')).toBeNull();
  });

  it('chỉ ghi số đợt khi tin đã mở lại', () => {
    expect(rowOf(1).querySelector('.post-round')).toBeNull();
    expect(rowOf(2).querySelector('.post-round')!.textContent).toContain('appList.roundNo');
    expect(rowOf(4).querySelector('.post-round')).toBeNull();
  });

  it('không gọi API nào cho từng hàng', () => {
    http.expectNone(request => /employer\/(posts\/\d+|applications)/.test(request.url));
  });
});
