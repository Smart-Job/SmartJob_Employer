// Bảng hiệu quả từng tin: cách đọc một dòng (kể cả tin chưa có đợt và đợt đã
// đóng), xem đợt cũ ngay trong dòng, phân trang và lỗi riêng của phần.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {API_URL} from '../../../app.config';
import {DashboardPostPerformance} from '../../../Models/dashboard';
import {DashPostsComponent, roundState} from './dash-posts.component';

const URL_POSTS = API_URL + 'employer/dashboard/posts';
const ok = (data: unknown) => ({success: true, statusCode: 200, message: '', data});

const row = (extra: Partial<DashboardPostPerformance> = {}): DashboardPostPerformance => ({
  postId: 42, title: 'Thiết kế đồ họa', postStatus: 'ACTIVE',
  round: {number: 2, openedAt: '2026-10-01T00:00:00Z', closedAt: null, closeReason: null,
    positions: 2, legacy: false, current: true},
  applications: 5, hired: 1, remainingPositions: 1, acceptingApplications: true, expiresAt: null,
  ...extra
});

const page = (items: DashboardPostPerformance[], extra: object = {}) =>
  ok({items: items, page: 0, size: 20, totalItems: items.length, totalPages: 1, first: true, last: true, ...extra});

describe('roundState', () => {

  it('đợt đã đóng thì có ngày đóng và lý do; legacy thiếu ngày thì không bịa', () => {
    const closed = row({acceptingApplications: false, expiresAt: null,
      round: {number: 1, closedAt: '2026-09-30T10:00:00Z', closeReason: 'FILLED', positions: 1, legacy: false, current: false}});
    expect(roundState(closed)).toEqual({key: 'dash.perf.closedAt', date: '2026-09-30T10:00:00Z', reason: 'FILLED'});

    const legacy = row({acceptingApplications: false,
      round: {number: 1, openedAt: null, closedAt: null, closeReason: null, positions: 1, legacy: true, current: false}});
    expect(roundState(legacy)).toEqual({key: 'dash.perf.closed', date: undefined, reason: undefined});
  });

  it('chưa có đợt thì nói trạng thái bài', () => {
    expect(roundState(row({round: null, postStatus: 'DRAFT', acceptingApplications: false})).key)
      .toBe('postList.status.DRAFT');
  });
});

describe('DashPostsComponent', () => {

  let fixture: ComponentFixture<DashPostsComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashPostsComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashPostsComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function open(items: DashboardPostPerformance[], extra: object = {}): void {
    const request = http.expectOne(req => req.url === URL_POSTS);
    expect(request.request.urlWithParams).toBe(URL_POSTS + '?page=0&size=20');
    request.flush(page(items, extra));
    fixture.detectChanges();
  }

  it('một dòng: tên · đợt · số hồ sơ · đã tuyển · đang nhận hồ sơ, tên dẫn sang tin', () => {
    open([row()]);
    const line = el.querySelector('.ps-line')!;
    const parts = Array.from(line.querySelectorAll('.ps-part')).map(node => node.textContent!.trim());
    expect(line.querySelector('a')!.textContent).toContain('Thiết kế đồ họa');
    expect(line.querySelector('a')!.getAttribute('href')).toBe('/posts/42');
    expect(parts).toEqual(['· dash.round', '· dash.perf.applications', '· dash.perf.hired', '· dash.perf.accepting']);
  });

  it('tin chưa có đợt: ghi "chưa có đợt", không có dòng đã tuyển, không có ô chọn đợt', () => {
    open([row({round: null, postStatus: 'DRAFT', applications: 0, hired: 0, remainingPositions: 0,
      acceptingApplications: false})]);
    const text = el.querySelector('.ps-line')!.textContent!;
    expect(text).toContain('dash.perf.noRound');
    expect(text).not.toContain('dash.perf.hired');
    expect(text).toContain('postList.status.DRAFT');
    expect(el.querySelector('.ps-round')).toBeNull();
  });

  it('xem đợt cũ gọi cùng API với postId và recruitmentRound, chỉ thay dòng đó', () => {
    open([row()]);
    const input = el.querySelector('.ps-round app-combobox input') as HTMLInputElement;
    input.click();
    fixture.detectChanges();
    const options = Array.from(el.querySelectorAll<HTMLElement>('.ps-round [role="option"]'));
    expect(options.map(option => option.textContent!.trim())).toEqual(['dash.round · dash.perf.latest', 'dash.round']);
    expect(options[0].getAttribute('aria-selected')).toBe('true');

    options[1].click();
    const request = http.expectOne(req => req.url === URL_POSTS);
    expect(request.request.urlWithParams).toBe(URL_POSTS + '?postId=42&recruitmentRound=1&page=0&size=20');
    request.flush(page([row({applications: 3, hired: 1, acceptingApplications: false,
      round: {number: 1, closedAt: '2026-09-30T10:00:00Z', closeReason: 'FILLED', positions: 1, legacy: false, current: false}})]));
    fixture.detectChanges();

    const text = el.querySelector('.ps-line')!.textContent!;
    expect(text).toContain('dash.perf.closedAt');
    expect(text).toContain('postRound.reason.FILLED');
  });

  it('đợt cũ không còn (404) thì báo ở đúng dòng', () => {
    open([row()]);
    fixture.componentInstance.pickRound(row(), '1');
    http.expectOne(req => req.url === URL_POSTS).flush({}, {status: 404, statusText: 'Not Found'});
    fixture.detectChanges();
    expect(el.querySelector('.ps-err')!.textContent).toContain('dash.err.notFound');
  });

  it('phân trang gửi số trang tiếp theo', () => {
    open([row()], {totalItems: 25, totalPages: 2, last: false});
    const next = el.querySelectorAll('.ps-pager button')[1] as HTMLButtonElement;
    next.click();
    expect(http.expectOne(req => req.url === URL_POSTS).request.urlWithParams).toBe(URL_POSTS + '?page=1&size=20');
  });

  it('lỗi thì báo ở phần này, không hiện bảng rỗng', () => {
    http.expectOne(req => req.url === URL_POSTS).flush({}, {status: 500, statusText: 'Error'});
    fixture.detectChanges();
    expect(el.querySelector('.ps-failed')!.textContent).toContain('dash.err.failed');
    expect(el.textContent).not.toContain('dash.perf.empty');
  });
});
