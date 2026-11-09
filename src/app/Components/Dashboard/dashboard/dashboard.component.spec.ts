import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {API_URL} from '../../../app.config';
import {DashboardComponent} from './dashboard.component';

const URL_OVERVIEW = API_URL + 'employer/dashboard/overview';

const overview = (extra: object = {}) => ({
  companyId: 1, companyName: 'ACME', companyVerificationStatus: 'VERIFIED',
  totalPosts: 3, postsByStatus: {DRAFT: 1, ACTIVE: 2, CLOSED: 0, EXPIRED: 0},
  totalApplications: 9, applicationsByStatus: {APPLIED: 4, REVIEWING: 5},
  upcomingInterviews: 7,
  ...extra
});

describe('DashboardComponent', () => {

  let fixture: ComponentFixture<DashboardComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  function open(data: unknown): void {
    fixture.detectChanges();
    http.expectOne(URL_OVERVIEW).flush({success: true, statusCode: 200, message: '', data});
    fixture.detectChanges();
  }

  const ok = (data: unknown) => ({success: true, statusCode: 200, message: '', data});
  const detail = (path: string) => (request: {url: string}) => request.url === API_URL + path;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardComponent);
    el = fixture.nativeElement;
  });

  it('hiện tên công ty và hai cột số theo trạng thái từ overview', () => {
    open(overview());
    expect(el.textContent).toContain('ACME');
    expect(el.querySelectorAll('.db-row').length).toBeGreaterThan(0);
  });

  it('có công ty thì gọi song song bốn API chi tiết với tham số mặc định', () => {
    open(overview());
    expect(http.expectOne(detail('employer/dashboard/tasks')).request.urlWithParams)
      .toBe(API_URL + 'employer/dashboard/tasks?previewLimit=5');
    expect(http.expectOne(detail('employer/dashboard/applications')).request.urlWithParams)
      .toBe(API_URL + 'employer/dashboard/applications?groupBy=DAY');
    expect(http.expectOne(detail('employer/dashboard/posts')).request.urlWithParams)
      .toBe(API_URL + 'employer/dashboard/posts?page=0&size=20');
    http.expectOne(detail('employer/subscription'));
  });

  it('chưa có công ty thì chỉ hướng dẫn khởi đầu, không gọi API chi tiết', () => {
    open(overview({companyId: null, companyName: null, companyVerificationStatus: null, postsByStatus: {}}));
    expect(http.match(detail('employer/dashboard/tasks')).length).toBe(0);
    expect(http.match(detail('employer/dashboard/applications')).length).toBe(0);
    expect(http.match(detail('employer/dashboard/posts')).length).toBe(0);
    expect(el.querySelector('app-dash-tasks')).toBeNull();
    expect(el.querySelector('app-dash-onboarding')).not.toBeNull();
  });

  it('ba API mới trả 404 (BE chưa triển khai) thì báo lỗi từng phần, overview và gói vẫn hiện', () => {
    open(overview());
    const missing = {status: 404, statusText: 'Not Found'};
    http.expectOne(detail('employer/dashboard/tasks')).flush({}, missing);
    http.expectOne(detail('employer/dashboard/applications')).flush({}, missing);
    http.expectOne(detail('employer/dashboard/posts')).flush({}, missing);
    http.expectOne(detail('employer/subscription')).flush(ok({planName: 'Pro', free: false}));
    fixture.detectChanges();

    for (const part of ['.tk-failed', '.tr-failed', '.ps-failed']) {
      expect(el.querySelector(part)!.textContent).toContain('dash.err.unavailable');
    }
    expect(el.querySelector('.pl-name')!.textContent).toContain('Pro');
    expect(el.querySelector('.db-failed')).toBeNull();
    expect(el.querySelectorAll('.db-row').length).toBeGreaterThan(0);
    // Lỗi không bao giờ hiện thành số 0.
    expect(el.querySelector('.tk-stat')).toBeNull();
    expect(el.querySelector('.tr-total')).toBeNull();
  });

  it('trạng thái backend không trả về thì tính là 0, không vỡ', () => {
    open(overview());
    const rows = Array.from(el.querySelectorAll('.db-row'));
    const hired = rows.find(row => row.textContent!.includes('appList.status.HIRED'))!;
    expect(hired.querySelector('b')!.textContent).toBe('0');
    expect(hired.querySelector('b')!.classList).toContain('is-zero');
  });

  it('hàng dẫn sang danh sách đã lọc đúng trạng thái', () => {
    open(overview());
    const link = el.querySelector('.db-row a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/applications?status=APPLIED');
  });

  // Lời nhắc xác minh nay là bước đầu của danh sách việc khởi đầu.
  const start = () => el.querySelector('app-dash-onboarding');

  it('đã xác minh và đã đăng tin thì không hiện danh sách khởi đầu', () => {
    open(overview());
    expect(start()).toBeNull();
  });

  it('đang chờ duyệt thì bước xác minh không có gì để bấm', () => {
    open(overview({companyVerificationStatus: 'PENDING', postsByStatus: {}}));
    expect(start()!.textContent).toContain('dash.start.verifyPending');
    expect(start()!.querySelector('.ob-step')!.querySelector('a')).toBeNull();
  });

  it('công ty bị từ chối thì nhắc, kèm đường sang hồ sơ công ty', () => {
    open(overview({companyVerificationStatus: 'REJECTED'}));
    expect(start()!.textContent).toContain('dash.notice.REJECTED');
    expect(start()!.querySelector('.ob-step a')!.getAttribute('href')).toBe('/update-company-info');
  });

  it('tài khoản chưa có công ty vẫn dựng được', () => {
    open(overview({companyId: null, companyName: null, companyVerificationStatus: null}));
    expect(el.textContent).toContain('dash.companyUnnamed');
    expect(start()!.textContent).toContain('dash.notice.NOT_SUBMITTED');
  });

  it('có hồ sơ thì vẽ phễu từ số theo trạng thái', () => {
    open(overview());
    expect(el.querySelectorAll('.fn-step').length).toBe(5);
    expect(el.querySelector('.fn-count')!.textContent).toBe('9');
  });

  it('API lỗi thì báo và cho thử lại', () => {
    fixture.detectChanges();
    http.expectOne(URL_OVERVIEW).flush({message: 'x'}, {status: 500, statusText: 'Error'});
    fixture.detectChanges();
    expect(el.textContent).toContain('dash.loadFailed');

    (el.querySelector('.db-failed button') as HTMLButtonElement).click();
    http.expectOne(URL_OVERVIEW).flush({success: true, statusCode: 200, message: '', data: overview()});
    fixture.detectChanges();
    expect(el.textContent).toContain('ACME');
    expect(el.querySelector('.db-failed')).toBeNull();
  });
});
