// Giữ phiên đăng nhập sống:
//   - Trước khi gửi: access token đã hết hạn thì đổi token mới rồi mới gửi.
//   - Sau khi gửi:   lỡ vẫn ăn 401 thì đổi token rồi gửi lại request cũ.
//   - Hết đường:     xoá phiên, báo một câu rồi đá về màn đăng nhập.

import {HttpClient, HttpErrorResponse, HttpInterceptorFn} from '@angular/common/http';
import {inject, Injector} from '@angular/core';
import {Router} from '@angular/router';
import {TranslateService} from '@ngx-translate/core';
import {catchError, finalize, map, Observable, shareReplay, switchMap, throwError} from 'rxjs';
import {ChatService} from './chatService';
import {ToastService} from './toastService';
import {TokenService} from './tokenService';
import {UserService} from './userService';

let refreshInFlight: Observable<string> | null = null;
let redirecting = false;

// Phai ghi DUNG duong dan day du. Khop bang includes() nen chuoi o day va URL
// that phai khop nhau tung chu: 'auth/register' KHONG khop 'auth/employer/register',
// va khi lech thi request dang ky lot qua interceptor, 401 do sai mat khau lai
// bi hieu thanh het han va di goi refresh.
//
// 'assets/' phai co mat: file dich cung di qua HttpClient, ma no duoc tai ngay
// trong luc TranslateService con dang khoi tao. Neu request do lot vao day thi
// injector.get(TranslateService) ben duoi doi lai chinh cai chua dung xong, DI
// bao vong lap, va toan bo giao dien hien ra dang key.
// 'auth/logout' phải có mặt: đăng xuất với token đã hết hạn thì backend trả
// 401, và bộ bắt lỗi bên dưới sẽ đi làm mới token rồi đá về màn đăng nhập kèm
// lời than "phiên đã hết hạn" — giữa lúc người dùng đang chủ động thoát ra.
const SKIP_URLS = ['assets/', 'auth/refresh-token', 'auth/employer/login', 'auth/employer/register',
  'auth/logout'];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (SKIP_URLS.some(url => req.url.includes(url))) {
    return next(req);
  }

  const http = inject(HttpClient);
  const router = inject(Router);
  const toast = inject(ToastService);
  // Lấy TranslateService qua Injector, chỉ khi thật sự cần đến câu thông báo.
  // Đòi thẳng bằng inject() ở đây là buộc nó phải dựng xong trước mọi request.
  const injector = inject(Injector);
  const tokenService = new TokenService();

  // Nhiều request 401 cùng lúc thì chỉ được báo và chuyển trang một lần, không
  // thì người dùng ăn một chồng thông báo giống nhau.
  const goToLogin = (message?: string): void => {
    tokenService.clearToken();
    // Phiên chết hẳn: đóng luôn kết nối chat, không để socket của phiên cũ
    // tiếp tục nối lại. Lấy lười qua Injector vì ChatService cần HttpClient.
    injector.get(ChatService).stop();
    if (redirecting) {
      return;
    }
    redirecting = true;
    const translate = injector.get(TranslateService);
    toast.warning(message || translate.instant('common.sessionExpired'));
    router.navigate(['/login']).then(() => {
      redirecting = false;
    });
  };

  // Các service tự gắn Authorization lúc tạo request. Sau khi đổi token thì
  // header cũ đó đã lạc hậu, phải ghi đè bằng token vừa lấy được.
  const sendWith = (accessToken: string) =>
    next(req.clone({setHeaders: {Authorization: `Bearer ${accessToken}`}}));

  const user = tokenService.getUser();

  // ---- Đường chủ động: biết trước là token chết thì đừng gửi đi cho phí ----
  // Chưa đăng nhập thì bỏ qua khúc này: trang khách vãng lai vẫn gọi được API.
  if (user?.accessToken && tokenService.isTokenExpired(user.accessToken)) {
    // Refresh token cũng hết hạn nốt thì không còn gì để đổi, khỏi gọi mạng.
    if (!user.refreshToken || tokenService.isTokenExpired(user.refreshToken)) {
      goToLogin();
      return throwError(() => new HttpErrorResponse({
        status: 401,
        statusText: 'Unauthorized',
        url: req.url,
        error: {message: 'SESSION_EXPIRED', success: false}
      }));
    }

    return refreshAccessToken(http).pipe(
      switchMap(accessToken => sendWith(accessToken)),
      catchError(error => {
        goToLogin();
        return throwError(() => error);
      })
    );
  }

  // ---- Đường bị động: token nhìn còn hạn nhưng server vẫn chối ----
  // Vẫn phải giữ nhánh này: đồng hồ máy người dùng có thể lệch, token có thể bị
  // backend thu hồi sớm, hoặc JWT không có claim exp nên đoán trước không được.
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401) {
        return throwError(() => error);
      }

      // Chưa từng đăng nhập thì để nguyên lỗi cho màn hình tự xử lý, đá về
      // login ở đây là khách vãng lai không vào nổi trang công khai.
      const current = tokenService.getUser();
      if (!current) {
        return throwError(() => error);
      }

      if (!current.refreshToken) {
        goToLogin(error.error?.message);
        return throwError(() => error);
      }

      return refreshAccessToken(http).pipe(
        switchMap(accessToken => sendWith(accessToken)),
        catchError(refreshError => {
          goToLogin();
          return throwError(() => refreshError);
        })
      );
    })
  );
};

/**
 * Đổi access token mới. Nhiều request cùng phát hiện token chết thì chỉ một
 * lời gọi refresh thật sự được bắn đi, số còn lại chờ chung kết quả đó.
 */
export function refreshAccessToken(http: HttpClient): Observable<string> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  const userService = new UserService(http);

  refreshInFlight = userService.refreshToken().pipe(
    map(response => {
      const accessToken = response.success ? (response.data as {accessToken?: string} | null)?.accessToken : null;
      if (!accessToken) {
        // Backend trả 200 nhưng không kèm token thì vẫn coi là phiên chết.
        throw new Error('SESSION_EXPIRED');
      }
      return accessToken as string;
    }),
    finalize(() => {
      refreshInFlight = null;
    }),
    shareReplay({bufferSize: 1, refCount: false})
  );

  return refreshInFlight;
}
