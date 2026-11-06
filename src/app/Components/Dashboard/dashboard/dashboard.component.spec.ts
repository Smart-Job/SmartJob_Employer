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

  const stats = () => Array.from(el.querySelectorAll('.db-stat b')).map(node => node.textContent);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardComponent);
    el = fixture.nativeElement;
  });

  it('hiện hồ sơ mới, phỏng vấn sắp tới và tin đang đăng', () => {
    open(overview());
    expect(stats()).toEqual(['4', '7', '2']);
    expect(el.textContent).toContain('ACME');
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

  it('công ty đã xác minh hoặc đang chờ duyệt thì không nhắc', () => {
    open(overview({companyVerificationStatus: 'PENDING'}));
    expect(el.querySelector('.db-notice')).toBeNull();
  });

  it('công ty bị từ chối thì nhắc, kèm đường sang hồ sơ công ty', () => {
    open(overview({companyVerificationStatus: 'REJECTED'}));
    expect(el.querySelector('.db-notice')!.textContent).toContain('dash.notice.REJECTED');
    expect(el.querySelector('.db-notice a')!.getAttribute('href')).toBe('/update-company-info');
  });

  it('tài khoản chưa có công ty vẫn dựng được', () => {
    open(overview({companyId: null, companyName: null, companyVerificationStatus: null}));
    expect(el.textContent).toContain('dash.companyUnnamed');
    expect(el.querySelector('.db-notice')!.textContent).toContain('dash.notice.NOT_SUBMITTED');
  });

  it('API lỗi thì báo và cho thử lại', () => {
    fixture.detectChanges();
    http.expectOne(URL_OVERVIEW).flush({message: 'x'}, {status: 500, statusText: 'Error'});
    fixture.detectChanges();
    expect(el.textContent).toContain('dash.loadFailed');

    (el.querySelector('.db-failed button') as HTMLButtonElement).click();
    http.expectOne(URL_OVERVIEW).flush({success: true, statusCode: 200, message: '', data: overview()});
    fixture.detectChanges();
    expect(stats()).toEqual(['4', '7', '2']);
    expect(el.querySelector('.db-failed')).toBeNull();
  });
});
