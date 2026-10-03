// Chi tiết một bài đăng — GET employer/posts/{id}.
//
// Màn chỉ đọc. Mọi thao tác sửa đổi đều đẩy sang nơi khác:
//   Sửa     → /posts/{id}/edit  (dùng lại biểu mẫu tạo tin)
//   Đóng/Mở → PATCH employer/posts/{id}/status
//   Xoá     → DELETE employer/posts/{id}

import {CommonModule} from '@angular/common';
import {HttpClient, HttpClientModule, HttpErrorResponse} from '@angular/common/http';
import {Component, HostListener, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {Lookup} from '../../../Models/lookup';
import {PostStatus, PostSummary} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {PostService} from '../../../Services/postService';
import {ToastService} from '../../../Services/toastService';
import {MenuComponent} from '../../Share/menu/menu.component';

@Component({
  selector: 'app-post-detail',
  standalone: true,
  imports: [CommonModule, HttpClientModule, TranslateModule, MenuComponent],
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

  constructor(private http: HttpClient,
              private route: ActivatedRoute,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  postService: PostService = new PostService(this.http);

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    const id = Number(idParam);
    if (!idParam || !Number.isInteger(id) || id <= 0) {
      // URL bịa tay. Không gọi API với id rác, về danh sách luôn.
      this.router.navigate(['/posts']);
      return;
    }
    this.postId = id;
    this.load();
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
        this.toast.error(error.error?.message ?? this.translate.instant('post.statusFailed'));
      }
    });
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
    const date = new Date(value);
    return isNaN(date.getTime())
      ? ''
      : date.toLocaleString(this.translate.currentLang || 'vi',
        {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  }

  /** Chỉ ngày, dùng cho hạn nộp và ngày bắt đầu hiển thị. */
  dateText(value?: string): string {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    return isNaN(date.getTime())
      ? ''
      : date.toLocaleDateString(this.translate.currentLang || 'vi',
        {day: '2-digit', month: '2-digit', year: 'numeric'});
  }

  private money(amount: number): string {
    return amount.toLocaleString(this.translate.currentLang || 'vi');
  }
}
