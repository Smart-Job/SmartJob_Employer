// Khoảng ngày nộp trong danh sách hồ sơ: đọc từ ?from=&to=, gửi lên thành mốc
// ISO (đầu ngày / cuối ngày theo giờ máy), bỏ hẳn khỏi thân khi không lọc, và
// đổi khoảng ngày thì về trang đầu, giữ nguyên tin/đợt/cách xem đang chọn.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {ApplicationListComponent, BOARD_SIZE} from './application-list.component';

const OK = {success: true, statusCode: 200, message: ''};

describe('ApplicationListComponent — khoảng ngày nộp', () => {

  let fixture: ComponentFixture<ApplicationListComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  const isSearch = (url: string) => url.endsWith('/employer/applications/search');
  const isOverview = (url: string) => url.includes('/employer/applications/overview');

  function setup(query: Record<string, string>): void {
    TestBed.configureTestingModule({
      imports: [ApplicationListComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap(query)}}}
      ]
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(ApplicationListComponent);
    fixture.detectChanges();
    http.expectOne(request => request.url.includes('/employer/posts/search')).flush({...OK, data: {content: []}});
  }

  function answer(): TestRequest {
    const search = http.expectOne(request => isSearch(request.url));
    search.flush({...OK, data: {items: [], page: 0, totalItems: 0, totalPages: 0}});
    http.match(request => isOverview(request.url)).forEach(request =>
      request.flush({...OK, data: {total: 0, byStatus: {}}}));
    fixture.detectChanges();
    return search;
  }

  afterEach(() => http.verify());

  it('không lọc ngày thì thân KHÔNG có appliedFrom/appliedTo (không null, không chuỗi rỗng)', () => {
    setup({});
    const body = answer().request.body;
    expect('appliedFrom' in body).toBeFalse();
    expect('appliedTo' in body).toBeFalse();
    expect('keyword' in body).toBeFalse();
    expect('postId' in body).toBeFalse();
    expect('statuses' in body).toBeFalse();
  });

  it('?from=&to= trên đường dẫn đi vào thân: đầu ngày và cuối ngày theo giờ máy', () => {
    setup({from: '2026-11-01', to: '2026-11-05'});
    const body = answer().request.body;
    expect(body.appliedFrom).toBe(new Date(2026, 10, 1, 0, 0, 0, 0).toISOString());
    expect(body.appliedTo).toBe(new Date(2026, 10, 5, 23, 59, 59, 999).toISOString());
  });

  it('ngày sai dạng trên đường dẫn bị bỏ qua chứ không gửi lên', () => {
    setup({from: 'abc', to: '2026-02-31'});
    const body = answer().request.body;
    expect('appliedFrom' in body).toBeFalse();
    expect('appliedTo' in body).toBeFalse();
  });

  it('đổi khoảng ngày: về trang 0, ghi ?from=&to=, giữ cách xem bảng cột', () => {
    setup({view: 'board'});
    answer();
    const list = fixture.componentInstance;
    list.page = 3;

    list.onDateRange({from: '2026-10-01', to: ''});
    const body = answer().request.body;
    expect(body.page).toBe(0);
    expect(body.size).toBe(BOARD_SIZE);
    expect(body.appliedFrom).toBe(new Date(2026, 9, 1).toISOString());
    expect('appliedTo' in body).toBeFalse();
    const params = navigate.calls.mostRecent().args[1].queryParams;
    expect(params).toEqual({view: 'board', from: '2026-10-01'});
    expect(list.hasFilter).toBeTrue();
  });

  it('"Xoá bộ lọc" bỏ cả khoảng ngày', () => {
    setup({from: '2026-11-01'});
    answer();
    fixture.componentInstance.clearAll();
    const body = answer().request.body;
    expect('appliedFrom' in body).toBeFalse();
    expect(fixture.componentInstance.hasFilter).toBeFalse();
  });

  it('lọc ngày cùng tin + đợt: cả ba trường cùng đi lên', () => {
    setup({postId: '42', recruitmentRound: '1', from: '2026-11-01'});
    http.expectOne(request => request.url.endsWith('/employer/posts/42/recruitment-rounds')).flush({
      ...OK, data: [
        {number: 2, current: true, positions: 1, legacy: false},
        {number: 1, current: false, positions: 1, legacy: false}
      ]
    });
    const body = answer().request.body;
    expect(body.postId).toBe(42);
    expect(body.recruitmentRound).toBe(1);
    expect(body.appliedFrom).toBe(new Date(2026, 10, 1).toISOString());
  });
});
