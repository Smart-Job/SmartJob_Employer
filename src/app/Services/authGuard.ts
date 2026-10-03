import {inject} from '@angular/core';
import {CanActivateFn, Router} from '@angular/router';

import {TokenService} from './tokenService';

/**
 * Chặn các màn hình bên trong ứng dụng khi chưa đăng nhập.
 *
 * Thiếu guard này thì mở thẳng /create-post hay /update-company-info vẫn vào
 * được, màn hình dựng lên rồi mới gọi API và ăn 401 hàng loạt — người dùng chỉ
 * thấy một trang trống với vài thông báo lỗi, không hiểu là do chưa đăng nhập.
 *
 * Dùng isLoggedIn() chứ không phải "access token còn hạn": access token hết
 * hạn mà refresh token còn thì vẫn cho vào, authInterceptor sẽ tự lấy token
 * mới ở lần gọi API đầu tiên.
 */
export const authGuard: CanActivateFn = () => {
  const router = inject(Router);
  const tokenService = new TokenService();

  if (tokenService.isLoggedIn()) {
    return true;
  }

  return router.parseUrl('/login');
};
