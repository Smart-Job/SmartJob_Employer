// Màn tài khoản: xem hồ sơ đăng nhập và đổi mật khẩu.

import {CommonModule} from '@angular/common';
import {HttpClient, HttpClientModule, HttpErrorResponse} from '@angular/common/http';
import {Component, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {ResponseBackend} from '../../../Models/response';
import {Profile} from '../../../Models/user';
import {ToastService} from '../../../Services/toastService';
import {UserService} from '../../../Services/userService';
import {MenuComponent} from '../../Share/menu/menu.component';

const MIN_PASSWORD = 8;

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule, TranslateModule, MenuComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss'
})
export class ProfileComponent implements OnInit {

  readonly minPassword: number = MIN_PASSWORD;

  profile: Profile | null = null;
  loading: boolean = true;
  failed: boolean = false;

  currentPassword: string = '';
  newPassword: string = '';
  confirmPassword: string = '';
  savingPassword: boolean = false;

  constructor(private http: HttpClient,
              private toast: ToastService,
              private translate: TranslateService) {
  }

  userService: UserService = new UserService(this.http);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = false;

    this.userService.getMe().subscribe({
      next: (response: ResponseBackend) => {
        this.loading = false;
        if (response.success) {
          this.profile = this.readProfile(response.data);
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

  /** Chữ cái đầu của tên, dùng làm ảnh đại diện khi tài khoản chưa có ảnh. */
  get initials(): string {
    const parts = (this.profile?.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return '?';
    }
    const first = parts[0].charAt(0);
    const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  get passwordError(): string {
    if (!this.newPassword && !this.confirmPassword) {
      return '';
    }
    if (this.newPassword.length > 0 && this.newPassword.length < MIN_PASSWORD) {
      return 'profile.passwordTooShort';
    }
    if (this.confirmPassword && this.newPassword !== this.confirmPassword) {
      return 'profile.passwordMismatch';
    }
    return '';
  }

  get canChangePassword(): boolean {
    return !this.savingPassword
      && !!this.currentPassword
      && this.newPassword.length >= MIN_PASSWORD
      && this.newPassword === this.confirmPassword;
  }

  onChangePassword(): void {
    if (!this.canChangePassword) {
      return;
    }
    this.savingPassword = true;

    this.userService.changePassword(this.currentPassword, this.newPassword, this.confirmPassword).subscribe({
      next: (response: ResponseBackend) => {
        this.savingPassword = false;
        if (response.success) {
          this.currentPassword = '';
          this.newPassword = '';
          this.confirmPassword = '';
          this.toast.success(response.message);
        } else {
          this.toast.error(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.savingPassword = false;
        // Backend trả thêm mảng `errors` liệt kê từng lỗi của mật khẩu mới.
        const errors: string[] = Array.isArray(error.error?.errors) ? error.error.errors : [];
        this.toast.error(error.error?.message ?? this.translate.instant('common.systemError'), errors);
      }
    });
  }

  /** Nhận cả `data` phẳng lẫn `data.user` để khỏi phụ thuộc backend chốt kiểu nào. */
  private readProfile(data: any): Profile | null {
    const info = data?.user ?? data;
    return info && typeof info === 'object' ? info as Profile : null;
  }
}
