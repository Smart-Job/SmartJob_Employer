// Lịch phỏng vấn — POST employer/interviews/search.
//
// Màn này không có API thống kê riêng như hồ sơ ứng tuyển, nên dãy lọc không
// kèm số đếm. Bù lại backend tự tính `needsAction` cho từng buổi: buổi nào
// đang chờ mình làm gì đó thì cờ đó bật. Đấy là tín hiệu quan trọng nhất của cả
// màn hình, nên nó là lối xem mặc định chứ không phải một ô lọc chìm trong dãy.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpClientModule, HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {PageEnvelope} from '../../../Models/application';
import {Interview, INTERVIEW_STATUSES, InterviewStatus} from '../../../Models/interview';
import {PageResult, PostSummary} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {InterviewService} from '../../../Services/interviewService';
import {PostService} from '../../../Services/postService';
import {ServerClock} from '../../../Services/serverClock';
import {ToastService} from '../../../Services/toastService';
import {MenuComponent} from '../../Share/menu/menu.component';

const PAGE_SIZE = 20;
const POST_LIMIT = 100;

/** Ba lối xem nhanh ở đầu trang. */
type QuickView = 'needsAction' | 'upcoming' | 'all';

@Component({
  selector: 'app-interview-list',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule, TranslateModule, MenuComponent],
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

  /** Mở trang là vào thẳng việc đang chờ mình. */
  view: QuickView = 'needsAction';
  picked: InterviewStatus[] = [];
  postId: number | null = null;
  keyword: string = '';
  searched: string = '';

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

    this.loadPosts();
    this.search();
  }

  /* ---------- Gọi API ---------- */

  search(): void {
    const token = ++this.loadToken;
    this.loading = true;
    this.failed = false;
    this.searched = this.keyword.trim();

    this.interviewService.searchInterviews({
      page: this.page,
      size: PAGE_SIZE,
      keyword: this.searched,
      statuses: this.picked.length ? this.picked : null,
      // Ba lối xem là ba thân khác nhau, không phải một cờ bật tắt: "tất cả"
      // là KHÔNG gửi trường nào, chứ không phải gửi false.
      needsAction: this.view === 'needsAction' ? true : null,
      upcoming: this.view === 'upcoming' ? true : null,
      postId: this.postId
    }).subscribe({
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

  onPostChange(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.postId ? {postId: this.postId} : {},
      replaceUrl: true
    });
    this.onFilter();
  }

  get hasFilter(): boolean {
    return !!this.searched || !!this.picked.length || this.postId !== null || this.view !== 'needsAction';
  }

  clearAll(): void {
    this.keyword = '';
    this.picked = [];
    this.postId = null;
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
    const time = new Date(value);
    return isNaN(time.getTime())
      ? ''
      : time.toLocaleString(this.locale(), {
        weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
      });
  }

  private locale(): string {
    return (this.translate.currentLang ?? '').startsWith('en') ? 'en-GB' : 'vi-VN';
  }
}
