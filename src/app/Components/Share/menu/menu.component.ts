import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, OnDestroy, OnInit} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';
import {Menu} from '../../../Models/menu';
import {ResponseBackend} from '../../../Models/response';
import {SubscriptionOverview} from '../../../Models/subscription';
import {ChatService} from '../../../Services/chatService';
import {NotificationHub} from '../../../Services/notificationHub';
import {SubscriptionService} from '../../../Services/subscriptionService';
import {TokenService} from '../../../Services/tokenService';
import {UserService} from '../../../Services/userService';
import {LanguageSwitcherComponent} from '../language-switcher/language-switcher.component';
import {MascotComponent} from '../mascot/mascot.component';
import {NotificationBellComponent} from '../notification-bell/notification-bell.component';


/**
 * Thanh menu dùng chung, đặt ở đầu mỗi trang:
 *   <app-menu></app-menu>
 *
 * Menu fix cứng tại đây, không gọi API nữa.
 */
/**
 * Gói đang dùng, nhớ tạm ở mức MODULE (không phải mức component): mỗi màn dựng
 * một thanh menu mới, nhớ trong component thì chẳng nhớ được gì.
 *
 * 60 giây là đủ để một phiên bấm qua lại không gọi lại lần nào, mà mua gói
 * xong thì chỉ chậm nhất một phút là thấy — và trang gói vẫn luôn đọc số mới.
 */
let planCache: {plan: SubscriptionOverview | null; at: number} | null = null;
const PLAN_CACHE_MS = 60_000;

/** Mua gói xong thì bỏ bản nhớ, để chip đổi ngay chứ không đợi hết hạn nhớ. */
export function clearPlanCache(): void {
  planCache = null;
}

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule, LanguageSwitcherComponent,
    MascotComponent, NotificationBellComponent],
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
      labelKey: 'menu.dashboard',
      path: '/dashboard',
      icon: 'M3.5 3.5h5.5v6.5H3.5ZM11 3.5h5.5v3.5H11ZM11 9h5.5v7.5H11ZM3.5 12H9v4.5H3.5Z'
    },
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
      labelKey: 'menu.messages',
      path: '/messages',
      badge: 'chat',
      // Bong bóng hội thoại.
      icon: 'M4.5 3.5h11A1.5 1.5 0 0 1 17 5v7.5a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3h-1A1.5 1.5 0 0 1 3 12.5V5'
        + 'a1.5 1.5 0 0 1 1.5-1.5ZM6.5 7.5h7M6.5 10.5h4.5'
    },
    {
      labelKey: 'menu.billing',
      path: '',
      // Thẻ ngân hàng với một vạch từ.
      icon: 'M3 5.5h14A1.5 1.5 0 0 1 18.5 7v6A1.5 1.5 0 0 1 17 14.5H3A1.5 1.5 0 0 1 1.5 13V7A1.5 1.5 0 0 1 3 5.5Z'
        + 'M1.5 9h17M4.5 12h3',
      children: [
        {
          labelKey: 'menu.subscription',
          path: '/subscription',
          // Ngôi sao: gói dịch vụ, không phải hoá đơn.
          icon: 'M10 2.5l2.3 4.7 5.2.8-3.75 3.65.9 5.15L10 14.35 5.35 16.8l.9-5.15L2.5 8l5.2-.8Z'
        },
        {
          labelKey: 'menu.payments',
          path: '/payments',
          icon: 'M5.5 2.5h9A1.5 1.5 0 0 1 16 4v13l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5V4a1.5 1.5 0 0 1 1.5-1.5Z'
            + 'M7.5 6.5h5M7.5 9.5h5'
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

  constructor(private router: Router, private http: HttpClient, private hub: NotificationHub,
              public chat: ChatService) {
  }

  userService: UserService = new UserService(this.http);

  /** Đang thoát ra: chặn bấm lần hai trong lúc chờ backend thu hồi phiên. */
  loggingOut: boolean = false;

  subscriptionService: SubscriptionService = new SubscriptionService(this.http);

  /**
   * Gói doanh nghiệp đang dùng. null khi chưa tải xong, chưa đăng nhập, hoặc
   * lệnh gọi hỏng — và lúc đó chân menu KHÔNG hiện gì. Thanh menu phải dựng
   * được kể cả khi khu gói chết; đây là thông tin phụ, không phải thứ chặn
   * đường đi của người dùng.
   */
  plan: SubscriptionOverview | null = null;

  ngOnInit(): void {
    this.applyWidth();
    this.loadPlan();
    // Idempotent: không mở thêm socket; chỉ bắt chuyện vừa đăng nhập / đổi tài khoản.
    this.chat.start();
  }

  /**
   * Lấy gói hiện tại. Nuốt lỗi có chủ ý: hỏng thì chân menu trống, không hiện
   * thông báo đỏ — người dùng đang đi tới một màn khác, không hỏi về gói.
   */
  private loadPlan(): void {
    if (!this.loggedIn) {
      return;
    }

    // Mỗi màn dựng một thanh menu mới, nên không nhớ tạm thì CHUYỂN MÀN NÀO
    // cũng là một lệnh gọi nữa. Máy chủ yếu thì đó là khoản phí vô ích: tên
    // gói và hạn mức không đổi giữa hai lần bấm.
    if (planCache && Date.now() - planCache.at < PLAN_CACHE_MS) {
      this.plan = planCache.plan;
      return;
    }

    this.subscriptionService.getOverview().subscribe({
      next: (response: ResponseBackend) => {
        this.plan = response.success && response.data
          ? response.data as SubscriptionOverview
          : null;
        planCache = {plan: this.plan, at: Date.now()};
      },
      error: () => {
        this.plan = null;
      }
    });
  }

  /** Số lượt đăng còn lại, hoặc null khi gói không giới hạn. */
  get postsLeft(): number | null {
    const quota = this.plan?.posts;
    if (!quota || quota.limit == null) {
      return null;
    }
    return quota.remaining ?? 0;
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

  /**
   * Đã đăng nhập hay chưa — tính MỘT LẦN, không hỏi lại mỗi vòng vẽ.
   *
   * Hỏi lại thì mỗi lần là một lượt đọc localStorage, một JSON.parse cho đối
   * tượng người dùng và tới hai lượt giải mã JWT. Template hỏi vài lần, thanh
   * menu nằm trên mọi màn, và Angular chạy lại biểu thức template ở mỗi vòng
   * change detection — cộng lại thành một khoản phí thường trực cho một câu
   * trả lời không đổi.
   *
   * Thanh menu được dựng lại ở mỗi lần chuyển màn nên giá trị luôn kịp thời;
   * lúc đăng xuất thì tự tay hạ xuống false.
   */
  loggedIn: boolean = this.tokenService.isLoggedIn();

  isLoggedIn(): boolean {
    return this.loggedIn;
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


  /**
   * Thoát ra. Gọi backend TRƯỚC khi xoá token, vì lệnh thu hồi phiên cần chính
   * token đó; xoá trước thì lệnh đi tay không và phiên vẫn sống ở phía server.
   *
   * Lệnh hỏng cũng vẫn dọn sạch ở máy: không bao giờ được giữ người dùng lại
   * trong trạng thái đang-đăng-nhập chỉ vì mạng rớt.
   */
  onLogOut() {
    if (this.loggingOut) {
      return;
    }
    this.loggingOut = true;
    this.userService.logout().subscribe({
      next: () => this.finishLogOut(),
      error: () => this.finishLogOut()
    });
  }

  private finishLogOut(): void {
    this.tokenService.clearToken();
    this.loggedIn = false;
    // Người khác đăng nhập trên cùng máy không được thấy gói của người trước.
    clearPlanCache();
    // Hub là singleton providedIn: 'root' nên nó SỐNG QUA lần chuyển trang này:
    // không tự bảo nó thôi thì kết nối realtime và hộp thư của người vừa thoát
    // còn nguyên cho người kế tiếp.
    this.hub.stop();
    // Chat cũng là singleton: đóng socket và quên hộp thư của người vừa thoát.
    this.chat.stop();
    // Truoc day phai reload khi dang dung o /home vi dieu huong ve chinh no
    // thi Angular khong ve lai gi. Bo trang home roi, dang xuat luon la mot
    // lan chuyen trang that sang /login nen khong can nhanh reload nua.
    this.router.navigate(['/login']);
  }
}
