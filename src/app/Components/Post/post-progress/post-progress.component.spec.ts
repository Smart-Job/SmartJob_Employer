// Khối tiến độ tuyển: đếm HIRED theo đúng đợt hiện tại, nói hạn nhận hồ sơ, và
// nhắc khi thời hạn hiển thị sắp hết. Đếm hỏng thì im lặng.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {TranslateModule} from '@ngx-translate/core';

import {PostSummary, RecruitmentRound} from '../../../Models/post';
import {PostProgressComponent} from './post-progress.component';

const OK = {success: true, statusCode: 200, message: ''};
const ROUND: RecruitmentRound = {number: 2, openedAt: null, closedAt: null, closeReason: null, positions: 4, legacy: false, current: true};

describe('PostProgressComponent', () => {

  let fixture: ComponentFixture<PostProgressComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  // 9:00 ngày 09/11/2026, giờ máy.
  const today = new Date(2026, 10, 9, 9, 0);
  const inDays = (days: number) => new Date(2026, 10, 9 + days, 23, 0).toISOString();

  const isOverview = (url: string) => url.includes('/employer/applications/overview');

  function open(post: Partial<PostSummary>, round: RecruitmentRound | null = ROUND): void {
    fixture.componentRef.setInput('post', {id: 42, ...post});
    fixture.componentRef.setInput('round', round);
    fixture.detectChanges();
  }

  function hired(count: number): void {
    const request = http.expectOne(request => isOverview(request.url));
    expect(request.request.urlWithParams).toContain('postId=42&recruitmentRound=2');
    request.flush({...OK, data: {total: 9, byStatus: {HIRED: count, APPLIED: 7}}});
    fixture.detectChanges();
  }

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(today);
    TestBed.configureTestingModule({
      imports: [PostProgressComponent, TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PostProgressComponent);
    el = fixture.nativeElement;
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    http.verify();
  });

  it('đếm HIRED của đúng đợt hiện tại và vẽ thanh theo chỉ tiêu của đợt', () => {
    open({status: 'ACTIVE', expireDate: inDays(5)});
    hired(1);

    const bar = el.querySelector('.pp-bar') as HTMLElement;
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('4');
    expect((bar.querySelector('span') as HTMLElement).style.width).toBe('25%');
    expect(el.textContent).toContain('postProgress.remaining');
    expect(el.querySelector('.pp-round')).not.toBeNull();
  });

  it('đủ chỉ tiêu thì nói đã tuyển đủ', () => {
    open({status: 'ACTIVE'});
    hired(4);
    expect(el.textContent).toContain('postProgress.filled');
    expect(el.querySelector('.pp-bar span')!.classList).toContain('is-full');
  });

  it('nói số ngày còn nhận hồ sơ, và hết hạn khi mốc đã qua', () => {
    open({status: 'ACTIVE', expireDate: inDays(5)});
    hired(0);
    expect(fixture.componentInstance.expireLeft).toBe(5);
    expect(el.querySelector('.pp-deadline')!.textContent).toContain('postProgress.expire.days');

    fixture.componentRef.setInput('post', {id: 42, status: 'ACTIVE', expireDate: inDays(-2)});
    fixture.detectChanges();
    expect(el.querySelector('.pp-deadline')!.textContent).toContain('postProgress.expire.passed');
  });

  it('tin nháp thì không nói hạn', () => {
    open({status: 'DRAFT', expireDate: inDays(5)}, null);
    http.expectNone(request => isOverview(request.url));
    expect(el.querySelector('.pp')).toBeNull();
  });

  it('nhắc khi thời hạn hiển thị còn từ 3 ngày trở xuống, im khi còn xa', () => {
    open({status: 'ACTIVE', paidUntil: inDays(3)});
    hired(0);
    expect(el.querySelector('.pp-warn')!.textContent).toContain('postProgress.paid.days');

    fixture.componentRef.setInput('post', {id: 42, status: 'ACTIVE', paidUntil: inDays(10)});
    fixture.detectChanges();
    expect(el.querySelector('.pp-warn')).toBeNull();

    fixture.componentRef.setInput('post', {id: 42, status: 'ACTIVE', paidUntil: inDays(-1)});
    fixture.detectChanges();
    expect(el.querySelector('.pp-warn')!.textContent).toContain('postProgress.paid.passed');
  });

  it('đếm hỏng thì ẩn thanh nhưng vẫn nói hạn', () => {
    open({status: 'ACTIVE', expireDate: inDays(1)});
    http.expectOne(request => isOverview(request.url)).flush({message: 'x'}, {status: 500, statusText: 'x'});
    fixture.detectChanges();
    expect(el.querySelector('.pp-bar')).toBeNull();
    expect(el.querySelector('.pp-deadline')).not.toBeNull();
  });

  it('chưa có đợt thì không hỏi số đếm', () => {
    open({status: 'ACTIVE', expireDate: inDays(1)}, null);
    http.expectNone(request => isOverview(request.url));
    expect(el.querySelector('.pp-bar')).toBeNull();
  });
});
