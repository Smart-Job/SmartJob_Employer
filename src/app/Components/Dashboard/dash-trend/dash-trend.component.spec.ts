// Biểu đồ lượt ứng tuyển: tham số mặc định, bộ lọc tin/đợt, kiểm khoảng ngày
// trước khi gửi, và bỏ bản trả về muộn của bộ lọc cũ.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {TranslateModule} from '@ngx-translate/core';

import {API_URL} from '../../../app.config';
import {todayVn} from '../dash-format';
import {DashTrendComponent} from './dash-trend.component';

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

  it('khoảng ngày sai thì báo ngay và không gửi đi', () => {
    trendRequests()[0].flush(ok(trend(5)));
    component.setRange({from: '', to: '2999-01-01'});
    component.setRange({from: '2020-01-01', to: '2021-06-01'});
    expect(trendRequests().length).toBe(0);
    fixture.detectChanges();
    expect(el.querySelector('.tr-invalid')!.textContent).toContain('dash.trend.errTooLong');

    const today = todayVn();
    component.setRange({from: today, to: today});
    expect(trendRequests()[0].request.urlWithParams).toBe(URL_TREND + '?from=' + today + '&to=' + today + '&groupBy=DAY');
  });

  it('đổi gom theo tháng thì gửi groupBy=MONTH', () => {
    trendRequests()[0].flush(ok(trend(5)));
    component.setGroup('MONTH');
    expect(trendRequests()[0].request.urlWithParams).toBe(URL_TREND + '?groupBy=MONTH');
  });

  it('bản trả về muộn của bộ lọc cũ bị bỏ qua', () => {
    const first = trendRequests()[0];
    component.setGroup('MONTH');
    const second = trendRequests().find(request => request !== first)!;
    second.flush(ok(trend(9)));
    first.flush(ok(trend(5)));
    fixture.detectChanges();
    expect(el.querySelector('.tr-total b')!.textContent).toBe('9');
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
