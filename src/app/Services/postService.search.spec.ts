// Thân của employer/posts/search: chỉ mang những gì đang lọc.

import {HttpClient, provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';

import {PostService} from './postService';
import {dayEndExclusiveLocal, dayStartLocal} from '../Components/Share/date-range-filter/date-range';

describe('PostService.searchPosts — thân yêu cầu', () => {

  let service: PostService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    http = TestBed.inject(HttpTestingController);
    service = new PostService(TestBed.inject(HttpClient));
  });

  afterEach(() => http.verify());

  it('từ khoá và trạng thái rỗng bị bỏ khỏi thân', () => {
    service.searchPosts({keyword: '  ', status: '', page: 0, size: 20}).subscribe();
    const request = http.expectOne(row => row.url.endsWith('/employer/posts/search'));
    expect(request.request.body).toEqual({page: 0, size: 20});
    request.flush({});
  });

  it('có lọc thì gửi đúng giá trị, từ khoá đã cắt khoảng trắng', () => {
    service.searchPosts({keyword: ' java ', status: 'ACTIVE', page: 1, size: 20}).subscribe();
    const request = http.expectOne(row => row.url.endsWith('/employer/posts/search'));
    expect(request.request.body).toEqual({page: 1, size: 20, keyword: 'java', status: 'ACTIVE'});
    request.flush({});
  });

  it('khoảng ngày tạo: createdTo là 00:00 ngày SAU (loại trừ), đầu trống thì vắng', () => {
    service.searchPosts({keyword: '', status: '', createdFrom: '2026-11-01', createdTo: '2026-11-08',
      page: 0, size: 20}).subscribe();
    let request = http.expectOne(row => row.url.endsWith('/employer/posts/search'));
    expect(request.request.body.createdFrom).toBe(dayStartLocal('2026-11-01'));
    expect(request.request.body.createdTo).toBe(dayEndExclusiveLocal('2026-11-08'));
    expect(Date.parse(request.request.body.createdTo)).toBe(new Date(2026, 10, 9).getTime());
    request.flush({});

    service.searchPosts({keyword: '', status: '', createdFrom: '', createdTo: '2026-11-08',
      page: 0, size: 20}).subscribe();
    request = http.expectOne(row => row.url.endsWith('/employer/posts/search'));
    expect(Object.keys(request.request.body).sort()).toEqual(['createdTo', 'page', 'size']);
    request.flush({});
  });
});
