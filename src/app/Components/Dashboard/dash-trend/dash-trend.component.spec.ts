// Biểu đồ lượt ứng tuyển: tham số mặc định, bộ lọc tin/đợt, ô ngày chỉ gửi khi
// bấm Áp dụng, mốc nhanh theo ngày Việt Nam, và huỷ request của bộ lọc cũ.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {TranslateModule} from '@ngx-translate/core';

import {API_URL} from '../../../app.config';
import {shiftDay, todayVn} from '../dash-format';
import {DashTrendComponent, xTicks, yScale} from './dash-trend.component';

const URL_TREND = API_URL + 'employer/dashboard/applications';
const URL_POSTS = API_URL + 'employer/posts/search';

const ok = (data: unknown) => ({success: true, statusCode: 200, message: '', data});
const trend = (total: number) => ({
  generatedAt: '2026-11-09T03:00:00Z', companyId: 3, postId: null, recruitmentRound: null,
  period: {from: '2026-10-11', to: '2026-11-09', zoneId: 'Asia/Ho_Chi_Minh', groupBy: 'DAY',
    fromInclusive: '2026-10-10T17:00:00Z', toExclusive: '2026-11-09T17:00:00Z'},
  total: total,
  series: [{bucketStart: '2026-11-08', bucketEndExclusive: '2026-11-09', count: total - 1},
    {bucketStart: '2026-11-09', bucketEndExclusive: '2026-11-10', count: 1}]
});

describe('DashTrendComponent', () => {

  let fixture: ComponentFixture<DashTrendComponent>;
  let component: DashTrendComponent;
  let http: HttpTestingController;
  let el: HTMLElement;

  const trendRequests = (): TestRequest[] => http.match(req => req.url === URL_TREND);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashTrendComponent, TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashTrendComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(URL_POSTS).flush(ok({content: [{id: 42, title: 'Thiết kế'}]}));
  });

  afterEach(() => http.verify());

  it('mặc định chỉ gửi groupBy=DAY và ghi "lượt ứng tuyển"', () => {
    const [request] = trendRequests();
    expect(request.request.urlWithParams).toBe(URL_TREND + '?groupBy=DAY');
    request.flush(ok(trend(5)));
    fixture.detectChanges();
    expect(el.querySelector('.tr-total b')!.textContent).toBe('5');
    expect(el.querySelector('.tr-total')!.textContent).toContain('dash.trend.total');
    expect(el.querySelectorAll('.tr-bar').length).toBe(2);
  });

  it('chọn tin thì nạp đợt của tin đó; đổi tin thì xoá đợt cũ', () => {
    trendRequests()[0].flush(ok(trend(5)));

    component.setPost(42);
    http.expectOne(API_URL + 'employer/posts/42/recruitment-rounds')
      .flush(ok([{number: 2, positions: 2, legacy: false, current: true}, {number: 1, positions: 1, legacy: true, current: false}]));
    expect(trendRequests()[0].request.urlWithParams).toBe(URL_TREND + '?groupBy=DAY&postId=42');
    expect(component.rounds.length).toBe(2);

    component.setRound(1);
    const withRound = trendRequests();
    expect(withRound[withRound.length - 1].request.urlWithParams)
      .toBe(URL_TREND + '?groupBy=DAY&postId=42&recruitmentRound=1');

    component.setPost(7);
    expect(component.filter.recruitmentRound).toBeNull();
    expect(component.rounds).toEqual([]);
    http.expectOne(API_URL + 'employer/posts/7/recruitment-rounds').flush(ok([]));
    const afterSwitch = trendRequests();
    expect(afterSwitch[afterSwitch.length - 1].request.urlWithParams).toBe(URL_TREND + '?groupBy=DAY&postId=7');

    component.setPost(null);
    const cleared = trendRequests();
    expect(cleared[cleared.length - 1].request.urlWithParams).toBe(URL_TREND + '?groupBy=DAY');
  });

  it('đợt không chọn được khi chưa chọn tin', async () => {
    trendRequests()[0].flush(ok(trend(5)));
    fixture.detectChanges();
    // ngModel khoá ô chọn ở lượt kế tiếp, không ngay trong lần detectChanges đầu.
    await fixture.whenStable();
    fixture.detectChanges();
    expect((el.querySelector('#tr-round') as HTMLSelectElement).disabled).toBeTrue();
    component.setRound(2);
    expect(component.filter.recruitmentRound).toBeNull();
    expect(trendRequests()[0].request.urlWithParams).toBe(URL_TREND + '?groupBy=DAY');
  });

  it('sửa ô ngày chưa gửi; Áp dụng mới kiểm và gửi, sai thì báo và giữ số cũ', () => {
    trendRequests()[0].flush(ok(trend(5)));
    component.setRange({from: '2020-01-01', to: '2021-06-01'});
    expect(trendRequests().length).toBe(0);
    component.apply();
    expect(trendRequests().length).toBe(0);
    fixture.detectChanges();
    expect(el.querySelector('.tr-invalid')!.textContent).toContain('dash.trend.errTooLong');
    // Số của lần áp dụng trước vẫn còn, không biến thành trống hay 0.
    expect(el.querySelector('.tr-total b')!.textContent).toBe('5');

    component.setRange({from: '', to: '2999-01-01'});
    component.apply();
    expect(component.rangeKey).toBe('dash.trend.errBoth');

    component.setRange({from: '2026-01-01', to: '2999-01-01'});
    component.apply();
    expect(component.rangeKey).toBe('dash.trend.errFuture');
    expect(trendRequests().length).toBe(0);

    const today = todayVn();
    component.setRange({from: today, to: today});
    component.apply();
    expect(trendRequests()[0].request.urlWithParams).toBe(URL_TREND + '?from=' + today + '&to=' + today + '&groupBy=DAY');
  });

  it('mốc nhanh tính theo ngày Việt Nam và áp dụng luôn; Xoá ngày bỏ cả hai, vẫn gửi groupBy', () => {
    trendRequests()[0].flush(ok(trend(5)));
    const today = todayVn();
    component.setQuick('last7');
    const sent = trendRequests()[0];
    expect(sent.request.urlWithParams)
      .toBe(URL_TREND + '?from=' + shiftDay(today, -6) + '&to=' + today + '&groupBy=DAY');
    sent.flush(ok(trend(4)));
    expect(component.quickOn('last7')).toBeTrue();
    expect(component.draft).toEqual({from: shiftDay(today, -6), to: today});

    component.clearRange();
    const cleared = trendRequests()[0];
    expect(cleared.request.urlWithParams).toBe(URL_TREND + '?groupBy=DAY');
    expect(cleared.request.params.has('from')).toBeFalse();
    expect(cleared.request.params.has('to')).toBeFalse();
    expect(component.draft).toEqual({from: '', to: ''});
  });

  it('đổi tin giữ khoảng ngày đã áp dụng, chỉ xoá đợt', () => {
    trendRequests()[0].flush(ok(trend(5)));
    const today = todayVn();
    component.setQuick('today');
    trendRequests()[0].flush(ok(trend(1)));
    component.setPost(42);
    http.expectOne(API_URL + 'employer/posts/42/recruitment-rounds').flush(ok([]));
    expect(trendRequests()[0].request.urlWithParams)
      .toBe(URL_TREND + '?from=' + today + '&to=' + today + '&groupBy=DAY&postId=42');
  });

  it('đổi gom theo tháng giữ nguyên khoảng ngày đã áp dụng', () => {
    trendRequests()[0].flush(ok(trend(5)));
    const today = todayVn();
    component.setQuick('thisMonth');
    trendRequests()[0].flush(ok(trend(2)));
    component.setGroup('MONTH');
    expect(trendRequests()[0].request.urlWithParams)
      .toBe(URL_TREND + '?from=' + today.slice(0, 8) + '01&to=' + today + '&groupBy=MONTH');
  });

  it('đổi gom theo tháng thì gửi groupBy=MONTH', () => {
    trendRequests()[0].flush(ok(trend(5)));
    component.setGroup('MONTH');
    expect(trendRequests()[0].request.urlWithParams).toBe(URL_TREND + '?groupBy=MONTH');
  });

  it('đổi bộ lọc khi request cũ chưa về thì request cũ bị huỷ', () => {
    const first = trendRequests()[0];
    component.setGroup('MONTH');
    expect(first.cancelled).toBeTrue();
    const second = trendRequests().find(request => request !== first)!;
    second.flush(ok(trend(9)));
    fixture.detectChanges();
    expect(el.querySelector('.tr-total b')!.textContent).toBe('9');
  });

  it('400 giữ bộ lọc, 403 báo thiếu quyền, lỗi máy chủ không hiện thành 0', () => {
    trendRequests()[0].flush({}, {status: 500, statusText: 'Server Error'});
    fixture.detectChanges();
    expect(el.querySelector('.tr-failed')!.textContent).toContain('dash.err.failed');
    expect(el.querySelector('.tr-total')).toBeNull();

    component.setQuick('last30');
    trendRequests()[0].flush({}, {status: 400, statusText: 'Bad Request'});
    fixture.detectChanges();
    expect(el.querySelector('.tr-failed')!.textContent).toContain('dash.err.badRequest');
    expect(component.draft.from).toBe(shiftDay(todayVn(), -29));

    component.load();
    trendRequests()[0].flush({}, {status: 403, statusText: 'Forbidden'});
    fixture.detectChanges();
    expect(el.querySelector('.tr-failed')!.textContent).toContain('dash.err.forbidden');
  });

  it('nạp đợt của tin bị 404 thì báo không tìm thấy', () => {
    trendRequests()[0].flush(ok(trend(5)));
    component.setPost(99);
    http.expectOne(API_URL + 'employer/posts/99/recruitment-rounds').flush({}, {status: 404, statusText: 'Not Found'});
    trendRequests()[0].flush(ok(trend(0)));
    fixture.detectChanges();
    expect(el.querySelector('.tr-rounds')!.textContent).toContain('dash.err.notFound');
  });

  it('lỗi 404 khi đang lọc tin là không tìm thấy, thử lại được', () => {
    trendRequests()[0].flush(ok(trend(5)));
    component.setPost(42);
    http.expectOne(API_URL + 'employer/posts/42/recruitment-rounds').flush(ok([]));
    trendRequests()[0].flush({}, {status: 404, statusText: 'Not Found'});
    fixture.detectChanges();
    expect(el.querySelector('.tr-failed')!.textContent).toContain('dash.err.notFound');
    expect(el.querySelector('.tr-total')).toBeNull();

    (el.querySelector('.tr-failed button') as HTMLButtonElement).click();
    trendRequests()[0].flush(ok(trend(3)));
    fixture.detectChanges();
    expect(el.querySelector('.tr-total b')!.textContent).toBe('3');
  });
});

describe('trục biểu đồ', () => {
  it('đỉnh trục dọc tròn, bước 1-2-5, không quá 5 vạch', () => {
    expect(yScale(0)).toEqual({top: 0, ticks: []});
    expect(yScale(1)).toEqual({top: 1, ticks: [0, 1]});
    expect(yScale(5)).toEqual({top: 6, ticks: [0, 2, 4, 6]});
    expect(yScale(37)).toEqual({top: 40, ticks: [0, 10, 20, 30, 40]});
    expect(yScale(120).ticks.length).toBeLessThanOrEqual(5);
  });

  it('nhãn trục ngang chia đều, luôn có cột đầu và cột cuối', () => {
    const labels = Array.from({length: 30}, (_, i) => 'd' + i);
    const ticks = xTicks(labels);
    expect(ticks.length).toBeLessThanOrEqual(6);
    expect(ticks[0].label).toBe('d0');
    expect(ticks[0].edge).toBe('start');
    expect(ticks[ticks.length - 1].label).toBe('d29');
    expect(ticks[ticks.length - 1].edge).toBe('end');
    expect(xTicks(['a', 'b']).map(t => t.label)).toEqual(['a', 'b']);
  });
});

describe('DashTrendComponent — biểu đồ', () => {
  it('khoảng không có hồ sơ thì báo trống thay vì để khung rỗng; rê chuột hiện giá trị', () => {
    TestBed.configureTestingModule({
      imports: [DashTrendComponent, TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DashTrendComponent);
    const el: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(URL_POSTS).flush(ok({content: []}));

    const empty = {...trend(1), total: 0, series: trend(1).series.map(point => ({...point, count: 0}))};
    http.expectOne(req => req.url === URL_TREND).flush(ok(empty));
    fixture.detectChanges();
    expect(el.querySelector('.tr-empty')!.textContent).toContain('dash.trend.empty');

    fixture.componentInstance.load();
    http.expectOne(req => req.url === URL_TREND).flush(ok(trend(5)));
    fixture.detectChanges();
    expect(el.querySelector('.tr-empty')).toBeNull();
    expect(el.querySelectorAll('.tr-gl').length).toBeGreaterThan(1);
    expect(fixture.componentInstance.peak!.count).toBe(4);

    el.querySelectorAll('.tr-bar')[0].dispatchEvent(new Event('mouseenter'));
    fixture.detectChanges();
    expect(el.querySelector('.tr-tip')!.textContent).toContain('08/11/2026');
    expect(el.querySelector('.tr-tip b')!.textContent).toBe('4');
    http.verify();
  });
});
