// Dạng bảng cột của danh sách hồ sơ: giữ trên đường dẫn, nạp một lần tối đa
// 100 đơn với cùng bộ lọc, và nói rõ khi còn đơn chưa hiện.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {ApplicationListComponent, BOARD_SIZE} from './application-list.component';

const OK = {success: true, statusCode: 200, message: ''};

describe('ApplicationListComponent — dạng bảng cột', () => {

  let fixture: ComponentFixture<ApplicationListComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  let el: HTMLElement;

  const isSearch = (url: string) => url.endsWith('/employer/applications/search');
  const isOverview = (url: string) => url.includes('/employer/applications/overview');

  function setup(query: Record<string, string>): void {
    TestBed.configureTestingModule({
      imports: [ApplicationListComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap(query)}}}
      ]
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(ApplicationListComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(request => request.url.includes('/employer/posts/search')).flush({...OK, data: {content: []}});
  }

  function answer(items: unknown[], totalItems: number): TestRequest {
    const search = http.expectOne(request => isSearch(request.url));
    search.flush({...OK, data: {items: items, page: 0, totalItems: totalItems, totalPages: 1}});
    http.match(request => isOverview(request.url)).forEach(request =>
      request.flush({...OK, data: {total: totalItems, byStatus: {APPLIED: totalItems}}}));
    fixture.detectChanges();
    return search;
  }

  const rows = [{id: 7, status: 'APPLIED', fullName: 'An'}];

  it('?view=board mở thẳng bảng cột, nạp một trang 100 đơn', () => {
    setup({view: 'board'});
    const search = answer(rows, 1);
    expect(search.request.body.size).toBe(BOARD_SIZE);
    expect(search.request.body.page).toBe(0);
    expect(el.querySelector('app-application-board')).not.toBeNull();
    expect(el.querySelector('.app-table')).toBeNull();
    expect(el.querySelector('.board-note')).toBeNull();
  });

  it('mặc định là danh sách 20 đơn một trang', () => {
    setup({});
    const search = answer(rows, 1);
    expect(search.request.body.size).toBe(20);
    expect(el.querySelector('.app-table')).not.toBeNull();
    expect(el.querySelector('app-application-board')).toBeNull();
  });

  it('đổi sang bảng thì ghi ?view=board, giữ tin đang lọc, và nạp lại', () => {
    setup({});
    answer(rows, 1);
    fixture.componentInstance.postId = null;
    fixture.componentInstance.keyword = 'an';

    fixture.componentInstance.setView('board');
    const search = answer(rows, 1);
    expect(search.request.body.size).toBe(BOARD_SIZE);
    expect(search.request.body.keyword).toBe('an');
    const params = navigate.calls.mostRecent().args[1].queryParams;
    expect(params.view).toBe('board');
  });

  it('còn đơn chưa nạp thì nói rõ', () => {
    setup({view: 'board'});
    answer(rows, 140);
    expect(el.querySelector('.board-note')!.textContent).toContain('appBoard.truncated');
  });

  it('dạng bảng không có dải phân trang', () => {
    setup({view: 'board'});
    const search = http.expectOne(request => isSearch(request.url));
    search.flush({...OK, data: {items: rows, page: 0, totalItems: 300, totalPages: 3}});
    fixture.detectChanges();
    expect(el.querySelector('.pager')).toBeNull();
  });
});
