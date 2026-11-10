// Lịch phỏng vấn — POST employer/interviews/search.
//
// Màn này không có API thống kê riêng như hồ sơ ứng tuyển, nên dãy lọc không
// kèm số đếm. Bù lại backend tự tính `needsAction` cho từng buổi: buổi nào
// đang chờ mình làm gì đó thì cờ đó bật. Đấy là tín hiệu quan trọng nhất của cả
// màn hình, nên nó là lối xem mặc định chứ không phải một ô lọc chìm trong dãy.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {PageEnvelope} from '../../../Models/application';
import {Interview, INTERVIEW_STATUSES, InterviewFilter, InterviewStatus} from '../../../Models/interview';
import {PageResult, PostSummary, RecruitmentRound} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {InterviewService} from '../../../Services/interviewService';
import {PostService} from '../../../Services/postService';
import {ServerClock} from '../../../Services/serverClock';
import {ToastService} from '../../../Services/toastService';
import {MenuComponent} from '../../Share/menu/menu.component';
import {DateRangeFilterComponent} from '../../Share/date-range-filter/date-range-filter.component';
import {ComboboxComponent, ComboOption} from '../../Share/combobox/combobox.component';
import {ComboOptionsCache, lookupOptions} from '../../Share/combobox/combo-options';
import {DayRange, endOfDay, isDay, startOfDay} from '../../Share/date-range-filter/date-range';
import {dateTimeText, weekdayText} from '../../../Services/dateText';

const PAGE_SIZE = 20;

/**
 * Các trạng thái "còn mở" — chép đúng InterviewStatus.OPEN của backend. Dùng để
 * dựng lối xem "Sắp tới" (xem currentFilter()).
 */
const OPEN_STATUSES: InterviewStatus[] = ['SCHEDULED', 'CONFIRMED', 'RESCHEDULE_REQUESTED'];
const POST_LIMIT = 100;

/** Ba lối xem nhanh ở đầu trang. */
type QuickView = 'needsAction' | 'upcoming' | 'all';

@Component({
  selector: 'app-interview-list',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, MenuComponent, DateRangeFilterComponent,
    ComboboxComponent],
  templateUrl: './interview-list.component.html',
  styleUrl: './interview-list.component.scss'
})
export class InterviewListComponent implements OnInit {

  readonly statuses: readonly InterviewStatus[] = INTERVIEW_STATUSES;

  items: Interview[] = [];
  page: number = 0;
  totalPages: number = 0;
  totalItems: number = 0;

  posts: PostSummary[] = [];

  /** Giữ nguyên mảng mục chọn của các combobox giữa các lượt kiểm tra thay đổi. */
  private combos = new ComboOptionsCache();

  get postOptions(): ComboOption[] {
    const all = this.translate.instant('ivList.allPosts');
    return this.combos.get('post', [this.posts, all], () => [
      {value: null, label: all},
      ...this.posts.map(post => ({value: post.id, label: post.title ?? ''}))
    ]);
  }

  /**
   * "Tất cả đợt" đứng đầu: lịch phỏng vấn mặc định xem mọi đợt của tin, chọn
   * một đợt là thu hẹp thêm. Nhãn chỉ có "Đợt N" — đây là đợt TUYỂN, không
   * phải "Vòng N" (vòng phỏng vấn) ở cột bên cạnh.
   */
  get roundOptions(): ComboOption[] {
    const all = this.translate.instant('ivList.allRounds');
    return this.combos.get('round', [this.rounds, all, this.translate.currentLang], () => [
      {value: null, label: all},
      ...this.rounds.map(row => ({
        value: row.number,
        label: this.translate.instant('ivList.recruitmentRound', {no: row.number})
      }))
    ]);
  }

  /** Mở trang là vào thẳng việc đang chờ mình. */
  view: QuickView = 'needsAction';
  picked: InterviewStatus[] = [];
  postId: number | null = null;

  /** Các đợt của tin đang lọc, mới nhất trước. Rỗng khi không lọc tin. */
  rounds: RecruitmentRound[] = [];
  /** Đợt đang lọc; null là mọi đợt. Chỉ có nghĩa khi đã chọn tin. */
  round: number | null = null;
  /** Đổi tin nhanh thì chỉ nhận danh sách đợt của tin đang chọn. */
  private roundsToken: number = 0;
  keyword: string = '';
  searched: string = '';
  /** Khoảng ngày diễn ra buổi (theo giờ bắt đầu), dạng 'yyyy-MM-dd'; rỗng là không chặn. */
  from: string = '';
  to: string = '';

  loading: boolean = true;
  failed: boolean = false;

  /** Giờ máy chủ, để biết buổi nào đã qua mà không tin đồng hồ máy. */
  clock: ServerClock = new ServerClock();

  private loadToken: number = 0;

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  interviewService: InterviewService = new InterviewService(this.http);
  postService: PostService = new PostService(this.http);

  ngOnInit(): void {
    const raw = Number(this.route.snapshot.queryParamMap.get('postId'));
    this.postId = Number.isInteger(raw) && raw > 0 ? raw : null;
    // ?recruitmentRound chỉ có nghĩa cùng ?postId. Dùng ngay cho lần tìm đầu;
    // nạp xong đợt mà số đó không thuộc tin thì bỏ đi và tìm lại.
    const wanted = Number(this.route.snapshot.queryParamMap.get('recruitmentRound'));
    this.round = this.postId && Number.isInteger(wanted) && wanted > 0 ? wanted : null;

    // Khoảng ngày cũng nằm trên đường dẫn; ngày sai dạng thì bỏ qua.
    const from = this.route.snapshot.queryParamMap.get('from');
    const to = this.route.snapshot.queryParamMap.get('to');
    this.from = isDay(from) ? from : '';
    this.to = isDay(to) && (!this.from || to >= this.from) ? to : '';

    this.loadPosts();
    this.loadRounds();
    this.search();
  }

  /**
   * Các đợt của tin đang lọc, cho ô chọn đợt. Chỉ áp kết quả của lần nạp mới
   * nhất và đúng tin đang chọn. Đợt đang chọn không còn thuộc tin (đường dẫn
   * cũ) thì bỏ, báo ngắn và tìm lại. Nạp hỏng thì ẩn ô chọn, giữ nguyên lọc.
   */
  private loadRounds(): void {
    const token = ++this.roundsToken;
    const postId = this.postId;
    this.rounds = [];
    if (!postId) {
      return;
    }
    this.postService.getRecruitmentRounds(postId).subscribe({
      next: (response: ResponseBackend) => {
        if (token !== this.roundsToken || postId !== this.postId) {
          return;
        }
        this.rounds = response.success && Array.isArray(response.data) ? response.data : [];
        if (response.success && this.round !== null && !this.rounds.some(row => row.number === this.round)) {
          this.round = null;
          this.toast.warning(this.translate.instant('ivList.roundInvalid'));
          this.writeQuery();
          this.onFilter();
        }
      },
      error: () => {
        if (token === this.roundsToken) {
          this.rounds = [];
        }
      }
    });
  }

  /** Ô chọn đợt chỉ có khi đã chọn một tin và biết các đợt của nó. */
  get showRounds(): boolean {
    return this.postId !== null && this.rounds.length > 0;
  }

  onRoundChange(): void {
    this.writeQuery();
    this.onFilter();
  }

  /* ---------- Gọi API ---------- */

  search(): void {
    const token = ++this.loadToken;
    this.loading = true;
    this.failed = false;
    this.searched = this.keyword.trim();

    this.interviewService.searchInterviews(this.currentFilter()).subscribe({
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
   * Thân gửi lên search.
   *
   * Ba lối xem là ba thân khác nhau, không phải một cờ bật tắt: "tất cả" là
   * KHÔNG gửi trường nào, chứ không phải gửi false.
   *
   * "Sắp tới" KHÔNG gửi `upcoming`: phía nhà tuyển dụng backend ghi đè trường
   * đó thành null (EmployerInterviewServiceImpl.search), gửi đi là lối xem này
   * lặng lẽ thành "tất cả". Thay bằng hai trường backend có đọc: `from` = giờ
   * hiện tại của máy chủ (hoặc ngày người dùng chọn nếu muộn hơn), và nếu chưa
   * chọn trạng thái nào thì chỉ lấy các trạng thái còn mở như backend vẫn hiểu.
   */
  currentFilter(): InterviewFilter {
    let from = startOfDay(this.from);
    let statuses: InterviewStatus[] | null = this.picked.length ? this.picked : null;
    if (this.view === 'upcoming') {
      const now = new Date(this.clock.now()).toISOString();
      from = from && from > now ? from : now;
      statuses = statuses ?? OPEN_STATUSES;
    }
    return {
      page: this.page,
      size: PAGE_SIZE,
      keyword: this.searched,
      statuses: statuses,
      needsAction: this.view === 'needsAction' ? true : null,
      postId: this.postId,
      recruitmentRound: this.postId ? this.round : null,
      from: from,
      // "Đến ngày" phủ trọn ngày đó theo giờ máy người dùng.
      to: endOfDay(this.to)
    };
  }

  private loadPosts(): void {
    this.postService.searchPosts({keyword: '', status: '', page: 0, size: POST_LIMIT}).subscribe({
      next: (response: ResponseBackend) => {
        // Vỏ phân trang của tin đăng là Page thô của Spring, khác vỏ ở đây.
        const page = (response.data ?? {}) as Partial<PageResult<PostSummary>>;
        this.posts = Array.isArray(page.content) ? page.content : [];
      },
      error: () => {
        this.posts = [];
      }
    });
  }

  private readPage(data: any): void {
    const page = (data ?? {}) as Partial<PageEnvelope<Interview>>;
    this.items = Array.isArray(page.items) ? page.items : [];
    this.totalPages = page.totalPages ?? 0;
    this.totalItems = page.totalItems ?? 0;
    this.page = page.page ?? 0;

    // Mỗi buổi đều kèm serverTime; lấy của buổi đầu tiên là đủ để chỉnh đồng hồ.
    this.clock.sync(this.items[0]?.serverTime);
  }

  private fail(message: string): void {
    this.failed = true;
    this.items = [];
    this.toast.error(message);
  }

  /* ---------- Bộ lọc ---------- */

  onFilter(): void {
    this.page = 0;
    this.search();
  }

  setView(view: QuickView): void {
    if (this.view === view) {
      return;
    }
    this.view = view;
    this.onFilter();
  }

  toggleStatus(status: InterviewStatus): void {
    const at = this.picked.indexOf(status);
    if (at >= 0) {
      this.picked.splice(at, 1);
    } else {
      this.picked.push(status);
    }
    this.onFilter();
  }

  isPicked(status: InterviewStatus): boolean {
    return this.picked.includes(status);
  }

  clearStatuses(): void {
    if (!this.picked.length) {
      return;
    }
    this.picked = [];
    this.onFilter();
  }

  /** Đổi tin thì bỏ đợt của tin cũ, nạp đợt của tin mới và về trang đầu. */
  onPostChange(): void {
    this.round = null;
    this.loadRounds();
    this.writeQuery();
    this.onFilter();
  }

  /** Đổi khoảng ngày: ghi lên đường dẫn rồi tìm lại từ trang đầu. */
  onDateRange(range: DayRange): void {
    this.from = range.from;
    this.to = range.to;
    this.writeQuery();
    this.onFilter();
  }

  /** Tin và khoảng ngày lên đường dẫn, để tải lại trang vẫn giữ bộ lọc. */
  private writeQuery(): void {
    const params: Record<string, unknown> = {};
    if (this.postId) {
      params['postId'] = this.postId;
      if (this.round !== null) {
        params['recruitmentRound'] = this.round;
      }
    }
    if (this.from) {
      params['from'] = this.from;
    }
    if (this.to) {
      params['to'] = this.to;
    }
    this.router.navigate([], {relativeTo: this.route, queryParams: params, replaceUrl: true});
  }

  get hasFilter(): boolean {
    return !!this.searched || !!this.picked.length || this.postId !== null || this.view !== 'needsAction'
      || !!this.from || !!this.to;
  }

  clearAll(): void {
    this.keyword = '';
    this.picked = [];
    this.postId = null;
    this.from = '';
    this.to = '';
    this.view = 'needsAction';
    this.onPostChange();
  }

  goToPage(next: number): void {
    if (next < 0 || (this.totalPages && next >= this.totalPages) || next === this.page) {
      return;
    }
    this.page = next;
    this.search();
  }

  goToDetail(row: Interview): void {
    this.router.navigate(['/interviews', row.id]);
  }

  /* ---------- Đổi dữ liệu thành chữ đọc được ---------- */

  initials(row: Interview): string {
    const parts = (row.candidate?.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return '?';
    }
    const first = parts[0].charAt(0);
    const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  /** Buổi đã qua giờ mà chưa chốt kết quả — tô nhạt đi cho khác buổi sắp tới. */
  isPast(row: Interview): boolean {
    return this.clock.isPast(row.endsAt ?? row.scheduledAt);
  }

  /** Ngày giờ bắt đầu, kèm thứ trong tuần vì lịch thì thứ quan trọng hơn ngày. */
  whenText(value?: string): string {
    if (!value) {
      return '';
    }
    const date = dateTimeText(value);
    return date ? weekdayText(value, this.translate.currentLang, 'short') + ' ' + date : '';
  }

  private locale(): string {
    return (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
  }
}
