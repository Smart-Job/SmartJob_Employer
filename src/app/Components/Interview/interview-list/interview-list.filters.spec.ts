// Bộ lọc của lịch phỏng vấn: khoảng ngày đi lên thành from/to dạng ISO, trường
// không lọc thì bỏ khỏi thân, và lối xem "Sắp tới" dùng from + statuses thay
// cho `upcoming` — trường mà phía nhà tuyển dụng backend ghi đè thành null.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {InterviewListComponent} from './interview-list.component';

const OK = {success: true, statusCode: 200, message: ''};

describe('InterviewListComponent — bộ lọc gửi lên', () => {

  let fixture: ComponentFixture<InterviewListComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  const isSearch = (url: string) => url.endsWith('/employer/interviews/search');

  function setup(query: Record<string, string>): void {
    TestBed.configureTestingModule({
      imports: [InterviewListComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap(query)}}}
      ]
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(InterviewListComponent);
    fixture.detectChanges();
    http.expectOne(request => request.url.includes('/employer/posts/search')).flush({...OK, data: {content: []}});
  }

  function answer(): TestRequest {
    const search = http.expectOne(request => isSearch(request.url));
    search.flush({...OK, data: {items: [], page: 0, totalItems: 0, totalPages: 0}});
    fixture.detectChanges();
    return search;
  }

  afterEach(() => http.verify());

  it('mặc định chỉ gửi needsAction; không có from/to/statuses/upcoming', () => {
    setup({});
    const body = answer().request.body;
    expect(body.needsAction).toBeTrue();
    for (const key of ['from', 'to', 'statuses', 'upcoming', 'postId', 'keyword', 'applicationId']) {
      expect(key in body).withContext(key).toBeFalse();
    }
  });

  it('?from=&to= đi lên thành đầu ngày / cuối ngày theo giờ máy', () => {
    setup({from: '2026-11-10', to: '2026-11-12'});
    const body = answer().request.body;
    expect(body.from).toBe(new Date(2026, 10, 10).toISOString());
    expect(body.to).toBe(new Date(2026, 10, 12, 23, 59, 59, 999).toISOString());
  });

  it('đổi khoảng ngày: về trang 0 và ghi lên đường dẫn cùng tin đang lọc', () => {
    setup({postId: '9'});
    http.expectOne(request => request.url.endsWith('/employer/posts/9/recruitment-rounds')).flush({...OK, data: []});
    answer();
    const list = fixture.componentInstance;
    list.page = 2;
    list.onDateRange({from: '', to: '2026-12-01'});
    const body = answer().request.body;
    expect(body.page).toBe(0);
    expect(body.postId).toBe(9);
    expect('from' in body).toBeFalse();
    expect(body.to).toBe(new Date(2026, 11, 1, 23, 59, 59, 999).toISOString());
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({postId: 9, to: '2026-12-01'});
  });

  it('"Sắp tới" không gửi upcoming mà gửi from = bây giờ và các trạng thái còn mở', () => {
    setup({});
    answer();
    const before = Date.now();
    fixture.componentInstance.setView('upcoming');
    const body = answer().request.body;
    expect('upcoming' in body).toBeFalse();
    expect('needsAction' in body).toBeFalse();
    expect(Date.parse(body.from)).toBeGreaterThanOrEqual(before - 1000);
    expect(body.statuses).toEqual(['SCHEDULED', 'CONFIRMED', 'RESCHEDULE_REQUESTED']);
  });

  it('"Sắp tới" giữ ngày người dùng chọn nếu muộn hơn bây giờ, và giữ trạng thái đã chọn', () => {
    setup({from: '2099-01-02'});
    answer();
    const list = fixture.componentInstance;
    list.picked = ['CONFIRMED'];
    list.setView('upcoming');
    const body = answer().request.body;
    expect(body.from).toBe(new Date(2099, 0, 2).toISOString());
    expect(body.statuses).toEqual(['CONFIRMED']);
  });

  it('"Tất cả" không gửi cờ lối xem nào', () => {
    setup({});
    answer();
    fixture.componentInstance.setView('all');
    const body = answer().request.body;
    expect('needsAction' in body).toBeFalse();
    expect('upcoming' in body).toBeFalse();
    expect('from' in body).toBeFalse();
    expect('statuses' in body).toBeFalse();
  });
});
