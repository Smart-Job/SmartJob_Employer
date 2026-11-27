import {CommonModule} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Component, Input} from '@angular/core';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';
import {ResponseBackend} from '../../../Models/response';
import {ToastService} from '../../../Services/toastService';
import {UserService} from '../../../Services/userService';
import {LanguageSwitcherComponent} from '../../Share/language-switcher/language-switcher.component';

// Các trường có ô nhập trên form. Lỗi thuộc về trường nào trong danh sách này
// thì hiện ngay dưới ô đó, còn lại gom vào khung báo lỗi phía trên.
const FORM_FIELDS = ['fullName', 'email', 'password', 'confirmPassword'];

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, CommonModule, TranslateModule, LanguageSwitcherComponent],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss'
})
export class RegisterComponent {
  @Input() fullName: string = '';
  @Input() email: string = '';
  @Input() password: string = '';
  @Input() confirmPassword: string = '';
  code: number = 0;
  message: string = '';

  // Câu tổng hiện trong khung đỏ trên đầu form, ví dụ "Dữ liệu không hợp lệ".
  formMessage: string = '';
  // Lỗi của từng ô, key là tên trường: { password: 'Mật khẩu phải từ 8 đến 50 ký tự' }
  fieldErrors: { [field: string]: string } = {};
  // Lỗi không gắn được vào ô nào, liệt kê trong khung đỏ.
  generalErrors: string[] = [];

  constructor(private http: HttpClient,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  userService: UserService = new UserService(this.http);

  onSubmit() {
    this.clearErrors();

    this.userService.register(this.fullName, this.email, this.password, this.confirmPassword).subscribe({
      next: (response: ResponseBackend) => {
        this.message = response.message;
        this.code = response.statusCode;
        if (response.success) {
          this.toast.success(response.message);
          this.router.navigate(['/login']);
        } else {
          this.showErrors(response);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.showErrors(error.error, error);
      }
    });
  }

  clearFieldError(field: string): void {
    if (this.fieldErrors[field]) {
      delete this.fieldErrors[field];
    }
  }

  private clearErrors(): void {
    this.formMessage = '';
    this.fieldErrors = {};
    this.generalErrors = [];
  }

  private showErrors(body: unknown, httpError?: HttpErrorResponse): void {
    this.clearErrors();

    const payload = body as {errors?: unknown; message?: string} | null | undefined;
    const errors: string[] = Array.isArray(payload?.errors) ? payload.errors : [];
    for (const item of errors) {
      const separator = item.indexOf(':');
      const field = separator > 0 ? item.slice(0, separator).trim() : '';
      const text = separator > 0 ? item.slice(separator + 1).trim() : item;

      if (field && FORM_FIELDS.includes(field)) {
        this.fieldErrors[field] = text;
      } else {
        this.generalErrors.push(item);
      }
    }

    this.formMessage = payload?.message || this.fallbackMessage(httpError);
    this.toast.error(this.formMessage, this.generalErrors);
  }

  private fallbackMessage(httpError?: HttpErrorResponse): string {
    if (httpError?.status === 0) {
      return this.translate.instant('common.networkError');
    }
    if (httpError && httpError.status >= 500) {
      return this.translate.instant('common.systemError');
    }
    return this.translate.instant('register.failed');
  }
}
