// Danh sách việc khởi đầu: đọc hai bước từ overview, bước gói từ
// employer/subscription; ẩn khi đã xác minh và đã đăng tin.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {EmployerOverview} from '../../../Models/dashboard';
import {DashOnboardingComponent, onboardingNeeded, onboardingSteps} from './dash-onboarding.component';

const overview = (extra: Partial<EmployerOverview> = {}): EmployerOverview => ({
  companyId: 1, companyName: 'ACME', companyVerificationStatus: 'NOT_SUBMITTED',
  totalPosts: 0, postsByStatus: {}, totalApplications: 0, applicationsByStatus: {},
  upcomingInterviews: 0,
  ...extra
});

describe('onboarding', () => {

  it('cần khi chưa xác minh hoặc chưa đăng tin nào; tin nháp không tính', () => {
    expect(onboardingNeeded(overview())).toBeTrue();
    expect(onboardingNeeded(overview({companyVerificationStatus: 'VERIFIED', postsByStatus: {DRAFT: 2}}))).toBeTrue();
    expect(onboardingNeeded(overview({companyVerificationStatus: 'VERIFIED', postsByStatus: {EXPIRED: 1}}))).toBeFalse();
    expect(onboardingNeeded(null)).toBeFalse();
  });

  it('gói Miễn phí không giữ danh sách ở lại', () => {
    expect(onboardingNeeded(overview({companyVerificationStatus: 'VERIFIED', postsByStatus: {ACTIVE: 1}}))).toBeFalse();
  });

  it('đang chờ duyệt thì bước xác minh chưa xong nhưng không có gì để bấm', () => {
    const [verify] = onboardingSteps(overview({companyVerificationStatus: 'PENDING'}), null);
    expect(verify.done).toBeFalse();
    expect(verify.link).toBeUndefined();
  });

  it('có tin nháp thì dẫn sang danh sách tin nháp, chưa có thì sang tạo tin', () => {
    expect(onboardingSteps(overview({postsByStatus: {DRAFT: 1}}), null)[1].query).toEqual({status: 'DRAFT'});
    expect(onboardingSteps(overview(), null)[1].link).toBe('/create-post');
  });

  it('chưa đọc được gói thì bỏ bước gói', () => {
    expect(onboardingSteps(overview(), null).length).toBe(2);
    expect(onboardingSteps(overview(), {free: true})[2]).toEqual(jasmine.objectContaining({key: 'plan', done: false}));
    expect(onboardingSteps(overview(), {free: false})[2].done).toBeTrue();
  });
});

describe('DashOnboardingComponent', () => {

  let fixture: ComponentFixture<DashOnboardingComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashOnboardingComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashOnboardingComponent);
    el = fixture.nativeElement;
    fixture.componentRef.setInput('overview', overview({companyVerificationStatus: 'REJECTED'}));
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('ba bước kèm đường đi cho từng việc', () => {
    http.expectOne(request => request.url.endsWith('/employer/subscription'))
      .flush({success: true, statusCode: 200, message: '', data: {free: true}});
    fixture.detectChanges();

    const links = Array.from(el.querySelectorAll('.ob-link')).map(node => node.getAttribute('href'));
    expect(links).toEqual(['/update-company-info', '/create-post', '/subscription']);
    expect(el.textContent).toContain('dash.notice.REJECTED');
  });

  it('nạp gói hỏng thì vẫn hiện hai bước kia', () => {
    http.expectOne(request => request.url.endsWith('/employer/subscription'))
      .flush({message: 'x'}, {status: 500, statusText: 'x'});
    fixture.detectChanges();
    expect(el.querySelectorAll('.ob-step').length).toBe(2);
  });
});
