// Hồ sơ ứng tuyển nhận được — ghép hai API:
//   POST employer/applications/search    danh sách có phân trang
//   GET  employer/applications/overview  số đơn theo từng trạng thái
//
// Hai lệnh không chạy cùng nhịp. Số đếm nhận CÙNG phạm vi với danh sách (tin,
// đợt, từ khoá, khoảng ngày — xem scope()) nhưng KHÔNG nhận trạng thái: nếu nó
// cũng co theo trạng thái thì mỗi ô chỉ còn hiện số của chính nó, các ô khác
// về 0, và dãy lọc mất hết ý nghĩa. Nên overview chỉ gọi lại khi phạm vi đổi,
// còn search gọi lại cả khi đổi trạng thái hay đổi trang.
//
// Đợt tuyển: chọn một tin ngay trên màn này thì nạp các đợt của nó và mặc định
// chọn đợt mới nhất (`current`), vì đơn của đợt trước đã xử lý xong và chỉ làm
// rối hàng đợi. Số đợt đang chọn đi vào CẢ danh sách lẫn overview; "Tất cả đợt"
// là bỏ tham số ở cả hai, "Tất cả tin" là bỏ cả tin lẫn đợt.
//
// Đường dẫn: ?postId=42&recruitmentRound=2 là một đợt; chỉ ?postId=42 là mọi
// đợt của tin (nút "Hồ sơ mọi đợt" ở chi tiết tin gửi đúng như vậy).

import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, OnDestroy, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {
  Application,
  ApplicationOverview,
  ApplicationStatus,
  PageEnvelope,
  STATUS_TABS
} from '../../../Models/application';
import {PageResult, PostSummary, RecruitmentRound} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {ApplicationService} from '../../../Services/applicationService';
import {PostService} from '../../../Services/postService';
import {ToastService} from '../../../Services/toastService';
import {MenuComponent} from '../../Share/menu/menu.component';
import {AiAssessmentComponent} from '../ai-assessment/ai-assessment.component';
import {ApplicationBoardComponent} from '../application-board/application-board.component';
import {DateRangeFilterComponent} from '../../Share/date-range-filter/date-range-filter.component';
import {ComboboxComponent, ComboOption} from '../../Share/combobox/combobox.component';
import {ComboOptionsCache, lookupOptions} from '../../Share/combobox/combo-options';
import {DayRange, endOfDay, isDay, startOfDay} from '../../Share/date-range-filter/date-range';
import {dateTimeText} from '../../../Services/dateText';

const PAGE_SIZE = 20;

/** Phần chung của thân search và tham số overview. */
export interface ApplicationScope {
  postId: number | null;
  recruitmentRound: number | null;
  keyword: string;
  appliedFrom: string | null;
  appliedTo: string | null;
}
/**
 * Dạng bảng cột không phân trang: một trang chia ra năm cột thì cột nào cũng
 * thiếu. Lấy luôn mức trần của backend (BaseFilter.MAX_SIZE = 100); quá số đó
 * thì màn hình nói rõ là chưa hiện hết.
 */
export const BOARD_SIZE = 100;

/** Hai cách xem danh sách, ghi trên đường dẫn bằng ?view=board. */
export type ListView = 'list' | 'board';
/** Số tin nạp vào ô lọc. Nhiều hơn thế thì ô chọn cũng không đọc nổi. */
const POST_LIMIT = 100;

/** Doc cho phép 5–10 giây; lấy mức thưa vì máy chủ yếu. */
const AI_POLL_MS = 10000;
/** Khoảng 10 phút rồi thôi; CV kẹt ở PENDING không được hỏi mãi. */
const AI_POLL_LIMIT = 60;

@Component({
  selector: 'app-application-list',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, MenuComponent, AiAssessmentComponent,
    ApplicationBoardComponent, DateRangeFilterComponent, ComboboxComponent],
  templateUrl: './application-list.component.html',
  styleUrl: './application-list.component.scss'
})
export class ApplicationListComponent implements OnInit, OnDestroy {

  readonly tabs: readonly ApplicationStatus[] = STATUS_TABS;

  items: Application[] = [];

  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private pollsLeft: number = AI_POLL_LIMIT;
  page: number = 0;
  totalPages: number = 0;
  totalItems: number = 0;

  /** Số đơn theo trạng thái. null là chưa đọc được — lúc đó ẩn số đi, không hiện 0. */
  overview: ApplicationOverview | null = null;

  /** Tin để đổ vào ô lọc. Lấy từ postService, không phải API hồ sơ. */
  posts: PostSummary[] = [];

  /** Giữ nguyên mảng mục chọn của các combobox giữa các lượt kiểm tra thay đổi. */
  private combos = new ComboOptionsCache();

  get postOptions(): ComboOption[] {
    const all = this.translate.instant('appList.allPosts');
    return this.combos.get('post', [this.posts, all], () => [
      {value: null, label: all},
      ...this.posts.map(post => ({value: post.id, label: post.title ?? ''}))
    ]);
  }

  /** Các đợt trước, "Tất cả đợt" ở cuối — giữ đúng thứ tự của ô chọn cũ. */
  get roundOptions(): ComboOption[] {
    const all = this.translate.instant('appList.allRounds');
    const latest = this.translate.instant('appList.roundLatest');
    return this.combos.get('round', [this.rounds, all, latest, this.translate.currentLang], () => [
      ...this.rounds.map(row => ({value: row.number, label: this.roundLabel(row)})),
      {value: null, label: all}
    ]);
  }

  keyword: string = '';
  /** Từ khoá của lần tìm gần nhất, không phải chữ đang gõ trong ô. */
  searched: string = '';
  /** Trạng thái đang lọc; rỗng là xem tất cả. Chọn được nhiều. */
  picked: ApplicationStatus[] = [];
  /** Tin đang lọc; null là mọi tin. */
  postId: number | null = null;

  /** Các đợt của tin đang lọc, đợt mới nhất trước. Rỗng khi không lọc tin. */
  rounds: RecruitmentRound[] = [];
  /** Đợt đang lọc; null là mọi đợt. Chỉ có nghĩa khi đã chọn tin. */
  round: number | null = null;
  /** Đánh số lần nạp đợt, để đổi tin nhanh không lấy nhầm đợt của tin trước. */
  private roundsToken: number = 0;

  /**
   * Khoảng ngày nộp, dạng 'yyyy-MM-dd'; rỗng là không chặn đầu đó. Giữ ngày
   * chứ không giữ mốc giờ để ghi gọn lên đường dẫn (?from=&to=) và đổi sang
   * ISO ngay lúc gửi — xem currentFilter().
   */
  appliedFrom: string = '';
  appliedTo: string = '';

  loading: boolean = true;
  failed: boolean = false;

  /** Danh sách có phân trang, hay bảng cột theo trạng thái. */
  view: ListView = 'list';

  /** Đánh số lần tìm để kết quả của lần trước không rơi vào danh sách mới. */
  private loadToken: number = 0;
  /** Như loadToken, cho số đếm: đổi phạm vi nhanh không để số cũ đè số mới. */
  private overviewToken: number = 0;

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  applicationService: ApplicationService = new ApplicationService(this.http);
  postService: PostService = new PostService(this.http);

  ngOnInit(): void {
    // Từ trang chi tiết tin bấm sang thì mang theo ?postId; mở thẳng đường dẫn
    // hay tải lại trang cũng phải giữ nguyên bộ lọc đó.
    const query = this.route.snapshot.queryParamMap;
    const raw = Number(query.get('postId'));
    this.postId = Number.isInteger(raw) && raw > 0 ? raw : null;

    // Từ màn tổng quan bấm sang thì mang theo ?status.
    // Cách xem cũng nằm trên đường dẫn: gửi đường dẫn cho đồng nghiệp hay tải
    // lại trang thì vẫn mở đúng bảng cột.
    this.view = this.route.snapshot.queryParamMap.get('view') === 'board' ? 'board' : 'list';

    const status = this.route.snapshot.queryParamMap.get('status') as ApplicationStatus | null;
    if (status && STATUS_TABS.includes(status)) {
      this.picked = [status];
    }

    // Khoảng ngày nộp cũng nằm trên đường dẫn; ngày sai dạng thì bỏ qua thay
    // vì gửi lên để backend trả lỗi.
    const from = this.route.snapshot.queryParamMap.get('from');
    const to = this.route.snapshot.queryParamMap.get('to');
    this.appliedFrom = isDay(from) ? from : '';
    this.appliedTo = isDay(to) && (!this.appliedFrom || to >= this.appliedFrom) ? to : '';

    this.loadPosts();
    if (this.postId) {
      // ?recruitmentRound=N là một đợt cụ thể; vắng là mọi đợt của tin. Chưa
      // tải gì cho tới khi nạp xong danh sách đợt và kiểm được số đó có thuộc
      // tin này không — lần tải đầu phải đúng phạm vi ngay.
      const wanted = query.get('recruitmentRound');
      this.loadRounds(wanted === null ? 'all' : {url: wanted});
    } else {
      // Không lọc tin thì số đợt (nếu có) vô nghĩa: "Đợt 2" của tin này không
      // phải "Đợt 2" của tin khác. Bỏ khỏi đường dẫn luôn.
      if (query.has('recruitmentRound')) {
        this.writeQuery();
      }
      this.loadOverview();
      this.search();
    }
  }

  ngOnDestroy(): void {
    this.stopPoll();
  }

  /* ---------- Hai lệnh gọi ---------- */

  /**
   * Phạm vi chung của danh sách và số đếm. Hai lệnh PHẢI nhận cùng một bộ này,
   * không thì số trên tab và số dòng bên dưới nói hai chuyện khác nhau.
   * Không có tin thì cũng không có đợt.
   */
  scope(): ApplicationScope {
    return {
      postId: this.postId,
      recruitmentRound: this.postId ? this.round : null,
      keyword: this.searched,
      // Ngày theo giờ máy người dùng; "đến ngày" phủ trọn ngày đó.
      appliedFrom: startOfDay(this.appliedFrom),
      appliedTo: endOfDay(this.appliedTo)
    };
  }

  private currentFilter() {
    return {
      ...this.scope(),
      page: this.view === 'board' ? 0 : this.page,
      size: this.view === 'board' ? BOARD_SIZE : PAGE_SIZE,
      statuses: this.picked.length ? this.picked : null
    };
  }

  search(): void {
    const token = ++this.loadToken;
    this.stopPoll();
    this.pollsLeft = AI_POLL_LIMIT;
    this.loading = true;
    this.failed = false;
    // Từ khoá là một phần phạm vi của số đếm: đổi thì đếm lại. Đổi trạng thái
    // hay đổi trang giữ nguyên từ khoá nên không tốn thêm lượt gọi.
    const keyword = this.keyword.trim();
    if (keyword !== this.searched) {
      this.searched = keyword;
      this.loadOverview();
    }

    this.applicationService.searchApplications(this.currentFilter()).subscribe({
      next: (response: ResponseBackend) => {
        if (token !== this.loadToken) {
          return;
        }
        this.loading = false;
        if (!response.success) {
          this.fail(response.message);
          return;
        }
        this.readPage(response.data);
      },
      error: (error: HttpErrorResponse) => {
        if (token !== this.loadToken) {
          return;
        }
        this.loading = false;
        this.fail(error.error?.message ?? this.translate.instant('common.systemError'));
      }
    });
  }

  /**
   * Số đếm cho dãy lọc. Hỏng thì im lặng bỏ qua: đây là thông tin phụ, không
   * đáng để một lời báo lỗi đè lên màn hình trong khi danh sách vẫn chạy tốt.
   */
  private loadOverview(): void {
    const token = ++this.overviewToken;
    const scope = this.scope();
    this.applicationService.getOverview(scope.postId, scope.recruitmentRound, {
      keyword: scope.keyword,
      appliedFrom: scope.appliedFrom,
      appliedTo: scope.appliedTo
    }).subscribe({
      next: (response: ResponseBackend) => {
        if (token === this.overviewToken) {
          this.overview = response.success ? (response.data as ApplicationOverview) : null;
        }
      },
      error: () => {
        if (token === this.overviewToken) {
          this.overview = null;
        }
      }
    });
  }

  /**
   * Nạp các đợt của tin đang lọc rồi mới tải danh sách và số đếm, để lần tải
   * đầu đã đúng đợt chứ không hiện mọi đợt rồi giật sang đợt hiện tại.
   *
   * `wanted`:
   *   - 'current': người dùng vừa chọn tin trên màn này → đợt mới nhất.
   *   - 'all': mọi đợt của tin (đường dẫn chỉ có ?postId).
   *   - {url}: chữ ?recruitmentRound trên đường dẫn. Không phải số đợt của
   *     tin này thì bỏ đi, xem mọi đợt và báo ngắn là bộ lọc không còn đúng.
   *
   * Đổi tin nhanh thì chỉ áp kết quả của lần nạp mới nhất (roundsToken); lượt
   * tìm và lượt đếm đang bay của tin cũ cũng bị vô hiệu ngay từ đầu.
   * Nạp hỏng thì xem mọi đợt — vẫn đúng, chỉ chưa thu hẹp.
   */
  private loadRounds(wanted: 'current' | 'all' | {url: string}): void {
    const token = ++this.roundsToken;
    const postId = this.postId;
    this.rounds = [];
    this.page = 0;
    if (!postId) {
      return;
    }
    // Danh sách và số đếm của tin cũ đừng hiện ra dưới tên tin mới.
    this.loadToken++;
    this.overviewToken++;
    this.stopPoll();
    this.loading = true;
    this.overview = null;

    const pick = (rounds: RecruitmentRound[], loaded: boolean) => {
      if (token !== this.roundsToken || postId !== this.postId) {
        return;
      }
      this.rounds = rounds;
      if (wanted === 'current') {
        this.round = rounds.find(row => row.current)?.number ?? null;
        this.writeQuery();
      } else if (wanted === 'all') {
        this.round = null;
      } else {
        const number = Number(wanted.url);
        const valid = loaded && Number.isInteger(number) && rounds.some(row => row.number === number);
        this.round = valid ? number : null;
        if (!valid) {
          this.toast.warning(this.translate.instant(loaded ? 'appList.roundInvalid' : 'appList.roundsFailed'));
          this.writeQuery();
        }
      }
      this.loadOverview();
      this.onFilter();
    };
    this.postService.getRecruitmentRounds(postId).subscribe({
      next: (response: ResponseBackend) => {
        const ok = !!response.success && Array.isArray(response.data);
        pick(ok ? response.data : [], ok);
      },
      error: () => pick([], false)
    });
  }

  /**
   * Ô chọn đợt chỉ có khi đã chọn một tin: "Đợt 2" của các tin khác nhau không
   * phải cùng một đợt, nên lọc đợt trên mọi tin là vô nghĩa.
   */
  get showRounds(): boolean {
    return this.postId !== null && this.rounds.length > 0;
  }

  onRoundChange(): void {
    this.page = 0;
    this.writeQuery();
    this.loadOverview();
    this.onFilter();
  }

  /**
   * Tên đợt trong ô chọn. `current` chỉ có nghĩa là đợt MỚI NHẤT — đợt đó có
   * thể đã đóng hay hết hạn — nên ghi "mới nhất" chứ không ghi "đang nhận hồ
   * sơ"; tình trạng đóng lấy từ closeReason/closedAt của chính đợt.
   */
  roundLabel(row: RecruitmentRound): string {
    let text = this.translate.instant('appList.roundNo', {no: row.number});
    if (row.current) {
      text += ' · ' + this.translate.instant('appList.roundLatest');
    }
    if (row.closeReason) {
      text += ' · ' + this.translate.instant('postRound.reason.' + row.closeReason);
    } else if (row.closedAt) {
      text += ' · ' + this.translate.instant('postRound.closed');
    }
    return text;
  }

  /**
   * Nhãn đợt trên hàng: luôn lấy `recruitmentRound` của chính đơn, kể cả khi
   * đang lọc một đợt, để người xem biết đơn đến từ đâu. Không bao giờ suy từ
   * ngày nộp hay ngày của tin. 0 là backend không trả số đợt — ẩn nhãn.
   * (`interviewSummary.currentRoundNo` là vòng PHỎNG VẤN, việc khác hẳn.)
   */
  rowRound(row: Application): number {
    return row.recruitmentRound && row.recruitmentRound > 0 ? row.recruitmentRound : 0;
  }

  /**
   * Tin đăng để đổ vào ô lọc. Không lọc theo trạng thái tin: hồ sơ của một tin
   * đã đóng hay hết hạn vẫn phải xem lại được.
   */
  private loadPosts(): void {
    this.postService.searchPosts({keyword: '', status: '', page: 0, size: POST_LIMIT}).subscribe({
      next: (response: ResponseBackend) => {
        // Vỏ phân trang của tin đăng là Page thô của Spring (content/...), khác
        // hẳn vỏ items/totalItems của hồ sơ ứng tuyển.
        const page = (response.data ?? {}) as Partial<PageResult<PostSummary>>;
        this.posts = Array.isArray(page.content) ? page.content : [];
      },
      error: () => {
        this.posts = [];
      }
    });
  }

  private readPage(data: any): void {
    const page = (data ?? {}) as Partial<PageEnvelope<Application>>;
    this.items = Array.isArray(page.items) ? page.items : [];
    this.totalPages = page.totalPages ?? 0;
    this.totalItems = page.totalItems ?? 0;
    this.page = page.page ?? 0;
    this.schedulePoll();
  }

  /* ---------- Chờ AI chấm xong ---------- */

  /**
   * Backend không báo khi AI chấm xong nên phải hỏi lại. Chỉ gọi API danh sách:
   * API chi tiết đánh dấu đơn đã xem và có thể đổi trạng thái của đơn.
   */
  private schedulePoll(): void {
    this.stopPoll();
    if (this.pollsLeft <= 0 || !this.items.some(row => row.aiAssessment?.status === 'PENDING')) {
      return;
    }
    this.pollTimer = setTimeout(() => this.poll(), AI_POLL_MS);
  }

  private stopPoll(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  /** Lượt hỏi lại không hiện trạng thái tải và chỉ cập nhật ô đánh giá. */
  private poll(): void {
    this.pollTimer = null;
    // Tab đang ẩn thì không ai xem: đừng tốn lượt gọi vào máy chủ.
    if (document.hidden) {
      this.schedulePoll();
      return;
    }
    this.pollsLeft--;
    const token = this.loadToken;

    this.applicationService.searchApplications(this.currentFilter()).subscribe({
      next: (response: ResponseBackend) => {
        if (token !== this.loadToken) {
          return;
        }
        const fresh = (response.success ? (response.data as Partial<PageEnvelope<Application>>)?.items : null) ?? [];
        this.items = this.items.map(row => {
          const match = fresh.find(item => item.id === row.id);
          return match ? {...row, aiAssessment: match.aiAssessment} : row;
        });
        this.schedulePoll();
      },
      error: () => {
        if (token === this.loadToken) {
          this.schedulePoll();
        }
      }
    });
  }

  private fail(message: string): void {
    this.failed = true;
    this.items = [];
    this.toast.error(message);
  }

  /* ---------- Bộ lọc ---------- */

  /** Đổi bộ lọc thì phải quay về trang đầu, nếu không dễ rơi vào trang trống. */
  onFilter(): void {
    this.page = 0;
    this.search();
  }

  toggleStatus(status: ApplicationStatus): void {
    const at = this.picked.indexOf(status);
    if (at >= 0) {
      this.picked.splice(at, 1);
    } else {
      this.picked.push(status);
    }
    this.dropStatusParam();
    this.onFilter();
  }

  isPicked(status: ApplicationStatus): boolean {
    return this.picked.includes(status);
  }

  /** Bấm "Tất cả" là bỏ hết trạng thái đang chọn, không đụng tới tin và từ khoá. */
  clearStatuses(): void {
    if (!this.picked.length) {
      return;
    }
    this.picked = [];
    this.dropStatusParam();
    this.onFilter();
  }

  /** Đổi bộ lọc xong thì ?status cũ không còn đúng, để lại là tải lại trang bị nhảy về nó. */
  private dropStatusParam(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {status: null},
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  /**
   * Đổi tin thì số đếm cũng phải đổi theo — overview nhận ?postId nên nó là con
   * số của đúng tin đó, không phải của cả tài khoản.
   *
   * Ghi mã tin vào đường dẫn để tải lại trang hay bấm quay lại vẫn giữ bộ lọc;
   * replaceUrl để đổi qua lại mấy tin không nhét từng ấy mục vào lịch sử.
   */
  onPostChange(): void {
    this.round = null;
    this.page = 0;
    this.writeQuery();
    if (this.postId) {
      // Đổi tin thì về đợt mới nhất của tin mới; loadRounds tự tải lại sau đó
      // và ghi lại đường dẫn khi đã biết số đợt.
      this.loadRounds('current');
      return;
    }
    // Về "Tất cả tin": bỏ luôn đợt của tin vừa bỏ chọn, và bỏ qua lượt nạp
    // đợt còn đang bay của nó.
    this.roundsToken++;
    this.rounds = [];
    this.loadOverview();
    this.onFilter();
  }

  /**
   * Tin và đợt lên đường dẫn: ?postId=42&recruitmentRound=2; mọi đợt thì chỉ
   * có postId. replaceUrl để đổi qua lại không nhét từng ấy mục vào lịch sử.
   */
  private writeQuery(): void {
    const params: Record<string, unknown> = {};
    if (this.postId) {
      params['postId'] = this.postId;
      if (this.round !== null) {
        params['recruitmentRound'] = this.round;
      }
    }
    if (this.view === 'board') {
      params['view'] = 'board';
    }
    if (this.appliedFrom) {
      params['from'] = this.appliedFrom;
    }
    if (this.appliedTo) {
      params['to'] = this.appliedTo;
    }
    this.router.navigate([], {relativeTo: this.route, queryParams: params, replaceUrl: true});
  }

  /**
   * Đổi cách xem. Hai dạng nạp khác cỡ trang (20 và 100) nên phải tải lại;
   * bộ lọc thì giữ nguyên — đổi cách xem không phải đổi câu hỏi.
   */
  setView(view: ListView): void {
    if (view === this.view) {
      return;
    }
    this.view = view;
    this.writeQuery();
    this.onFilter();
  }

  /** Bảng cột chỉ nạp tối đa BOARD_SIZE đơn; còn thừa thì phải nói ra. */
  get boardTruncated(): boolean {
    return this.view === 'board' && this.totalItems > this.items.length;
  }

  get hasFilter(): boolean {
    return !!this.searched || !!this.picked.length || this.postId !== null || this.hasDateRange;
  }

  get hasDateRange(): boolean {
    return !!this.appliedFrom || !!this.appliedTo;
  }

  /** Đổi khoảng ngày nộp: cả danh sách lẫn số đếm cùng thu theo. */
  onDateRange(range: DayRange): void {
    this.appliedFrom = range.from;
    this.appliedTo = range.to;
    this.writeQuery();
    this.loadOverview();
    this.onFilter();
  }

  clearAll(): void {
    this.keyword = '';
    this.searched = '';
    this.picked = [];
    this.postId = null;
    this.appliedFrom = '';
    this.appliedTo = '';
    this.onPostChange();
  }

  goToPage(next: number): void {
    if (next < 0 || (this.totalPages && next >= this.totalPages) || next === this.page) {
      return;
    }
    this.page = next;
    this.search();
  }

  /**
   * Mở chi tiết, mang theo đường dẫn hiện tại để nút "về danh sách" quay lại
   * đúng tin/đợt. Quay lại thì màn này dựng lại từ đầu nên danh sách và số
   * đếm đều được tải lại — mở đơn lần đầu có thể đã đổi APPLIED → REVIEWING.
   */
  goToDetail(row: Application): void {
    this.router.navigate(['/applications', row.id], {state: {listUrl: this.router.url}});
  }

  /* ---------- Số đếm ---------- */

  /**
   * Số đơn của một trạng thái. Trả null khi chưa đọc được overview để template
   * ẩn hẳn con số — hiện 0 trong lúc chưa biết là nói sai.
   */
  countOf(status: ApplicationStatus): number | null {
    if (!this.overview) {
      return null;
    }
    return this.overview.byStatus?.[status] ?? 0;
  }

  get countAll(): number | null {
    return this.overview ? (this.overview.total ?? 0) : null;
  }

  /* ---------- Định dạng để hiển thị ---------- */

  /** Tên tin của một đơn; thiếu thì để trống cho template ẩn dòng đó đi. */
  postTitleOf(row: Application): string {
    return row.postTitle ?? '';
  }

  /** Hai chữ cái đầu của tên ứng viên, dùng làm ảnh đại diện thay thế. */
  initials(row: Application): string {
    const parts = (row.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return '?';
    }
    const first = parts[0].charAt(0);
    const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  /** Ngày giờ nộp, theo ngôn ngữ đang dùng. */
  timeText(value?: string): string {
    if (!value) {
      return '';
    }
    return dateTimeText(value);
  }

  private locale(): string {
    return (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
  }
}
