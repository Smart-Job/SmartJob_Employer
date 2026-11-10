// Lịch phỏng vấn lọc theo tin + đợt tuyển: đợt chỉ có sau khi chọn tin, đi
// vào thân POST employer/interviews/search cùng các bộ lọc cũ, và nhãn "Đợt N"
// (recruitmentRound) tách khỏi "Vòng N" (roundNo, vòng phỏng vấn).

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, TestRequest, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {ToastService} from '../../../Services/toastService';
import {InterviewListComponent} from './interview-list.component';

const OK = {success: true, statusCode: 200, message: ''};
const ROUNDS = [
  {number: 2, openedAt: '2026-09-01T08:00:00Z', closedAt: null, closeReason: null, positions: 1, legacy: false, current: true},
  {number: 1, openedAt: null, closedAt: null, closeReason: null, positions: 1, legacy: true, current: false}
];

describe('InterviewListComponent — đợt tuyển', () => {

  let fixture: ComponentFixture<InterviewListComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  let warning: jasmine.Spy;

  const isSearch = (url: string) => url.endsWith('/employer/interviews/search');
  const isRounds = (postId: number) => (url: string) => url.endsWith('/employer/posts/' + postId + '/recruitment-rounds');

  function setup(query: Record<string, string>): void {
    TestBed.configureTestingModule({
      imports: [InterviewListComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap(query)}}}
      ]
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    warning = spyOn(TestBed.inject(ToastService), 'warning').and.returnValue(0);
    fixture = TestBed.createComponent(InterviewListComponent);
    fixture.detectChanges();
    http.expectOne(request => request.url.includes('/employer/posts/search')).flush({...OK, data: {content: []}});
  }

  function answer(items: unknown[] = []): TestRequest {
    const search = http.expectOne(request => isSearch(request.url));
    search.flush({...OK, data: {items: items, page: 0, totalItems: items.length, totalPages: 3}});
    fixture.detectChanges();
    return search;
  }

  afterEach(() => http.verify());

  it('không chọn tin: không hỏi đợt, không có ô đợt, thân không có postId/recruitmentRound', () => {
    setup({});
    http.expectNone(request => request.url.endsWith('/recruitment-rounds'));
    const body = answer().request.body;
    expect('postId' in body).toBeFalse();
    expect('recruitmentRound' in body).toBeFalse();
    expect(fixture.nativeElement.querySelector('#ivRound')).toBeNull();
  });

  it('chọn tin rồi chọn đợt: thân có postId + recruitmentRound cùng các bộ lọc cũ', () => {
    setup({});
    answer();
    const list = fixture.componentInstance;
    list.postId = 42;
    list.onPostChange();
    expect('recruitmentRound' in answer().request.body).toBeFalse();
    http.expectOne(request => isRounds(42)(request.url)).flush({...OK, data: ROUNDS});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#ivRound')).not.toBeNull();
    expect(list.roundOptions.map(option => option.value)).toEqual([null, 2, 1]);

    list.picked = ['CONFIRMED'];
    list.keyword = 'an';
    list.round = 2;
    list.page = 2;
    list.onRoundChange();
    const body = answer().request.body;
    expect(body).toEqual({
      page: 0, size: 20, keyword: 'an', statuses: ['CONFIRMED'], needsAction: true,
      postId: 42, recruitmentRound: 2
    });
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({postId: 42, recruitmentRound: 2});
  });

  it('đổi tin thì bỏ đợt cũ và về trang 0', () => {
    setup({postId: '42', recruitmentRound: '2'});
    http.expectOne(request => isRounds(42)(request.url)).flush({...OK, data: ROUNDS});
    expect(answer().request.body.recruitmentRound).toBe(2);
    const list = fixture.componentInstance;

    list.page = 2;
    list.postId = 43;
    list.onPostChange();
    const body = answer().request.body;
    expect(body.page).toBe(0);
    expect(body.postId).toBe(43);
    expect('recruitmentRound' in body).toBeFalse();
    http.expectOne(request => isRounds(43)(request.url)).flush({...OK, data: []});
  });

  it('về "mọi tin" thì không gửi đợt nữa', () => {
    setup({postId: '42', recruitmentRound: '2'});
    http.expectOne(request => isRounds(42)(request.url)).flush({...OK, data: ROUNDS});
    answer();
    const list = fixture.componentInstance;
    list.postId = null;
    list.onPostChange();
    const body = answer().request.body;
    expect('postId' in body).toBeFalse();
    expect('recruitmentRound' in body).toBeFalse();
    expect(list.showRounds).toBeFalse();
  });

  it('đổi tin nhanh: bỏ qua danh sách đợt về muộn của tin trước', () => {
    setup({});
    answer();
    const list = fixture.componentInstance;
    list.postId = 42;
    list.onPostChange();
    answer();
    const late = http.expectOne(request => isRounds(42)(request.url));
    list.postId = 43;
    list.onPostChange();
    answer();
    late.flush({...OK, data: ROUNDS});
    expect(list.rounds).toEqual([]);
    http.expectOne(request => isRounds(43)(request.url)).flush({...OK, data: [ROUNDS[1]]});
    expect(list.rounds.map(row => row.number)).toEqual([1]);
  });

  it('?recruitmentRound không thuộc tin: bỏ đi, báo ngắn và tìm lại không có đợt', () => {
    setup({postId: '42', recruitmentRound: '9'});
    expect(answer().request.body.recruitmentRound).toBe(9);
    http.expectOne(request => isRounds(42)(request.url)).flush({...OK, data: ROUNDS});
    expect(warning).toHaveBeenCalledOnceWith('ivList.roundInvalid');
    expect('recruitmentRound' in answer().request.body).toBeFalse();
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({postId: 42});
  });

  it('nhãn "Đợt N" lấy từ recruitmentRound, tách khỏi "Vòng N" của roundNo', () => {
    setup({});
    answer([{id: 1, applicationId: 801, recruitmentRound: 2, roundNo: 1, post: {id: 42, title: 'Lập trình viên'}}]);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.recruit-round')!.textContent!.trim()).toBe('ivList.recruitmentRound');
    expect(el.querySelector('.round-no')!.textContent!.trim()).toBe('ivList.round');
  });
});
