// Chi tiết một bài đăng — GET employer/posts/{id}.
//
// Màn chỉ đọc. Mọi thao tác sửa đổi đều đẩy sang nơi khác:
//   Sửa        → /posts/{id}/edit  (dùng lại biểu mẫu tạo tin)
//   Đóng/Mở    → PATCH employer/posts/{id}/status
//   Xoá        → DELETE employer/posts/{id}
//   Nổi bật    → POST employer/posts/{id}/feature
//   Hiệu quả   → GET employer/posts/{id}/stats
//
// Hai lệnh đầu tiêu HẠN MỨC của gói dịch vụ nên đều có thể trả 400 kèm lỗi hết
// hạn mức. Bắt nó ở một chỗ (onQuota) rồi mở hộp thoại dùng chung.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, HostListener, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {Lookup} from '../../../Models/lookup';
import {PostFeatureResult, PostStats, QuotaExceeded} from '../../../Models/payment';
import {PostStatus, PostSummary, RecruitmentRound} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {errorMessage, quotaFrom} from '../../../Services/apiError';
import {PostService} from '../../../Services/postService';
import {ToastService} from '../../../Services/toastService';
import {MenuComponent} from '../../Share/menu/menu.component';
import {QuotaDialogComponent} from '../../Share/quota-dialog/quota-dialog.component';
import {PostProgressComponent} from '../post-progress/post-progress.component';
import {dateText, dateTimeText} from '../../../Services/dateText';

@Component({
  selector: 'app-post-detail',
  standalone: true,
  imports: [CommonModule, TranslateModule, MenuComponent, QuotaDialogComponent, PostProgressComponent],
  templateUrl: './post-detail.component.html',
  styleUrl: './post-detail.component.scss'
})
export class PostDetailComponent implements OnInit {

  postId: number | null = null;
  post: PostSummary | null = null;

  loading: boolean = true;
  failed: boolean = false;

  /** Đang gọi PATCH status. Khoá cả hai nút để không bấm chồng. */
  changingStatus: boolean = false;

  /** Khác null là hộp xác nhận xoá đang mở. */
  confirmingDelete: boolean = false;
  deleting: boolean = false;

  /* ---------- Gói dịch vụ ---------- */

  /** Khác null là hộp "hết hạn mức" đang mở. */
  quota: QuotaExceeded | null = null;
  /** Việc đang làm dở lúc bị chặn, để mua gói xong còn quay lại. */
  quotaWork: 'PUBLISH_POST' | 'FEATURE_POST' = 'PUBLISH_POST';

  featuring: boolean = false;

  /** Các đợt tuyển, mới nhất trước. null là chưa đọc được — ẩn khối đi. */
  rounds: RecruitmentRound[] | null = null;

  stats: PostStats | null = null;
  statsOpen: boolean = false;
  statsLoading: boolean = false;
  statsFailed: boolean = false;

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  postService: PostService = new PostService(this.http);

  ngOnInit(): void {
    // Một route, nhiều bản ghi: /posts/1 sang /posts/2 dùng LẠI đúng
    // thành phần này, ngOnInit không chạy lần nữa. Đọc ảnh chụp một lần thì
    // bấm cái thứ hai là đường dẫn đổi mà màn hình đứng yên — bảng thông báo
    // bày nhiều mục cùng loại nên bấm liên tiếp là chuyện thường.
    // Dòng tham số phát ngay giá trị hiện tại nên kiêm luôn lần nạp đầu.
    this.route.paramMap.subscribe(params => {
      const raw = params.get('id');
      const id = Number(raw);
      if (!raw || !Number.isInteger(id) || id <= 0) {
        // URL bịa tay. Không gọi API với id rác, về danh sách luôn.
        this.router.navigate(['/posts']);
        return;
      }
      if (id === this.postId) {
        return;
      }
      const first = !this.postId;
      this.postId = id;
      this.load();
      if (!first) {
        window.scrollTo({top: 0, behavior: 'smooth'});
      }
    });
  }

  load(): void {
    if (this.postId === null) {
      return;
    }
    this.loading = true;
    this.failed = false;

    this.postService.getPost(this.postId).subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (response.success && response.data) {
          this.post = response.data as PostSummary;
          // Đọc lại đợt mỗi lần đọc lại tin: đóng, mở lại hay sửa chỉ tiêu đều
          // có thể mở đợt mới hoặc đóng đợt hiện tại.
          this.loadRounds();
        } else {
          this.failed = true;
          this.toast.error(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.failed = true;
        this.toast.error(error.error?.message ?? this.translate.instant('post.loadFailed'));
      }
    });
  }

  /** Hỏng thì im lặng ẩn khối: đây là thông tin phụ của màn. */
  private loadRounds(): void {
    const postId = this.postId;
    if (postId === null) {
      return;
    }
    this.postService.getRecruitmentRounds(postId).subscribe({
      next: (response: ResponseBackend) => {
        if (postId === this.postId) {
          this.rounds = response.success && Array.isArray(response.data) ? response.data : null;
        }
      },
      error: () => {
        if (postId === this.postId) {
          this.rounds = null;
        }
      }
    });
  }

  /**
   * Đợt đang chạy, cho khối tiến độ tuyển. Trả lại đúng object trong mảng
   * chứ không dựng mới, để khối con chỉ đếm lại khi mảng đợt được đọc lại.
   */
  get currentRound(): RecruitmentRound | null {
    return this.rounds?.find(row => row.current) ?? null;
  }

  get hasLegacy(): boolean {
    return !!this.rounds?.some(row => row.legacy);
  }

  /**
   * Tình trạng của một đợt, khoá i18n trong postRound. Đọc từ closeReason /
   * closedAt của chính đợt — `current` chỉ nói đây là đợt mới nhất, không nói
   * tin còn nhận hồ sơ. "Đang nhận" chỉ khi đợt chưa đóng VÀ tin đang hiển thị
   * (backend đã tự điền closedAt/EXPIRED cho đợt quá hạn). Không đủ dữ liệu
   * (đợt cũ thiếu mốc) thì trả rỗng để hiện '—', không đoán.
   */
  roundState(row: RecruitmentRound): string {
    if (row.closeReason) {
      return 'postRound.reason.' + row.closeReason;
    }
    if (row.closedAt) {
      return 'postRound.closed';
    }
    if (row.current && this.post?.status === 'ACTIVE') {
      return 'postRound.open';
    }
    return '';
  }

  /** Mốc kết thúc của đợt. Đợt đang mở ghi "nay"; thiếu mốc (dữ liệu cũ) là '—'. */
  roundEnd(row: RecruitmentRound): string {
    const closed = this.dateText(row.closedAt ?? undefined);
    if (closed) {
      return closed;
    }
    return !row.legacy && this.roundState(row) === 'postRound.open' ? this.translate.instant('postRound.now') : '—';
  }

  /**
   * Hồ sơ của đúng một đợt: ?postId=&recruitmentRound=. 'all' là mọi đợt của
   * tin — chỉ gửi postId, màn danh sách hiểu vắng số đợt là mọi đợt.
   */
  goToRound(round: number | 'all'): void {
    const queryParams: Record<string, number | null> = {postId: this.postId};
    if (round !== 'all') {
      queryParams['recruitmentRound'] = round;
    }
    this.router.navigate(['/applications'], {queryParams});
  }

  /* ---------- Điều hướng ---------- */

  goToList(): void {
    this.router.navigate(['/posts']);
  }

  goToEdit(): void {
    this.router.navigate(['/posts', this.postId, 'edit']);
  }

  /* ---------- Đổi trạng thái ---------- */

  /**
   * Chỉ cho đóng tin khi nó đang hiển thị. Tin DRAFT thì đóng không có nghĩa gì,
   * còn EXPIRED là backend tự đặt theo hạn nộp nên đừng để người dùng ghi đè.
   */
  get canClose(): boolean {
    return this.post?.status === 'ACTIVE';
  }

  /** Mở lại được từ nháp hoặc đã đóng. */
  get canActivate(): boolean {
    return this.post?.status === 'DRAFT' || this.post?.status === 'CLOSED';
  }

  changeStatus(status: PostStatus): void {
    if (this.postId === null || this.changingStatus) {
      return;
    }
    this.changingStatus = true;

    this.postService.updateStatus(this.postId, status).subscribe({
      next: (response: ResponseBackend) => {
        this.changingStatus = false;
        if (response.success) {
          this.toast.success(response.message);
          // Tải lại thay vì tự sửa this.post.status: backend có thể đổi kèm thứ
          // khác (ví dụ activeDate khi bật ACTIVE), đoán ở FE là sai lệch dữ liệu.
          this.load();
        } else {
          this.toast.error(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.changingStatus = false;
        // Bật tin sang ACTIVE có thể tốn một lượt đăng của gói. Hết lượt thì
        // tin KHÔNG đổi trạng thái — nên không được vẽ lạc quan gì ở đây.
        if (this.onQuota(error, 'PUBLISH_POST')) {
          return;
        }
        this.toast.error(errorMessage(error) || this.translate.instant('post.statusFailed'));
      }
    });
  }

  /* ---------- Gói dịch vụ: nổi bật, hiệu quả, hạn mức ---------- */

  /**
   * Bắt lỗi hết hạn mức. Trả về true nếu đã xử lý xong.
   *
   * Nhận dạng theo hình dạng `data` chứ không so chuỗi thông báo — thông báo
   * đã dịch theo ngôn ngữ người dùng nên so chuỗi là hỏng ngay khi đổi sang
   * tiếng Anh. Xem Services/apiError.ts.
   */
  private onQuota(error: HttpErrorResponse, work: 'PUBLISH_POST' | 'FEATURE_POST'): boolean {
    const quota = quotaFrom(error);
    if (!quota) {
      return false;
    }
    this.quotaWork = work;
    this.quota = quota;
    return true;
  }

  /**
   * Mở lại tin này có tốn lượt đăng không.
   *
   * Còn trong thời hạn hiển thị đã trả tiền (`paidUntil` ở tương lai) thì đóng
   * rồi mở lại là miễn phí. Hết rồi thì lần bật tiếp theo tốn một lượt — nói
   * trước trên nút, vì "còn 2 lượt" là thứ người dùng cần biết TRƯỚC khi bấm.
   */
  get reopenIsFree(): boolean {
    const paidUntil = this.post?.paidUntil;
    if (!paidUntil) {
      return false;
    }
    const until = Date.parse(paidUntil);
    return !isNaN(until) && until > Date.now();
  }

  /** Đang nổi bật và chưa hết hạn nổi bật. */
  get isFeatured(): boolean {
    if (!this.post?.featured || !this.post?.featuredUntil) {
      return !!this.post?.featured;
    }
    const until = Date.parse(this.post.featuredUntil);
    return isNaN(until) || until > Date.now();
  }

  /**
   * Đẩy nổi bật được không.
   *
   * Chỉ tin đang hiển thị. Backend còn từ chối nếu thời hạn hiển thị còn lại
   * ngắn hơn số ngày nổi bật, nhưng số ngày đó là của GÓI chứ không nằm trong
   * bản ghi tin, nên không đoán trước ở đây được — để backend trả lời, rồi
   * hiện nguyên câu của nó.
   */
  get canFeature(): boolean {
    return this.post?.status === 'ACTIVE';
  }

  featurePost(): void {
    if (this.postId === null || this.featuring || !this.canFeature) {
      return;
    }
    this.featuring = true;

    this.postService.featurePost(this.postId).subscribe({
      next: (response: ResponseBackend) => {
        this.featuring = false;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        const result = response.data as PostFeatureResult;
        this.toast.success(this.translate.instant('post.featuredDone', {
          time: this.dateText(result?.featuredUntil)
        }));
        // Đọc lại tin: featured/featuredUntil nằm trong bản ghi tin, mà bản
        // trả về của lệnh đẩy là một hình dạng khác (kết quả tiêu hạn mức).
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.featuring = false;
        if (this.onQuota(error, 'FEATURE_POST')) {
          return;
        }
        this.toast.error(errorMessage(error) || this.translate.instant('post.featureFailed'));
      }
    });
  }

  toggleStats(): void {
    this.statsOpen = !this.statsOpen;
    if (this.statsOpen && !this.stats && !this.statsLoading) {
      this.loadStats();
    }
  }

  loadStats(): void {
    if (this.postId === null) {
      return;
    }
    this.statsLoading = true;
    this.statsFailed = false;

    this.postService.getStats(this.postId).subscribe({
      next: (response: ResponseBackend) => {
        this.statsLoading = false;
        if (!response.success) {
          this.statsFailed = true;
          this.toast.error(response.message);
          return;
        }
        this.stats = (response.data ?? {}) as PostStats;
      },
      error: (error: HttpErrorResponse) => {
        this.statsLoading = false;
        this.statsFailed = true;
        this.toast.error(errorMessage(error) || this.translate.instant('post.statsFailed'));
      }
    });
  }

  /** Mấy ngày gần nhất, mới nhất trước. Bảng đủ dài thì không ai đọc hết. */
  get recentDays() {
    return (this.stats?.days ?? []).slice(-14).reverse();
  }

  /** Số làm tròn một chữ số thập phân, cho bảng trung bình. */
  avg(value?: number): string {
    return value == null ? '—' : value.toFixed(1);
  }

  /* ---------- Xoá ---------- */

  askDelete(): void {
    this.confirmingDelete = true;
  }

  cancelDelete(): void {
    if (!this.deleting) {
      this.confirmingDelete = false;
    }
  }

  @HostListener('document:keydown.escape')
  closeOnEscape(): void {
    this.cancelDelete();
  }

  confirmDelete(): void {
    if (this.postId === null || this.deleting) {
      return;
    }
    this.deleting = true;

    this.postService.deletePost(this.postId).subscribe({
      next: (response: ResponseBackend) => {
        this.deleting = false;
        this.confirmingDelete = false;
        if (response.success) {
          this.toast.success(response.message);
          // Bài đã mất thì trang này không còn gì để hiện, phải rời đi.
          this.router.navigate(['/posts']);
        } else {
          this.toast.error(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.deleting = false;
        this.confirmingDelete = false;
        this.toast.error(error.error?.message ?? this.translate.instant('postList.deleteFailed'));
      }
    });
  }

  /* ---------- Định dạng để hiển thị ---------- */

  /**
   * Mức lương thành một dòng, theo đúng ba kiểu của backend:
   * thương lượng → chỉ một chữ; khoảng → min–max; cố định → một con số.
   */
  salaryText(): string {
    const salary = this.post?.salary;
    if (!salary) {
      return '';
    }
    if (salary.salaryMode === 'NEGOTIABLE') {
      return this.translate.instant('post.opt.NEGOTIABLE');
    }
    const unit = salary.currency ?? '';
    if (salary.min != null && salary.max != null) {
      return `${this.money(salary.min)} – ${this.money(salary.max)} ${unit}`.trim();
    }
    if (salary.amount != null) {
      return `${this.money(salary.amount)} ${unit}`.trim();
    }
    return '';
  }

  /** Số năm kinh nghiệm: có thể chỉ có một đầu, hoặc không có đầu nào. */
  experienceText(): string {
    const min = this.post?.minExperience;
    const max = this.post?.maxExperience;
    if (min != null && max != null) {
      return this.translate.instant('post.yearsRange', {min: min, max: max});
    }
    if (min != null) {
      return this.translate.instant('post.yearsFrom', {min: min});
    }
    if (max != null) {
      return this.translate.instant('post.yearsTo', {max: max});
    }
    return '';
  }

  /** Địa chỉ ghép từ số nhà, phường, tỉnh — bỏ qua phần nào backend không trả. */
  addressText(): string {
    const location = this.post?.location;
    if (!location) {
      return '';
    }
    return [location.detailAddress, location.ward?.name, location.province?.name]
      .filter(part => !!part)
      .join(', ');
  }

  /** Tên các mục lookup; thiếu object thì đành hiện mã. */
  names(items?: Lookup[], codes?: string[]): string[] {
    if (items?.length) {
      return items.map(item => item.name || item.code);
    }
    return codes ?? [];
  }

  /** Ngày + giờ, dùng cho mốc tạo và sửa lần cuối. */
  dateTimeText(value?: string): string {
    if (!value) {
      return '';
    }
    return dateTimeText(value);
  }

  /** Chỉ ngày, dùng cho hạn nộp và ngày bắt đầu hiển thị. */
  dateText(value?: string): string {
    if (!value) {
      return '';
    }
    return dateText(value);
  }

  private money(amount: number): string {
    return amount.toLocaleString(this.translate.currentLang || 'vi');
  }
}
