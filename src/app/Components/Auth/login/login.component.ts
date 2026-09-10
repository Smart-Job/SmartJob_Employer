import {CommonModule} from '@angular/common';
import {HttpClient, HttpClientModule, HttpErrorResponse} from '@angular/common/http';
import {Component, Input} from '@angular/core';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';
import {User} from '../../../Models/user';
import {TokenService} from '../../../Services/tokenService';
import {UserService} from '../../../Services/userService';
import {LanguageSwitcherComponent} from '../../Share/language-switcher/language-switcher.component';
import {ToastService} from '../../../Services/toastService';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, HttpClientModule, CommonModule, TranslateModule, LanguageSwitcherComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})

export class LoginComponent {
  @Input() email: string = '';
  @Input() password: string = '';
  showPassword: boolean = false;
  code: number = 0;
  message: string = '';
  idToken: string = '';
  roles: string[] = [];
  user: User | null = null;
  tokenService: TokenService = new TokenService();

  constructor(private http: HttpClient,
              private router: Router,
              private translate: TranslateService,
              private toast: ToastService) {
  }

  userService: UserService = new UserService(this.http);

  onSubmit() {
    this.userService.login(this.email, this.password).subscribe(
      (response: any) => {
        this.message = response.message;
        this.code = response.statusCode;
        if (response.success) {
          this.toast.success(response.message);
          this.router.navigate(['/update-company-info']);
        } else {
          this.toast.error(response.message);
        }
      },
      (error: HttpErrorResponse) => {
        this.toast.error(
          error.error?.message ?? this.translate.instant('login.failed')
        );
      }
    )
  }
}
