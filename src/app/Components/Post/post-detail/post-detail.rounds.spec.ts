// Khối đợt tuyển ở chi tiết tin: nút "Xem hồ sơ" mở đúng tin + đợt, "Hồ sơ mọi
// đợt" chỉ mang postId; tình trạng đợt đọc từ closeReason/closedAt, không suy
// từ `current`; đợt cũ (legacy) thiếu mốc thì hiện '—'.

import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';
import {of} from 'rxjs';

import {PostSummary, RecruitmentRound} from '../../../Models/post';
import {PostDetailComponent} from './post-detail.component';

describe('PostDetailComponent — đợt tuyển', () => {

  let detail: PostDetailComponent;
  let navigate: jasmine.Spy;

  const round = (patch: Partial<RecruitmentRound>): RecruitmentRound =>
    ({number: 1, openedAt: null, closedAt: null, closeReason: null, positions: 1, legacy: false, current: false, ...patch});

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PostDetailComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide: ActivatedRoute, useValue: {paramMap: of(convertToParamMap({})), snapshot: {queryParamMap: convertToParamMap({})}}}
      ]
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    // Không gọi ngOnInit: chỉ thử phần đợt tuyển, không nạp tin.
    detail = TestBed.createComponent(PostDetailComponent).componentInstance;
    detail.postId = 42;
    detail.post = {id: 42, status: 'ACTIVE'} as PostSummary;
    detail.rounds = [round({number: 2, current: true}), round({number: 1, legacy: true})];
  });

  it('"Xem hồ sơ" của một đợt mang postId + recruitmentRound', () => {
    detail.goToRound(2);
    expect(navigate).toHaveBeenCalledWith(['/applications'], {queryParams: {postId: 42, recruitmentRound: 2}});
  });

  it('"Hồ sơ mọi đợt" chỉ mang postId', () => {
    detail.goToRound('all');
    expect(navigate).toHaveBeenCalledWith(['/applications'], {queryParams: {postId: 42}});
  });

  it('tình trạng đợt: closeReason, rồi closedAt; current chỉ "đang nhận" khi tin ACTIVE và chưa đóng', () => {
    expect(detail.roundState(round({current: true, closeReason: 'EXPIRED', closedAt: '2026-10-01T00:00:00Z'})))
      .toBe('postRound.reason.EXPIRED');
    expect(detail.roundState(round({current: false, closedAt: '2026-10-01T00:00:00Z'}))).toBe('postRound.closed');
    expect(detail.roundState(round({current: true}))).toBe('postRound.open');

    detail.post = {id: 42, status: 'CLOSED'} as PostSummary;
    expect(detail.roundState(round({current: true}))).toBe('');
  });

  it('đợt legacy thiếu mốc hiện "—", không đoán ngày', () => {
    expect(detail.roundEnd(round({legacy: true}))).toBe('—');
    expect(detail.roundEnd(round({legacy: true, current: true}))).toBe('—');
    expect(detail.roundState(round({legacy: true}))).toBe('');
  });
});
