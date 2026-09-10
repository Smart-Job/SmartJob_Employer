import {CommonModule} from '@angular/common';
import {HttpClient, HttpClientModule, HttpErrorResponse} from '@angular/common/http';
import {Component, Input, OnInit} from '@angular/core';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';
import {Menu} from '../../../Models/menu';
import {ResponseBackend} from '../../../Models/response';
import {MenuService} from '../../../Services/menuService';
import {TokenService} from '../../../Services/tokenService';
import {LanguageSwitcherComponent} from '../language-switcher/language-switcher.component';


/**
 * Thanh menu dùng chung, đặt ở đầu mỗi trang:
 *   <app-menu></app-menu>
 *
 * Menu lấy động từ server. Nếu dự án mới dùng menu tĩnh thì xóa phần ngOnInit
 * và khai báo thẳng mảng `menu` trong code.
 */
@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, HttpClientModule, CommonModule, TranslateModule, LanguageSwitcherComponent],
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.scss'
})
export class MenuComponent implements OnInit {

  @Input() searchText: string = '';
  menu: Menu[] = [];
  code: number = 0;
  message: string = '';
  idToken: string = '';
  tokenService: TokenService = new TokenService();

  constructor(private http: HttpClient, private router: Router) {
  }

  menuService: MenuService = new MenuService(this.http);

  ngOnInit() {
    this.idToken = this.tokenService.getToken();
    this.menuService.getMenu().subscribe({
      next: (response: ResponseBackend) => {
        this.message = response.message;
        this.code = response.statusCode;
        if (response.success) {
          this.menu = this.readMenu(response.data);
        } else {
          console.log(response.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        console.log('Error: ' + error.message);
      }
    });
  }

  /**
   * Backend đã đổi vỏ response từ `object` sang `data`. Phần menu có thể nằm
   * thẳng trong `data` hoặc lồng trong `data.menu`; nhận cả hai để không phải
   * sửa lại chỗ này khi backend chốt kiểu trả về.
   */
  private readMenu(data: any): Menu[] {
    if (Array.isArray(data)) {
      return data;
    }
    return Array.isArray(data?.menu) ? data.menu : [];
  }

  isLoggedIn() {
    return this.tokenService.isLoggedIn();
  }

  // Xử lý khi bấm vào một mục menu. Thêm điều hướng của dự án mới tại đây.
  onClickMenu(menu: Menu) {
    console.log('menu clicked: ', menu.id, menu.name);
  }

  onSearch() {
    // Thay bằng điều hướng tới trang kết quả tìm kiếm của dự án mới.
    console.log('search: ', this.searchText);
  }

  onLogOut() {
    this.tokenService.clearToken();
    if (this.router.url === '/home') {
      window.location.reload();
    } else {
      this.router.navigate(['/home']);
    }
  }
}
