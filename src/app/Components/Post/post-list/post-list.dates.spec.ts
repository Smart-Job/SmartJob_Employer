// Khoảng ngày tạo tin trong danh sách bài đăng: đọc từ ?from=&to=, gửi lên
// thành createdFrom/createdTo (Đến loại trừ), ghi ngược lên đường dẫn và về
// trang đầu khi đổi.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {PostListComponent} from './post-list.component';
import {dayEndExclusiveLocal, dayStartLocal} from '../../Share/date-range-filter/date-range';

const OK = {success: true, statusCode: 200, message: ''};

describe('PostListComponent — khoảng ngày tạo tin', () => {

  let fixture: ComponentFixture<PostListComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  function setup(query: Record<string, string>): void {
    TestBed.configureTestingModule({
      imports: [PostListComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap(query)}}}
      ]
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(PostListComponent);
    fixture.detectChanges();
  }

  function answer(): TestRequest {
    const search = http.expectOne(request => request.url.endsWith('/employer/posts/search'));
    search.flush({...OK, data: {content: [], totalPages: 0, totalElements: 0, number: 0}});
    return search;
  }

  afterEach(() => http.verify());

  it('không có ?from/?to thì thân không mang createdFrom/createdTo', () => {
    setup({});
    expect(Object.keys(answer().request.body).sort()).toEqual(['page', 'size']);
  });

  it('đọc ?from/?to từ đường dẫn và gửi Đến là 00:00 ngày hôm sau', () => {
    setup({from: '2026-11-01', to: '2026-11-08', status: 'ACTIVE'});
    const body = answer().request.body;
    expect(body.status).toBe('ACTIVE');
    expect(body.createdFrom).toBe(dayStartLocal('2026-11-01'));
    expect(body.createdTo).toBe(dayEndExclusiveLocal('2026-11-08'));
  });

  it('?from/?to ngược chiều hoặc sai dạng thì bỏ, không gửi khoảng chắc chắn bị 400', () => {
    setup({from: '2026-11-08', to: '2026-11-01'});
    const body = answer().request.body;
    expect(body.createdFrom).toBe(dayStartLocal('2026-11-08'));
    expect('createdTo' in body).toBeFalse();
  });

  it('đổi khoảng ngày: ghi lên đường dẫn (giữ ?status), về trang đầu', () => {
    setup({});
    answer();
    const list = fixture.componentInstance;
    list.page = 3;
    list.onDateRange({from: '2026-11-01', to: ''});
    const body = answer().request.body;
    expect(body.page).toBe(0);
    expect(body.createdFrom).toBe(dayStartLocal('2026-11-01'));
    expect('createdTo' in body).toBeFalse();
    const extras = navigate.calls.mostRecent().args[1];
    expect(extras.queryParams).toEqual({from: '2026-11-01', to: null});
    expect(extras.queryParamsHandling).toBe('merge');
  });
});
