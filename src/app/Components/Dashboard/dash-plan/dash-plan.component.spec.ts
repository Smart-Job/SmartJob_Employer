// Gói dịch vụ: không giới hạn là "Không giới hạn" chứ không phải 0, và
// remaining của BE đã trừ reserved — FE không trừ thêm.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {API_URL} from '../../../app.config';
import {DashPlanComponent, quotaLine} from './dash-plan.component';

const URL_SUB = API_URL + 'employer/subscription';

describe('quotaLine', () => {

  it('limit null là không giới hạn, kể cả khi remaining vắng mặt', () => {
    expect(quotaLine('posts', {limit: null, used: 7})).toEqual(jasmine.objectContaining({unlimited: true, remaining: null}));
    expect(quotaLine('posts', {used: 7})!.unlimited).toBeTrue();
  });

  it('dùng thẳng remaining của BE, không trừ reserved lần nữa', () => {
    // limit 100, used 30, reserved 20 → BE đã trả remaining 50.
    const line = quotaLine('interviewMinutes', {limit: 100, used: 30, remaining: 50, reserved: 20})!;
    expect(line.remaining).toBe(50);
    expect(line.reserved).toBe(20);
    expect(quotaLine('featured', {limit: 3, used: 0, remaining: 3})!.reserved).toBeNull();
  });
});

describe('DashPlanComponent', () => {

  let fixture: ComponentFixture<DashPlanComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashPlanComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashPlanComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const quota = (key: string) => el.querySelector('[data-q="' + key + '"]')!.textContent!;

  it('hiện tên gói, mốc hết hạn, mốc cấp lại và ba hạn mức', () => {
    http.expectOne(URL_SUB).flush({success: true, statusCode: 200, message: '', data: {
      planName: 'Pro', free: false, endsAt: '2026-12-31T17:00:00Z', cycleEnd: '2026-11-30T17:00:00Z',
      posts: {limit: null, used: 12},
      featured: {limit: 5, used: 2, remaining: 3},
      interviewMinutes: {limit: 100, used: 30, remaining: 50, reserved: 20}
    }});
    fixture.detectChanges();

    expect(el.querySelector('.pl-name')!.textContent).toContain('Pro');
    expect(el.querySelector('.pl-dates')!.textContent).toContain('dash.plan.endsAt');
    expect(el.querySelector('.pl-dates')!.textContent).toContain('dash.plan.cycleEnd');
    expect(quota('posts')).toContain('dash.plan.unlimited');
    expect(quota('featured')).toContain('dash.plan.remaining');
    expect(quota('featured')).not.toContain('dash.plan.reserved');
    expect(quota('interviewMinutes')).toContain('dash.plan.reserved');
    expect(fixture.componentInstance.lines.find(line => line.key === 'interviewMinutes')!.remaining).toBe(50);
  });

  it('gói Miễn phí không có endsAt vẫn hiện', () => {
    http.expectOne(URL_SUB).flush({success: true, statusCode: 200, message: '', data: {
      planName: 'Miễn phí', free: true, cycleEnd: '2026-11-30T17:00:00Z', posts: {limit: 3, used: 0, remaining: 3}
    }});
    fixture.detectChanges();
    expect(el.querySelector('.pl-tag')!.textContent).toContain('dash.plan.free');
    expect(el.querySelector('.pl-dates')!.textContent).not.toContain('dash.plan.endsAt');
  });

  it('lỗi thì báo và thử lại được', () => {
    http.expectOne(URL_SUB).flush({}, {status: 500, statusText: 'Error'});
    fixture.detectChanges();
    expect(el.querySelector('.pl-failed')).not.toBeNull();
    (el.querySelector('.pl-failed button') as HTMLButtonElement).click();
    http.expectOne(URL_SUB).flush({success: true, statusCode: 200, message: '', data: {planName: 'Pro'}});
    fixture.detectChanges();
    expect(el.querySelector('.pl-failed')).toBeNull();
  });
});
