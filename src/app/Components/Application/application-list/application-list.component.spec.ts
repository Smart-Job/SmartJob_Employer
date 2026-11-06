// Đánh giá AI trong danh sách đơn: hỏi lại khi còn PENDING, và chỉ bằng API danh sách.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {ApplicationListComponent} from './application-list.component';

const POLL_MS = 10000;

function page(aiAssessment: unknown) {
  return {
    success: true, statusCode: 200, message: '',
    data: {items: [{id: 31, status: 'APPLIED', fullName: 'A', aiAssessment}], page: 0, totalItems: 1, totalPages: 1}
  };
}

describe('ApplicationListComponent — đánh giá AI', () => {

  let fixture: ComponentFixture<ApplicationListComponent>;
  let http: HttpTestingController;

  const isSearch = (url: string) => url.endsWith('/employer/applications/search');

  function start(aiAssessment: unknown): void {
    fixture = TestBed.createComponent(ApplicationListComponent);
    fixture.detectChanges();
    http.expectOne(request => isSearch(request.url)).flush(page(aiAssessment));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ApplicationListComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('PENDING thì hỏi lại đúng API danh sách, không gọi API chi tiết', fakeAsync(() => {
    start({status: 'PENDING'});

    tick(POLL_MS);
    http.expectOne(request => isSearch(request.url))
      .flush(page({status: 'COMPLETED', score: 82, note: 'Phù hợp'}));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.ai-score').textContent).toContain('82/100');
    http.expectNone(request => /employer\/applications\/\d+$/.test(request.url));

    // Hết PENDING thì dừng hẳn.
    tick(POLL_MS * 3);
    http.expectNone(request => isSearch(request.url));
    fixture.destroy();
  }));

  it('không có PENDING thì không hỏi lại', fakeAsync(() => {
    start({status: 'FAILED'});
    tick(POLL_MS * 3);
    http.expectNone(request => isSearch(request.url));
    fixture.destroy();
  }));

  it('đơn cũ không có đánh giá thì không hỏi lại', fakeAsync(() => {
    start(undefined);
    tick(POLL_MS * 3);
    http.expectNone(request => isSearch(request.url));
    fixture.destroy();
  }));

  it('rời màn thì dừng hỏi', fakeAsync(() => {
    start({status: 'PENDING'});
    fixture.destroy();
    tick(POLL_MS * 3);
    http.expectNone(request => isSearch(request.url));
  }));
});
