// Hộp thư thông báo của cả ứng dụng: một bản duy nhất, sống ngoài mọi màn.
//
// PHẢI LÀ SINGLETON như ToastService, không phải lớp tự new như các service
// khác: nó giữ một kết nối realtime và một danh sách mà nhiều chỗ cùng đọc
// (chuông trên thanh đầu trang, huy hiệu số chưa đọc). Mỗi màn tự new một bản
// là mỗi màn mở thêm một kết nối, mà backend chỉ cho mỗi người năm kết nối.
//
// HAI ĐƯỜNG, MỘT SỰ THẬT. Backend luôn lưu thông báo vào hộp thư, nên danh
// sách lấy bằng lệnh search mới là nguồn đầy đủ; dòng SSE chỉ là đường đi
// nhanh để không phải hỏi lại liên tục. Mất kết nối thì chỉ chậm, không mất.
//
// VÒNG ĐỜI KẾT NỐI, theo tài liệu backend:
//   - Server tự đóng sau 30 phút. EventSource tự nối lại, nhưng bằng token cũ
//     trong địa chỉ — mà access token chỉ sống 15 phút, nên lần nối lại đó ăn
//     401 và kết nối chết thật. Đó là lý do phải tự lo chuyện làm mới token.
//   - Server gửi comment ": ping" mỗi 25 giây; EventSource bỏ qua comment nên
//     ở đây không thấy gì cả, đúng như mong muốn.

import {HttpClient} from '@angular/common/http';
import {Injectable, NgZone, signal} from '@angular/core';
import {Router} from '@angular/router';
import {TranslateService} from '@ngx-translate/core';
import {NotificationItem, NotificationTargetType} from '../Models/notification';
import {PageEnvelope} from '../Models/application';
import {ResponseBackend} from '../Models/response';
import {NotificationService} from './notificationService';
import {ToastService} from './toastService';
import {TokenService} from './tokenService';
import {UserService} from './userService';

/** Số thông báo lấy mỗi lần. Bảng chuông hiện vài mục, không phải cả hộp thư. */
const PAGE_SIZE = 10;

/** Chờ 3 giây rồi nối lại, mỗi lần hỏng thì gấp đôi, trần một phút. */
const RETRY_BASE_MS = 3000;
const RETRY_MAX_MS = 60000;

/**
 * Bấm vào thông báo thì đi đâu. Dùng targetType + targetId chứ không dùng
 * trường link: link là địa chỉ tuyệt đối dùng chung với email, trỏ sang tên
 * miền của web ứng viên hoặc web nhà tuyển dụng, nên đi bằng nó là nạp lại cả
 * trang thay vì chuyển màn trong ứng dụng.
 *
 * Bảng này là chỗ DUY NHẤT khác nhau giữa web nhà tuyển dụng và web ứng viên.
 * Loại không có mặt ở đây thì chỉ đánh dấu đã đọc, không đi đâu.
 */
const ROUTES: Partial<Record<NotificationTargetType, {path: string; byId: boolean}>> = {
  APPLICATION: {path: '/applications', byId: true},
  INTERVIEW: {path: '/interviews', byId: true},
  POST: {path: '/posts', byId: true},
  // Web này chỉ có MỘT màn gói dịch vụ, không có màn cho từng gói: mọi thông
  // báo về gói đều dẫn về đó, kể cả CALL_MINUTES_SHORTFALL vốn không có mã.
  SUBSCRIPTION: {path: '/subscription', byId: false}
};

@Injectable({providedIn: 'root'})
export class NotificationHub {

  /** Danh sách đang hiện, mới nhất trước. */
  readonly items = signal<NotificationItem[]>([]);

  /**
   * Bộ lọc của hộp thư: chỉ chưa đọc, và/hoặc một loại đối tượng. Giữ ở hub
   * chứ không ở chuông vì danh sách cũng nằm ở đây — chuông dựng lại mỗi lần
   * chuyển màn, giữ ở đó là đổi trang xong bộ lọc tự mất mà danh sách thì không.
   * Số chưa đọc trên huy hiệu KHÔNG đổi theo bộ lọc: nó luôn là tổng.
   */
  readonly unreadOnly = signal<boolean>(false);
  readonly targetType = signal<NotificationTargetType | null>(null);
  readonly unreadCount = signal<number>(0);
  readonly loading = signal<boolean>(false);
  /** Đã lấy tới trang cuối: thôi hiện nút xem thêm. */
  readonly done = signal<boolean>(false);
  /** Dòng realtime đang nối hay không; chỉ để nói thật với người dùng. */
  readonly live = signal<boolean>(false);

  /**
   * Thông báo vừa tới qua SSE, để màn đang mở tự làm mới thứ nó đang hiện.
   *
   * Vì sao không đọc items(): mảng đó còn đổi vì những việc khác (lấy thêm
   * trang, đánh dấu đã đọc, xoá một mục), nên một màn theo dõi nó sẽ gọi lại
   * API ở cả những lần chẳng có tin gì mới. Signal này CHỈ đổi khi có event
   * `notification` thật sự tới.
   */
  readonly incoming = signal<NotificationItem | null>(null);

  private source: EventSource | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private tries: number = 0;
  private page: number = 0;
  /** Đã lấy danh sách lần nào chưa, để mở chuông lần hai không hỏi lại. */
  private asked: boolean = false;

  constructor(private http: HttpClient,
              private router: Router,
              private zone: NgZone,
              private toast: ToastService,
              private translate: TranslateService) {
  }

  notificationService: NotificationService = new NotificationService(this.http);
  userService: UserService = new UserService(this.http);
  tokenService: TokenService = new TokenService();

  /**
   * Bật hộp thư. Gọi bao nhiêu lần cũng được: lần thứ hai trở đi không mở thêm
   * kết nối nào — chuông nằm trong thanh menu, mà thanh menu được dựng lại ở
   * mỗi lần chuyển màn.
   */
  start(): void {
    if (!this.tokenService.isLoggedIn()) {
      return;
    }
    if (!this.asked) {
      this.asked = true;
      this.reload();
    }
    this.connect();
  }

  /** Đăng xuất. Đóng kết nối và quên sạch: người sau không được thấy gì. */
  stop(): void {
    this.close();
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.items.set([]);
    this.unreadCount.set(0);
    this.done.set(false);
    this.unreadOnly.set(false);
    this.targetType.set(null);
    this.page = 0;
    this.tries = 0;
    this.asked = false;
  }

  // ---------- Hộp thư ----------

  reload(): void {
    this.page = 0;
    this.load(true);
  }

  /** Đổi bộ lọc thì lấy lại từ trang đầu — trang đang xem thuộc về bộ lọc cũ. */
  setFilter(unreadOnly: boolean, targetType: NotificationTargetType | null): void {
    if (unreadOnly === this.unreadOnly() && targetType === this.targetType()) {
      return;
    }
    this.unreadOnly.set(unreadOnly);
    this.targetType.set(targetType);
    this.reload();
  }

  /** Thông báo này có lọt qua bộ lọc đang chọn không. */
  private matches(item: NotificationItem): boolean {
    const type = this.targetType();
    return (!this.unreadOnly() || !item.read) && (!type || item.targetType === type);
  }

  /** Xem thêm một trang nữa, nối vào đuôi danh sách. */
  more(): void {
    if (this.loading() || this.done()) {
      return;
    }
    this.page++;
    this.load(false);
  }

  private load(fresh: boolean): void {
    this.loading.set(true);
    // Chụp bộ lọc lúc gửi: đổi bộ lọc khi lệnh này còn đang chạy thì kết quả
    // của nó thuộc bộ lọc cũ, không được nối vào danh sách mới.
    const unreadOnly = this.unreadOnly();
    const targetType = this.targetType();
    this.notificationService.search(this.page, PAGE_SIZE, unreadOnly, targetType).subscribe({
      next: (response: ResponseBackend) => {
        if (unreadOnly !== this.unreadOnly() || targetType !== this.targetType()) {
          return;
        }
        this.loading.set(false);
        const page = response.data as Partial<PageEnvelope<NotificationItem>> | null;
        const rows = page?.items ?? [];
        this.items.update(list => (fresh ? rows : [...list, ...rows]));
        this.done.set(page?.last !== false);
        // Chỉ đếm lại ở lần lấy đầu: trang thứ hai không làm số chưa đọc đổi,
        // mà mỗi lần đếm là thêm một lượt gọi.
        if (fresh) {
          this.countUnread();
        }
      },
      error: () => {
        if (unreadOnly !== this.unreadOnly() || targetType !== this.targetType()) {
          return;
        }
        this.loading.set(false);
        // Hỏng ở trang sau thì lùi lại, để bấm xem thêm lần nữa không nhảy
        // mất một trang.
        if (!fresh && this.page > 0) {
          this.page--;
        }
      }
    });
  }

  /**
   * Số chưa đọc hỏi riêng chứ không đếm trong danh sách: danh sách chỉ có mười
   * mục đầu, còn huy hiệu phải nói đúng tổng số.
   */
  private countUnread(): void {
    this.notificationService.getUnreadCount().subscribe({
      next: (response: ResponseBackend) => {
        const count = (response.data as {unreadCount?: unknown} | null)?.unreadCount;
        if (typeof count === 'number') {
          this.unreadCount.set(count);
        }
      },
      error: () => {
      }
    });
  }

  /**
   * Bấm vào một thông báo: đánh dấu đã đọc rồi đi tới chỗ nó nói.
   *
   * Đánh dấu ngay trên màn trước khi backend trả lời, vì người dùng vừa đọc nó
   * thật — chờ một vòng mạng mới đổi màu là một cái nhấp nháy vô ích. Lệnh
   * hỏng thì trả lại nguyên trạng, không ỉm đi.
   */
  open(item: NotificationItem): void {
    if (!item.read) {
      this.setRead(item.id, true);
      this.unreadCount.update(count => Math.max(0, count - 1));
      this.notificationService.markRead(item.id).subscribe({
        next: () => {
        },
        error: () => {
          this.setRead(item.id, false);
          this.unreadCount.update(count => count + 1);
        }
      });
    }

    const target = ROUTES[item.targetType];
    if (!target) {
      return;
    }
    // byId: false là màn chỉ có một bản, như màn gói dịch vụ — nó không nhận
    // mã, mà gắn mã vào thì thành một đường dẫn không tồn tại.
    if (!target.byId) {
      this.router.navigate([target.path]);
      return;
    }
    if (item.targetId) {
      this.router.navigate([target.path, item.targetId]);
    }
  }

  readAll(): void {
    if (!this.unreadCount()) {
      return;
    }
    const before = this.items();
    const beforeCount = this.unreadCount();
    // Đang lọc "chưa đọc" thì đọc hết là danh sách rỗng, đừng để lại những mục
    // vừa thành đã đọc trong một danh sách tên là "chưa đọc".
    this.items.update(list => this.unreadOnly() ? [] : list.map(row => (row.read ? row : {...row, read: true})));
    this.unreadCount.set(0);
    this.notificationService.markAllRead().subscribe({
      next: () => {
      },
      error: () => {
        this.items.set(before);
        this.unreadCount.set(beforeCount);
        this.toast.error(this.translate.instant('common.systemError'));
      }
    });
  }

  remove(item: NotificationItem): void {
    const before = this.items();
    const beforeCount = this.unreadCount();
    this.items.update(list => list.filter(row => row.id !== item.id));
    if (!item.read) {
      this.unreadCount.update(count => Math.max(0, count - 1));
    }
    this.notificationService.remove(item.id).subscribe({
      next: () => {
      },
      error: () => {
        this.items.set(before);
        this.unreadCount.set(beforeCount);
        this.toast.error(this.translate.instant('common.systemError'));
      }
    });
  }

  private setRead(id: number, read: boolean): void {
    this.items.update(list => list.map(row => (row.id === id ? {...row, read: read} : row)));
  }

  // ---------- Dòng realtime ----------

  private connect(): void {
    if (this.source) {
      return;
    }
    const token = this.tokenService.getToken();
    if (!token) {
      return;
    }

    const source = new EventSource(this.notificationService.streamUrl(token));
    this.source = source;

    source.addEventListener('connected', event => this.onData(event, false));
    source.addEventListener('unread-count', event => this.onData(event, false));
    source.addEventListener('notification', event => this.onData(event, true));

    source.onopen = () => this.zone.run(() => {
      this.tries = 0;
      this.live.set(true);
    });

    source.onerror = () => this.zone.run(() => {
      this.live.set(false);
      // CONNECTING nghĩa là EventSource đang tự nối lại — mạng chập, hoặc
      // server vừa đóng stream sau 30 phút. Để nó tự làm, đừng chen vào.
      if (source.readyState !== EventSource.CLOSED) {
        return;
      }
      // CLOSED là trình duyệt đã bỏ hẳn: hoặc server trả mã lỗi (401 vì token
      // trong địa chỉ đã hết hạn), hoặc địa chỉ không tới được.
      this.close();
      this.recover();
    });
  }

  private close(): void {
    if (this.source) {
      this.source.close();
      this.source = null;
    }
    this.live.set(false);
  }

  /**
   * Kết nối chết hẳn. Token hết hạn là nguyên nhân thường gặp nhất và chữa
   * được, nên làm mới rồi nối lại ngay; còn lại thì chờ một lát rồi thử.
   *
   * Làm mới mà cũng hỏng thì DỪNG, không thử nữa: lúc đó phiên đã chết thật,
   * và một vòng thử lại vô tận chỉ nã vào server đang có vấn đề.
   */
  private recover(): void {
    const user = this.tokenService.getUser();
    if (!user) {
      return;
    }

    if (this.tokenService.isTokenExpired(user.accessToken) && user.refreshToken) {
      this.userService.refreshToken().subscribe({
        next: () => this.connect(),
        error: () => this.stop()
      });
      return;
    }
    this.retry();
  }

  private retry(): void {
    if (this.retryTimer) {
      return;
    }
    const wait = Math.min(RETRY_BASE_MS * Math.pow(2, this.tries), RETRY_MAX_MS);
    this.tries++;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.tokenService.isLoggedIn()) {
        this.connect();
      }
    }, wait);
  }

  /**
   * Một event SSE vừa tới.
   *
   * Bọc trong zone.run vì EventSource không chắc được zone.js vá: không bọc
   * thì signal đổi mà màn hình không vẽ lại cho tới lần người dùng bấm gì đó.
   */
  private onData(event: Event, hasItem: boolean): void {
    this.zone.run(() => {
      const raw = (event as MessageEvent).data;
      if (!raw) {
        return;
      }
      let data: {notification?: NotificationItem; unreadCount?: number};
      try {
        data = JSON.parse(raw);
      } catch {
        return;
      }

      if (typeof data.unreadCount === 'number') {
        this.unreadCount.set(data.unreadCount);
      }
      if (!hasItem || !data.notification) {
        return;
      }

      const fresh = data.notification;
      // Chèn lên đầu, nhưng chống trùng: lệnh search vừa chạy có thể đã mang
      // về đúng mục này rồi. Không khớp bộ lọc đang chọn thì không chèn — vẫn
      // báo toast và vẫn đếm vào huy hiệu, chỉ là không thuộc danh sách này.
      if (this.matches(fresh)) {
        this.items.update(list => [fresh, ...list.filter(row => row.id !== fresh.id)]);
      }
      this.toast.info(fresh.title, fresh.content ? [fresh.content] : []);
      // Đặt sau cùng: màn đang mở nghe signal này rồi gọi lại API chi tiết.
      this.incoming.set(fresh);
    });
  }
}
