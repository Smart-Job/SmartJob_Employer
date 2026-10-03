// Danh sách bài đăng của tài khoản đang đăng nhập — POST employer/posts/search.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpClientModule, HttpErrorResponse} from '@angular/common/http';
import {Component, HostListener, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {PageResult, POST_STATUSES, PostSummary} from '../../../Models/post';
import {ResponseBackend} from '../../../Models/response';
import {PostService} from '../../../Services/postService';
import {ToastService} from '../../../Services/toastService';
import {MenuComponent} from '../../Share/menu/menu.component';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-post-list',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule, TranslateModule, MenuComponent],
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

  loading: boolean = true;
  failed: boolean = false;

  /** Bài đang chờ xác nhận xoá. Khác null là hộp thoại đang mở. */
  pendingDelete: PostSummary | null = null;
  deleting: boolean = false;

  constructor(private http: HttpClient,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  postService: PostService = new PostService(this.http);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = false;

    this.postService.searchPosts({
      keyword: this.keyword.trim(),
      status: this.status,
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

  pickStatus(value: string): void {
    this.status = value;
    this.onFilter();
  }

  goToPage(next: number): void {
    if (next < 0 || (this.totalPages && next >= this.totalPages) || next === this.page) {
      return;
    }
    this.page = next;
    this.load();
  }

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
   * Backend trả nguyên vỏ Page của Spring. Đọc thủ công từng trường thay vì ép
   * kiểu cả cục, để API đổi vỏ thì màn hình hỏng nhẹ chứ không văng.
   */
  private readPage(data: any): void {
    const page = (data ?? {}) as Partial<PageResult<PostSummary>>;
    this.posts = Array.isArray(page.content) ? page.content : [];
    this.totalPages = page.totalPages ?? 0;
    this.totalElements = page.totalElements ?? 0;
    this.page = page.number ?? 0;
  }
}
