// Việc cần xử lý: số đếm, danh sách xem trước, đường dẫn và lỗi riêng của phần.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {API_URL} from '../../../app.config';
import {DashTasksComponent} from './dash-tasks.component';

const URL_TASKS = API_URL + 'employer/dashboard/tasks';

const tasks = () => ({
  generatedAt: '2026-11-09T03:00:00Z', companyId: 3,
  newApplications: 1234, upcomingInterviews: 0, expiringPosts: 1, expiringWithinDays: 7,
  recentApplications: [{applicationId: 11, postId: 5, postTitle: 'Thiết kế', recruitmentRound: 2,
    candidateName: 'An', appliedAt: '2026-11-08T17:30:00Z', status: 'APPLIED'}],
  nextInterviews: [{interviewId: 21, applicationId: 11, postId: 5, postTitle: 'Thiết kế', recruitmentRound: 2,
    interviewRoundNo: 3, candidateName: 'An', scheduledAt: '2026-11-10T02:00:00Z', endsAt: '2026-11-10T03:00:00Z',
    status: 'SCHEDULED'}],
  soonExpiringPosts: [{postId: 31, title: 'Kế toán', recruitmentRound: 1, expiresAt: '2026-11-12T05:00:00Z'}]
});

describe('DashTasksComponent', () => {

  let fixture: ComponentFixture<DashTasksComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashTasksComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashTasksComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function flush(): void {
    const request = http.expectOne(req => req.url === URL_TASKS);
    expect(request.request.urlWithParams).toBe(URL_TASKS + '?previewLimit=5');
    request.flush({success: true, statusCode: 200, message: '', data: tasks()});
    fixture.detectChanges();
  }

  const href = (selector: string) => el.querySelector(selector)!.getAttribute('href');

  it('số đếm theo vi-VN; số 0 thật vẫn là 0', () => {
    flush();
    const numbers = Array.from(el.querySelectorAll('.tk-stat b')).map(node => node.textContent);
    expect(numbers).toEqual(['1.234', '0', '1']);
  });

  it('thẻ hồ sơ mới mở danh sách APPLIED, không kèm ngày hay đợt', () => {
    flush();
    expect(href('.tk-stat')).toBe('/applications?status=APPLIED');
  });

  it('từng dòng dẫn sang hồ sơ, buổi phỏng vấn và tin', () => {
    flush();
    expect(href('.tk-app a')).toBe('/applications/11');
    expect(href('.tk-iv a')).toBe('/interviews/21');
    expect(href('.tk-post a')).toBe('/posts/31');
  });

  it('phân biệt đợt tuyển của bài với vòng phỏng vấn của đơn', () => {
    flush();
    const interview = el.querySelector('.tk-iv')!.textContent!;
    expect(interview).toContain('dash.interviewRound');
    expect(interview).toContain('dash.round');
    expect(el.querySelector('.tk-app')!.textContent).not.toContain('dash.interviewRound');
  });

  it('thời gian còn lại của tin sắp hết hạn tính từ generatedAt', () => {
    flush();
    expect(fixture.componentInstance.left('2026-11-12T05:00:00Z')).toEqual({key: 'dash.left.days', count: 3});
    expect(el.querySelector('.tk-left')!.textContent).toContain('dash.left.days');
  });

  it('lỗi thì báo ở phần này, không hiện số 0, bấm thử lại thì nạp lại', () => {
    http.expectOne(req => req.url === URL_TASKS).flush({}, {status: 404, statusText: 'Not Found'});
    fixture.detectChanges();
    expect(el.querySelector('.tk-failed')!.textContent).toContain('dash.err.unavailable');
    expect(el.querySelector('.tk-stat')).toBeNull();

    (el.querySelector('.tk-failed button') as HTMLButtonElement).click();
    flush();
    expect(el.querySelector('.tk-failed')).toBeNull();
    expect(el.querySelectorAll('.tk-stat').length).toBe(3);
  });
});
