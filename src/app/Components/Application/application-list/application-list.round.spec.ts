// Đợt tuyển trong danh sách hồ sơ: phạm vi tin/đợt đi vào CẢ danh sách lẫn số
// đếm; "Tất cả đợt" bỏ tham số đợt ở cả hai, "Tất cả tin" bỏ cả tin lẫn đợt.
// Đường dẫn ?postId=&recruitmentRound= được đọc và kiểm TRƯỚC khi tải gì.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {ToastService} from '../../../Services/toastService';
import {ApplicationListComponent} from './application-list.component';

const OK = {success: true, statusCode: 200, message: ''};
const ROUNDS = [
  {number: 2, openedAt: '2026-09-01T08:00:00Z', closedAt: null, closeReason: null, positions: 1, legacy: false, current: true},
  {number: 1, openedAt: null, closedAt: null, closeReason: null, positions: 1, legacy: true, current: false}
];
const ROUNDS_43 = [
  {number: 3, openedAt: '2026-10-01T08:00:00Z', closedAt: '2026-10-20T08:00:00Z', closeReason: 'EXPIRED', positions: 2, legacy: false, current: true},
  {number: 2, openedAt: '2026-08-01T08:00:00Z', closedAt: '2026-08-20T08:00:00Z', closeReason: 'FILLED', positions: 1, legacy: false, current: false}
];

describe('ApplicationListComponent — đợt tuyển', () => {

  let fixture: ComponentFixture<ApplicationListComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  let warning: jasmine.Spy;

  const isSearch = (url: string) => url.endsWith('/employer/applications/search');
  const isOverview = (url: string) => url.includes('/employer/applications/overview');
  const isRounds = (postId: number) => (url: string) => url.endsWith('/employer/posts/' + postId + '/recruitment-rounds');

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
    warning = spyOn(TestBed.inject(ToastService), 'warning').and.returnValue(0);
    fixture = TestBed.createComponent(ApplicationListComponent);
    fixture.detectChanges();
    http.expectOne(request => request.url.includes('/employer/posts/search')).flush({...OK, data: {content: []}});
  }

  function flushRounds(postId: number, data: unknown[]): void {
    http.expectOne(request => isRounds(postId)(request.url)).flush({...OK, data: data});
  }

  /** Trả lời cả search lẫn overview (nếu có); overview có thể không được gọi. */
  function answer(items: unknown[] = []): {search: TestRequest, overview: TestRequest | null} {
    const search = http.expectOne(request => isSearch(request.url));
    const overviews = http.match(request => isOverview(request.url));
    search.flush({...OK, data: {items: items, page: 0, totalItems: items.length, totalPages: 3}});
    overviews.forEach(request => request.flush({...OK, data: {total: 0, byStatus: {}}}));
    fixture.detectChanges();
    return {search, overview: overviews.length ? overviews[overviews.length - 1] : null};
  }

  const lastQuery = () => navigate.calls.mostRecent().args[1].queryParams;

  afterEach(() => http.verify());

  /* ---------- Thân yêu cầu theo phạm vi ---------- */

  it('mọi tin: không có postId/recruitmentRound ở cả hai API, không hỏi đợt, không có ô đợt', () => {
    setup({});
    http.expectNone(request => request.url.endsWith('/recruitment-rounds'));
    const {search, overview} = answer();
    expect('postId' in search.request.body).toBeFalse();
    expect('recruitmentRound' in search.request.body).toBeFalse();
    expect(overview!.request.urlWithParams).not.toContain('postId');
    expect(overview!.request.urlWithParams).not.toContain('recruitmentRound');
    expect(fixture.nativeElement.querySelector('#round')).toBeNull();
  });

  it('một tin + một đợt: đúng ví dụ của tài liệu; overview cùng phạm vi, KHÔNG có statuses', () => {
    setup({postId: '42', recruitmentRound: '2', status: 'REVIEWING'});
    // Chưa tìm gì khi chưa biết đợt.
    http.expectNone(request => isSearch(request.url) || isOverview(request.url));
    flushRounds(42, ROUNDS);

    const {search, overview} = answer();
    expect(search.request.body).toEqual({postId: 42, recruitmentRound: 2, statuses: ['REVIEWING'], page: 0, size: 20});
    expect(overview!.request.urlWithParams).toMatch(/overview\?postId=42&recruitmentRound=2$/);
    expect(warning).not.toHaveBeenCalled();
  });

  it('chỉ ?postId (nút "Hồ sơ mọi đợt") là mọi đợt: bỏ recruitmentRound ở cả hai', () => {
    setup({postId: '42'});
    flushRounds(42, ROUNDS);
    const {search, overview} = answer();
    expect(search.request.body.postId).toBe(42);
    expect('recruitmentRound' in search.request.body).toBeFalse();
    expect(overview!.request.urlWithParams).toContain('postId=42');
    expect(overview!.request.urlWithParams).not.toContain('recruitmentRound');
    // Ô chọn đợt có "Tất cả đợt" + từng đợt, và đang ở "Tất cả đợt".
    expect(fixture.componentInstance.round).toBeNull();
    expect(fixture.componentInstance.roundOptions.map(option => option.value)).toEqual([2, 1, null]);
  });

  it('từ khoá và khoảng ngày đi vào CẢ search lẫn overview', () => {
    setup({postId: '42', recruitmentRound: '2', from: '2026-11-01', to: '2026-11-05'});
    flushRounds(42, ROUNDS);
    answer();
    const list = fixture.componentInstance;
    list.keyword = ' an ';
    list.onFilter();

    const {search, overview} = answer();
    const from = new Date(2026, 10, 1).toISOString();
    const to = new Date(2026, 10, 5, 23, 59, 59, 999).toISOString();
    expect(search.request.body.keyword).toBe('an');
    expect(search.request.body.appliedFrom).toBe(from);
    expect(overview).not.toBeNull();
    const params = overview!.request.urlWithParams;
    expect(params).toContain('postId=42&recruitmentRound=2&keyword=an');
    expect(params).toContain('appliedFrom=' + encodeURIComponent(from));
    expect(params).toContain('appliedTo=' + encodeURIComponent(to));
    expect(params).not.toContain('statuses');
  });

  it('"Tất cả đợt" bỏ tham số đợt ở cả danh sách lẫn số đếm và ghi đường dẫn chỉ có postId', () => {
    setup({postId: '42', recruitmentRound: '2'});
    flushRounds(42, ROUNDS);
    answer();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#round')).not.toBeNull();

    fixture.componentInstance.round = null;
    fixture.componentInstance.onRoundChange();

    const {search, overview} = answer();
    expect('recruitmentRound' in search.request.body).toBeFalse();
    expect(overview!.request.urlWithParams).not.toContain('recruitmentRound');
    expect(lastQuery()).toEqual({postId: 42});
    expect(navigate.calls.mostRecent().args[1].replaceUrl).toBeTrue();
  });

  it('chọn tin trực tiếp: mặc định đợt current, ghi ?postId&recruitmentRound', () => {
    setup({});
    answer();
    const list = fixture.componentInstance;
    list.postId = 42;
    list.onPostChange();
    http.expectNone(request => isSearch(request.url));
    flushRounds(42, ROUNDS);

    const {search} = answer();
    expect(search.request.body.recruitmentRound).toBe(2);
    expect(lastQuery()).toEqual({postId: 42, recruitmentRound: 2});
  });

  it('về "Tất cả tin" không mang theo đợt của tin vừa bỏ chọn', () => {
    setup({postId: '42', recruitmentRound: '1'});
    flushRounds(42, ROUNDS);
    answer();
    const list = fixture.componentInstance;
    list.postId = null;
    list.onPostChange();

    const {search, overview} = answer();
    expect('postId' in search.request.body).toBeFalse();
    expect('recruitmentRound' in search.request.body).toBeFalse();
    expect(overview!.request.urlWithParams).not.toContain('recruitmentRound');
    expect(lastQuery()).toEqual({});
    expect(list.showRounds).toBeFalse();
  });

  /* ---------- Đường dẫn → trạng thái ---------- */

  it('số đợt không thuộc tin: bỏ đi, báo ngắn, xem mọi đợt và sửa đường dẫn', () => {
    setup({postId: '42', recruitmentRound: '9'});
    flushRounds(42, ROUNDS);
    const {search, overview} = answer();
    expect('recruitmentRound' in search.request.body).toBeFalse();
    expect(overview!.request.urlWithParams).not.toContain('recruitmentRound');
    expect(warning).toHaveBeenCalledOnceWith('appList.roundInvalid');
    expect(lastQuery()).toEqual({postId: 42});
    expect(fixture.componentInstance.round).toBeNull();
  });

  it('số đợt rác trên đường dẫn cũng bị bỏ như vậy', () => {
    setup({postId: '42', recruitmentRound: 'abc'});
    flushRounds(42, ROUNDS);
    const {search} = answer();
    expect('recruitmentRound' in search.request.body).toBeFalse();
    expect(warning).toHaveBeenCalledOnceWith('appList.roundInvalid');
  });

  it('?recruitmentRound mà không có ?postId thì không gửi đợt', () => {
    setup({recruitmentRound: '2'});
    http.expectNone(request => request.url.endsWith('/recruitment-rounds'));
    const {search} = answer();
    expect('recruitmentRound' in search.request.body).toBeFalse();
    expect(lastQuery()).toEqual({});
  });

  it('nạp đợt hỏng thì vẫn hiện hồ sơ của mọi đợt', () => {
    setup({postId: '42'});
    http.expectOne(request => request.url.endsWith('/recruitment-rounds'))
      .flush({message: 'x'}, {status: 500, statusText: 'x'});
    const {search} = answer();
    expect(search.request.body.postId).toBe(42);
    expect('recruitmentRound' in search.request.body).toBeFalse();
  });

  /* ---------- Trang ---------- */

  it('đổi đợt hoặc đổi tin đưa về trang 0', () => {
    setup({postId: '42', recruitmentRound: '2'});
    flushRounds(42, ROUNDS);
    answer();
    const list = fixture.componentInstance;

    list.page = 2;
    list.round = 1;
    list.onRoundChange();
    expect(answer().search.request.body.page).toBe(0);

    list.page = 2;
    list.postId = 43;
    list.onPostChange();
    flushRounds(43, ROUNDS_43);
    const {search} = answer();
    expect(search.request.body.page).toBe(0);
    expect(search.request.body.postId).toBe(43);
    expect(search.request.body.recruitmentRound).toBe(3);
  });

  it('đổi tab trạng thái hay đổi trang giữ tin/đợt và không gọi lại overview', () => {
    setup({postId: '42', recruitmentRound: '1'});
    flushRounds(42, ROUNDS);
    answer();
    const list = fixture.componentInstance;

    list.toggleStatus('REVIEWING');
    let next = answer();
    expect(next.search.request.body.postId).toBe(42);
    expect(next.search.request.body.recruitmentRound).toBe(1);
    expect(next.search.request.body.statuses).toEqual(['REVIEWING']);
    expect(next.overview).toBeNull();

    list.goToPage(1);
    next = answer();
    expect(next.search.request.body.page).toBe(1);
    expect(next.search.request.body.postId).toBe(42);
    expect(next.search.request.body.recruitmentRound).toBe(1);
    expect(next.overview).toBeNull();
  });

  /* ---------- Dữ liệu cũ ---------- */

  it('đổi tin nhanh: bỏ qua danh sách đợt về muộn của tin trước', () => {
    setup({});
    answer();
    const list = fixture.componentInstance;

    list.postId = 42;
    list.onPostChange();
    const late = http.expectOne(request => isRounds(42)(request.url));
    list.postId = 43;
    list.onPostChange();
    const fresh = http.expectOne(request => isRounds(43)(request.url));

    late.flush({...OK, data: ROUNDS});
    http.expectNone(request => isSearch(request.url));
    expect(list.rounds).toEqual([]);

    fresh.flush({...OK, data: ROUNDS_43});
    const {search} = answer();
    expect(search.request.body.postId).toBe(43);
    expect(search.request.body.recruitmentRound).toBe(3);
    expect(list.rounds.map(row => row.number)).toEqual([3, 2]);
  });

  it('kết quả search của tin cũ về sau khi đã đổi tin thì không hiện ra', () => {
    setup({});
    const old = http.expectOne(request => isSearch(request.url));
    http.match(request => isOverview(request.url)).forEach(request => request.flush({...OK, data: {total: 0}}));
    const list = fixture.componentInstance;
    list.postId = 42;
    list.onPostChange();
    old.flush({...OK, data: {items: [{id: 1, status: 'APPLIED', fullName: 'Cũ'}], page: 0, totalItems: 1, totalPages: 1}});
    expect(list.items).toEqual([]);
    expect(list.loading).toBeTrue();
    flushRounds(42, ROUNDS);
    answer();
  });

  /* ---------- Nhãn đợt trên hàng ---------- */

  it('mỗi hàng hiện "Đợt N" từ response, kể cả khi đang lọc đúng một đợt', () => {
    setup({postId: '42', recruitmentRound: '2'});
    flushRounds(42, ROUNDS);
    answer([
      {id: 1, status: 'APPLIED', fullName: 'An', postTitle: 'Dev', recruitmentRound: 2,
        interviewSummary: {currentRoundNo: 3}}
    ]);
    const cell = fixture.nativeElement.querySelector('.recruit-round') as HTMLElement;
    expect(cell).not.toBeNull();
    // Không có bộ nạp bản dịch: nhãn hiện khoá — đủ để biết dùng đúng khoá đợt
    // tuyển chứ không phải khoá vòng phỏng vấn (appList.round).
    expect(cell.textContent!.trim()).toBe('appList.roundNo');
    expect(fixture.componentInstance.rowRound({id: 1, recruitmentRound: 2, interviewSummary: {currentRoundNo: 3}} as any))
      .toBe(2);
  });

  it('tên đợt trong ô chọn không gọi đợt current là "đang nhận hồ sơ"', () => {
    setup({postId: '43'});
    flushRounds(43, ROUNDS_43);
    answer();
    const labels = fixture.componentInstance.roundOptions.map(option => option.label);
    expect(labels[0]).toContain('appList.roundLatest');
    expect(labels[0]).toContain('postRound.reason.EXPIRED');
    expect(labels.join(' ')).not.toContain('postRound.open');
  });

  it('mở chi tiết mang theo đường dẫn danh sách để quay về đúng phạm vi', () => {
    setup({});
    answer();
    fixture.componentInstance.goToDetail({id: 7} as any);
    const [commands, extras] = navigate.calls.mostRecent().args;
    expect(commands).toEqual(['/applications', 7]);
    expect(typeof extras.state.listUrl).toBe('string');
  });
});
