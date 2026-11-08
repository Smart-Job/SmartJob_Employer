// Đợt tuyển trong danh sách hồ sơ: chọn tin thì mặc định đợt hiện tại, và số
// đợt đi vào CẢ danh sách lẫn số đếm; "Tất cả đợt" bỏ tham số ở cả hai.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {ApplicationListComponent} from './application-list.component';

const OK = {success: true, statusCode: 200, message: ''};
const ROUNDS = [
  {number: 2, openedAt: '2026-09-01T08:00:00Z', closedAt: null, closeReason: null, positions: 1, legacy: false, current: true},
  {number: 1, openedAt: '2026-06-01T08:00:00Z', closedAt: '2026-06-20T09:00:00Z', closeReason: 'FILLED', positions: 1, legacy: false, current: false}
];

describe('ApplicationListComponent — đợt tuyển', () => {

  let fixture: ComponentFixture<ApplicationListComponent>;
  let http: HttpTestingController;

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
    fixture = TestBed.createComponent(ApplicationListComponent);
    fixture.detectChanges();
    http.expectOne(request => request.url.includes('/employer/posts/search')).flush({...OK, data: {content: []}});
  }

  function answer(): {search: TestRequest, overview: TestRequest} {
    const search = http.expectOne(request => isSearch(request.url));
    const overview = http.expectOne(request => isOverview(request.url));
    search.flush({...OK, data: {items: [], page: 0, totalItems: 0, totalPages: 0}});
    overview.flush({...OK, data: {total: 0, byStatus: {}}});
    return {search, overview};
  }

  afterEach(() => http.verify());

  it('chưa tải danh sách khi chưa biết đợt, rồi lọc theo đợt hiện tại ở cả hai API', () => {
    setup({postId: '42'});
    http.expectNone(request => isSearch(request.url));
    http.expectOne(request => request.url.endsWith('/employer/posts/42/recruitment-rounds')).flush({...OK, data: ROUNDS});

    const {search, overview} = answer();
    expect(search.request.body.postId).toBe(42);
    expect(search.request.body.recruitmentRound).toBe(2);
    expect(overview.request.urlWithParams).toContain('postId=42&recruitmentRound=2');
  });

  it('"Tất cả đợt" bỏ tham số đợt ở cả danh sách lẫn số đếm', () => {
    setup({postId: '42'});
    http.expectOne(request => request.url.endsWith('/recruitment-rounds')).flush({...OK, data: ROUNDS});
    answer();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#round')).not.toBeNull();

    fixture.componentInstance.round = null;
    fixture.componentInstance.onRoundChange();

    const {search, overview} = answer();
    expect('recruitmentRound' in search.request.body).toBeFalse();
    expect(overview.request.urlWithParams).not.toContain('recruitmentRound');
  });

  it('?round=all từ đường dẫn được giữ, không bị kéo về đợt hiện tại', () => {
    setup({postId: '42', round: 'all'});
    http.expectOne(request => request.url.endsWith('/recruitment-rounds')).flush({...OK, data: ROUNDS});
    const {search} = answer();
    expect('recruitmentRound' in search.request.body).toBeFalse();
  });

  it('nạp đợt hỏng thì vẫn hiện hồ sơ của mọi đợt', () => {
    setup({postId: '42'});
    http.expectOne(request => request.url.endsWith('/recruitment-rounds'))
      .flush({message: 'x'}, {status: 500, statusText: 'x'});
    const {search} = answer();
    expect(search.request.body.postId).toBe(42);
    expect('recruitmentRound' in search.request.body).toBeFalse();
  });

  it('không lọc tin thì không hỏi đợt', () => {
    setup({});
    http.expectNone(request => request.url.endsWith('/recruitment-rounds'));
    answer();
  });
});
