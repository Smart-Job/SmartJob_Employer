import {CommonModule} from '@angular/common';
import {Component, OnDestroy, OnInit} from '@angular/core';
import {Router} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';
import {Menu} from '../../../Models/menu';
import {TokenService} from '../../../Services/tokenService';
import {LanguageSwitcherComponent} from '../language-switcher/language-switcher.component';
import {MascotComponent} from '../mascot/mascot.component';


/**
 * Thanh menu dùng chung, đặt ở đầu mỗi trang:
 *   <app-menu></app-menu>
 *
 * Menu fix cứng tại đây, không gọi API nữa.
 */
@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [CommonModule, TranslateModule, LanguageSwitcherComponent, MascotComponent],
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.scss'
})
export class MenuComponent implements OnInit, OnDestroy {


  /**
   * Thêm một mục thì thêm một phần tử vào mảng này. Mục nào chưa có màn hình
   * thì để `path` rỗng — nó vẫn hiện ra nhưng mờ đi và bấm không ăn, đỡ phải
   * dựng một route trống chỉ để menu khỏi gãy.
   *
   * Mục có menu con:
   *   {
   *     labelKey: 'menu.jobPosts', path: '', children: [
   *       {labelKey: 'menu.jobPostList', path: '/job-posts'},
   *     ]
   *   },
   */
  menu: Menu[] = [
    {
      labelKey: 'menu.recruitment',
      // Mục cha chỉ để gom nhóm, không có màn hình riêng nên path rỗng. Có
      // children nên nút vẫn bấm được (không bị khoá như mục lá rỗng).
      path: '',
      icon: 'M6.5 6.5V5A1.5 1.5 0 0 1 8 3.5h4A1.5 1.5 0 0 1 13.5 5v1.5'
        + 'M3 6.5h14A1.5 1.5 0 0 1 18.5 8v7.5A1.5 1.5 0 0 1 17 17H3a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 3 6.5Z'
        + 'M1.5 10.5h17',
      children: [
        {
          labelKey: 'menu.postList',
          path: '/posts',
          icon: 'M4.5 4.5h11M4.5 10h11M4.5 15.5h7'
        },
        {
          labelKey: 'menu.createPost',
          path: '/create-post',
          icon: 'M11.5 2.5H6A1.5 1.5 0 0 0 4.5 4v12A1.5 1.5 0 0 0 6 17.5h8a1.5 1.5 0 0 0 1.5-1.5V6.5Z'
            + 'M11.5 2.5v4h4M10 9.5v5M7.5 12h5'
        },
        {
          labelKey: 'menu.applicationList',
          path: '/applications',
          icon: 'M7.5 3.5h5M6 4.5H5A1.5 1.5 0 0 0 3.5 6v10A1.5 1.5 0 0 0 5 17.5h10a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 15 4.5h-1'
            + 'M6.5 2.5h7v3h-7zM7 10l2 2 4-4'
        },
        {
          labelKey: 'menu.interviewList',
          path: '/interviews',
          // Tờ lịch có một chấm đánh dấu ngày hẹn.
          icon: 'M6.5 2.5v3M13.5 2.5v3'
            + 'M4 4.5h12A1.5 1.5 0 0 1 17.5 6v10A1.5 1.5 0 0 1 16 17.5H4A1.5 1.5 0 0 1 2.5 16V6A1.5 1.5 0 0 1 4 4.5Z'
            + 'M2.5 8.5h15M10 12.5h.01'
        }
      ]
    },
    {
      labelKey: 'menu.companyInfo',
      path: '/update-company-info',
      icon: 'M4 17.5V5.5A1.5 1.5 0 0 1 5.5 4h6A1.5 1.5 0 0 1 13 5.5v12M13 9h1.5A1.5 1.5 0 0 1 16 10.5v7'
        + 'M2.5 17.5h15M6.5 7.5h1M9.5 7.5h1M6.5 10.5h1M9.5 10.5h1M6.5 13.5h1M9.5 13.5h1'
    },
    {
      labelKey: 'menu.profile',
      path: '/profile',
      icon: 'M10 10.5a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2Z'
        + 'M3.5 17.5a6.5 6.5 0 0 1 13 0'
    },
  ];

  tokenService: TokenService = new TokenService();

  /** Cột đang thu về rãnh hẹp hay không. */
  collapsed: boolean = false;

  constructor(private router: Router) {
  }

  ngOnInit(): void {
    this.applyWidth();
  }

  ngOnDestroy(): void {
    // Trả biến về mặc định, nếu không thì màn hình nào không có thanh menu
    // (đăng nhập, đăng ký) vẫn bị chừa lề trái thừa ra.
    document.documentElement.style.removeProperty('--sidebar-w');
  }

  toggleCollapsed(): void {
    this.collapsed = !this.collapsed;
    this.applyWidth();
  }

  // Ghi biến CSS ở thẻ gốc chứ không phải trong component: trang nội dung và
  // footer nằm ngoài component này, chúng phải đọc được cùng một con số thì
  // mới chừa đúng lề. Giá trị lấy từ hai biến khai trong styles.scss nên ở đây
  // không có con số nào — đổi bề ngang chỉ sửa một chỗ trong _tokens.scss.
  private applyWidth(): void {
    document.documentElement.style.setProperty(
      '--sidebar-w', this.collapsed ? 'var(--sidebar-collapsed)' : 'var(--sidebar-expanded)');
  }

  isLoggedIn() {
    return this.tokenService.isLoggedIn();
  }

  onClickMenu(item: Menu) {
    if (item.path) {
      this.router.navigate([item.path]);
    }
  }

  /**
   * Mục đang mở, để tô sáng trong cột dọc. Thiếu dấu "bạn đang ở đây" thì cả
   * cột chỉ là một danh sách chữ, không biết mình đứng đâu.
   *
   * Cắt bỏ phần query và fragment vì router.url mang theo cả hai.
   *
   * Khớp cả route con: /posts/12 và /posts/12/edit vẫn tô sáng mục "Danh sách
   * bài đăng". So sánh đúng bằng nhau thì vào trang chi tiết là cả cột tắt
   * sáng hết, trông như đang ở ngoài menu.
   *
   * Phải có dấu '/' khi so tiền tố, không thì '/post' cũng khớp '/posts'.
   */
  isActive(item: Menu): boolean {
    if (!item.path) {
      return false;
    }
    const url = this.router.url.split(/[?#]/)[0];
    return url === item.path || url.startsWith(item.path + '/');
  }


  onLogOut() {
    this.tokenService.clearToken();
    // Truoc day phai reload khi dang dung o /home vi dieu huong ve chinh no
    // thi Angular khong ve lai gi. Bo trang home roi, dang xuat luon la mot
    // lan chuyen trang that sang /login nen khong can nhanh reload nua.
    this.router.navigate(['/login']);
  }
}
