// Danh sách bài đăng của tài khoản đang đăng nhập — POST employer/posts/search.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, HostListener, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {PageResult, POST_STATUSES, PostStatus, PostSummary} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {QuotaExceeded} from '../../../Models/payment';
import {quotaFrom} from '../../../Services/apiError';
import {daysLeft, daysLeftKey} from '../../../Services/deadline';
import {PostService} from '../../../Services/postService';
import {QuotaDialogComponent} from '../../Share/quota-dialog/quota-dialog.component';
import {ToastService} from '../../../Services/toastService';
import {MenuComponent} from '../../Share/menu/menu.component';
import {DateRangeFilterComponent} from '../../Share/date-range-filter/date-range-filter.component';
import {DayRange, dayRangeFrom} from '../../Share/date-range-filter/date-range';

const PAGE_SIZE = 10;
/** Còn từng này ngày nhận hồ sơ trở xuống thì hàng được tô màu nhắc. */
const EXPIRE_SOON_DAYS = 3;

@Component({
  selector: 'app-post-list',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, MenuComponent,
    QuotaDialogComponent, DateRangeFilterComponent],
  templateUrl: './post-list.component.html',
  styleUrl: './post-list.component.scss'
})
export class PostListComponent implements OnInit {

  /** Dò bằng chính API search nên đây là danh sách đủ, không phải phỏng đoán. */
  readonly statuses: readonly string[] = POST_STATUSES;

  posts: PostSummary[] = [];
  page: number = 0;
  totalPages: number = 0;
  totalElements: number = 0;

  keyword: string = '';
  status: string = '';
  /**
   * Khoảng ngày tạo tin, giữ ở dạng 'yyyy-MM-dd' của ô chọn ngày; postService
   * mới đổi sang mốc giờ (Đến loại trừ) lúc gửi.
   */
  createdFrom: string = '';
  createdTo: string = '';

  loading: boolean = true;
  failed: boolean = false;

  /** Bài đang chờ xác nhận xoá. Khác null là hộp thoại đang mở. */
  pendingDelete: PostSummary | null = null;
  deleting: boolean = false;

  /** id bài đang mở menu đổi trạng thái. Chỉ mở được một menu tại một thời điểm. */
  openStatusId: number | null = null;
  /** id bài đang gọi API đổi trạng thái. Khoá đúng dòng đó, các dòng khác vẫn bấm được. */
  changingId: number | null = null;

  /** Khác null là hộp "hết lượt đăng tin" đang mở. */
  quota: QuotaExceeded | null = null;
  /** Tin nào vừa bị chặn — để mua gói xong còn quay lại đúng tin đó. */
  quotaPostId: number | null = null;

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  postService: PostService = new PostService(this.http);

  ngOnInit(): void {
    // Từ màn tổng quan bấm sang thì mang theo ?status.
    const status = this.route.snapshot.queryParamMap.get('status') as PostStatus | null;
    if (status && POST_STATUSES.includes(status)) {
      this.status = status;
    }
    // ?from/?to sửa tay sai dạng hoặc ngược chiều thì bỏ, đừng để backend trả 400.
    const range = dayRangeFrom(this.route.snapshot.queryParamMap.get('from'),
      this.route.snapshot.queryParamMap.get('to'));
    this.createdFrom = range.from;
    this.createdTo = range.to;
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = false;

    this.postService.searchPosts({
      keyword: this.keyword.trim(),
      status: this.status,
      createdFrom: this.createdFrom,
      createdTo: this.createdTo,
      page: this.page,
      size: PAGE_SIZE
    }).subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (response.success) {
          this.readPage(response.data);
        } else {
          this.failed = true;
          this.toast.error(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.failed = true;
        this.toast.error(error.error?.message ?? this.translate.instant('common.systemError'));
      }
    });
  }

  /** Đổi bộ lọc thì phải quay về trang đầu, nếu không dễ rơi vào trang trống. */
  onFilter(): void {
    this.page = 0;
    this.load();
  }

  /**
   * Đổi khoảng ngày tạo tin. Ghi lên đường dẫn bằng ?from=&to= như màn hồ sơ
   * và màn đơn thanh toán, để tải lại hay gửi link vẫn giữ đúng bộ lọc; 'merge'
   * để không xoá ?status đang có.
   */
  onDateRange(range: DayRange): void {
    this.createdFrom = range.from;
    this.createdTo = range.to;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {from: range.from || null, to: range.to || null},
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
    this.onFilter();
  }

  pickStatus(value: string): void {
    this.status = value;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {status: value || null},
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
    this.onFilter();
  }

  goToPage(next: number): void {
    if (next < 0 || (this.totalPages && next >= this.totalPages) || next === this.page) {
      return;
    }
    this.page = next;
    this.load();
  }

  /* ---------- Đổi trạng thái ngay trong bảng ---------- */

  /**
   * Những trạng thái được phép chuyển tới, tính từ trạng thái hiện tại.
   *
   * KHÔNG bày cả bốn giá trị ra cho chọn tự do:
   * - EXPIRED do backend tự đặt theo hạn nộp, người dùng ghi đè vào là số liệu
   *   nói dối (tin hết hạn mà vẫn ACTIVE). Muốn chạy tiếp thì sửa hạn nộp ở màn
   *   sửa bài, nên ở đây để rỗng.
   * - Đang ở trạng thái nào thì không liệt kê lại chính nó, đỡ một lời gọi API
   *   không đổi gì.
   */
  private readonly NEXT_STATUSES: Record<string, PostStatus[]> = {
    DRAFT: ['ACTIVE'],
    ACTIVE: ['CLOSED'],
    CLOSED: ['ACTIVE', 'DRAFT'],
    EXPIRED: []
  };

  nextStatuses(post: PostSummary): PostStatus[] {
    return this.NEXT_STATUSES[post.status ?? ''] ?? [];
  }

  /**
   * Toạ độ tuyệt đối của menu đang mở.
   *
   * Menu phải là position: fixed chứ không thể neo vào ô bảng: thẻ .post-table
   * có overflow-x: auto cho màn hẹp, mà khi overflow-x là auto thì trình duyệt
   * tính luôn overflow-y thành auto — tức là thẻ CẮT mọi thứ tràn xuống dưới,
   * và menu của dòng cuối bảng bị xén mất.
   */
  menuStyle: Record<string, string> | null = null;

  toggleStatusMenu(post: PostSummary, event: MouseEvent): void {
    if (this.changingId !== null) {
      return;
    }
    if (this.openStatusId === post.id) {
      this.openStatusId = null;
      return;
    }

    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    // Không đo chiều cao menu (muốn đo thì phải vẽ ra rồi mới biết). Thay vào đó
    // neo mép trên khi xổ xuống, neo mép dưới khi lật lên — cách nào cũng chỉ
    // cần toạ độ của chính cái nút. 110px là chỗ cần cho menu nhiều nhất 2 dòng.
    const roomBelow = window.innerHeight - box.bottom;
    this.menuStyle = roomBelow < 110
      ? {left: box.left + 'px', bottom: (window.innerHeight - box.top + 6) + 'px'}
      : {left: box.left + 'px', top: (box.bottom + 6) + 'px'};
    this.openStatusId = post.id;
  }

  /**
   * Bấm ra chỗ khác thì đóng menu — menu nổi mà không tự đóng là dính mãi trên
   * bảng. Cuộn trang cũng phải đóng: menu neo theo khung nhìn nên nếu để nguyên
   * thì nó đứng im còn dòng tương ứng trôi đi mất.
   */
  @HostListener('document:click')
  @HostListener('window:scroll')
  @HostListener('window:resize')
  closeStatusMenu(): void {
    if (this.changingId === null) {
      this.openStatusId = null;
    }
  }

  changeStatus(post: PostSummary, status: PostStatus): void {
    if (this.changingId !== null || post.status === status) {
      return;
    }
    this.changingId = post.id;
    this.openStatusId = null;

    this.postService.updateStatus(post.id, status).subscribe({
      next: (response: ResponseBackend) => {
        this.changingId = null;
        if (!response.success) {
          this.toast.error(response.message);
          return;
        }
        this.toast.success(response.message);
        this.applyUpdated(post, response.data as PostSummary | undefined, status);
      },
      error: (error: HttpErrorResponse) => {
        this.changingId = null;
        // Bật tin sang ACTIVE tiêu một lượt đăng của gói khi thời hạn hiển thị
        // đã qua. Hết lượt thì tin giữ nguyên trạng thái cũ.
        const quota = quotaFrom(error);
        if (quota) {
          this.quota = quota;
          this.quotaPostId = post.id ?? null;
          return;
        }
        this.toast.error(error.error?.message ?? this.translate.instant('post.statusFailed'));
      }
    });
  }


  private applyUpdated(post: PostSummary, updated: PostSummary | undefined, status: PostStatus): void {
    const index = this.posts.indexOf(post);
    if (index >= 0) {
      this.posts[index] = updated ?? {...post, status: status};
    }

    if (this.status && this.status !== status) {
      this.load();
    }
  }

  /* ---------- Xoá ---------- */

  askDelete(post: PostSummary): void {
    this.pendingDelete = post;
  }

  cancelDelete(): void {
    if (!this.deleting) {
      this.pendingDelete = null;
    }
  }

  @HostListener('document:keydown.escape')
  closeOnEscape(): void {
    this.cancelDelete();
    this.closeStatusMenu();
  }

  confirmDelete(): void {
    const post = this.pendingDelete;
    if (!post || this.deleting) {
      return;
    }
    this.deleting = true;

    this.postService.deletePost(post.id).subscribe({
      next: (response: ResponseBackend) => {
        this.deleting = false;
        this.pendingDelete = null;
        if (response.success) {
          this.toast.success(response.message);
          // Xoá nốt bài cuối của trang thì trang đó thành rỗng — lùi về trang
          // trước, nếu không người dùng nhìn thấy một trang trắng.
          if (this.posts.length === 1 && this.page > 0) {
            this.page--;
          }
          this.load();
        } else {
          this.toast.error(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.deleting = false;
        this.pendingDelete = null;
        this.toast.error(error.error?.message ?? this.translate.instant('postList.deleteFailed'));
      }
    });
  }

  goToCreate(): void {
    this.router.navigate(['/create-post']);
  }

  goToDetail(post: PostSummary): void {
    this.router.navigate(['/posts', post.id]);
  }

  /**
   * Gộp mức lương thành một dòng. Backend cho hai kiểu: khoảng (min–max) và
   * một con số (amount); kiểu nào trống thì trả chuỗi rỗng để template ẩn đi.
   */
  salaryText(post: PostSummary): string {
    const salary = post.salary;
    if (!salary) {
      return '';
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

  /** Ngày ISO từ backend về dạng đọc được, theo ngôn ngữ đang dùng. */
  dateText(value?: string): string {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    return isNaN(date.getTime())
      ? ''
      : date.toLocaleDateString(this.translate.currentLang || 'vi', {day: '2-digit', month: '2-digit', year: 'numeric'});
  }

  private money(amount: number): string {
    return amount.toLocaleString(this.translate.currentLang || 'vi');
  }

  /**
   * Số ngày còn nhận hồ sơ, đọc thẳng từ `expireDate` của hàng — không gọi
   * thêm API nào cho từng tin. Chỉ có nghĩa với tin đang mở: tin nháp chưa
   * nhận hồ sơ, tin đóng hay hết hạn thì cột ngày đã nói đủ.
   */
  expireLeft(post: PostSummary): number | null {
    return post.status === 'ACTIVE' ? daysLeft(post.expireDate) : null;
  }

  expireKey(post: PostSummary): string {
    return daysLeftKey(this.expireLeft(post), 'postList.left');
  }

  /** Còn từng này ngày trở xuống thì tô màu nhắc, để liếc cột là thấy tin sắp đóng. */
  expireSoon(post: PostSummary): boolean {
    const left = this.expireLeft(post);
    return left !== null && left <= EXPIRE_SOON_DAYS;
  }

  /**
   * Số đợt trên hàng, chỉ khi tin đã mở lại ít nhất một lần: đợt 1 là chuyện
   * mặc định của mọi tin, ghi ra chỉ thêm chữ.
   */
  roundOf(post: PostSummary): number {
    return (post.recruitmentRound ?? 0) > 1 ? post.recruitmentRound! : 0;
  }

  /**
   * Backend trả nguyên vỏ Page của Spring. Đọc thủ công từng trường thay vì ép
   * kiểu cả cục, để API đổi vỏ thì màn hình hỏng nhẹ chứ không văng.
   */
  private readPage(data: any): void {
    const page = (data ?? {}) as Partial<PageResult<PostSummary>>;
    this.posts = this.featuredFirst(Array.isArray(page.content) ? page.content : []);
    this.totalPages = page.totalPages ?? 0;
    this.totalElements = page.totalElements ?? 0;
    this.page = page.number ?? 0;
  }

  /**
   * Tin đang nổi bật THẬT: cờ bật và hạn nổi bật chưa qua.
   *
   * Backend có thể trả `featured: true` kèm `featuredUntil` đã ở quá khứ, nên
   * đọc mỗi cái cờ là gắn nhãn cho một tin đã hết nổi bật. Cùng cách màn chi
   * tiết tin đang làm.
   */
  isFeatured(post: PostSummary): boolean {
    if (!post.featured) {
      return false;
    }
    if (!post.featuredUntil) {
      return true;
    }
    const until = Date.parse(post.featuredUntil);
    return isNaN(until) || until > Date.now();
  }

  /**
   * Đưa tin nổi bật lên đầu TRANG ĐANG XEM, giữ nguyên thứ tự trong từng nhóm.
   *
   * Chỉ xếp trong một trang: tin nổi bật nằm ở trang sau thì không cú sắp xếp
   * phía trình duyệt nào kéo về được. Muốn đúng tuyệt đối thì backend phải xếp.
   */
  private featuredFirst(list: PostSummary[]): PostSummary[] {
    const hot = list.filter(post => this.isFeatured(post));
    return hot.length ? [...hot, ...list.filter(post => !this.isFeatured(post))] : list;
  }
}
