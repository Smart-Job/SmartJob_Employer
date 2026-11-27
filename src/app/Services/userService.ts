import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { API_URL } from '../app.constants';
import { ResponseBackend } from '../Models/response';
import {authHeaders, buildHeaders} from './apiHeader';
import { TokenService } from './tokenService';
import { User } from '../Models/user';

/** Phần data của login/refresh: token nằm ngoài, thông tin người dùng nằm trong `user`. */
interface AuthPayload {
  user?: Partial<User> | null;
  accessToken?: string;
  refreshToken?: string;
}

/**
 * Mẫu service cho dự án mới. Cách dùng trong component giữ nguyên như cũ:
 *   userService: UserService = new UserService(this.http);
 *
 * Copy khối hàm bên dưới để thêm API mới.
 */
export class UserService {
  constructor(private http: HttpClient) {
  }

  tokenService: TokenService = new TokenService();

  login(email: string, password: string): Observable<ResponseBackend> {
    const loginData = {
      email: email,
      password: password
    };
    return this.http.post<ResponseBackend>(API_URL + 'auth/employer/login', loginData, { headers: buildHeaders() })
      .pipe(tap(response => {
        if (response.success) {
          this.updateUserData(response.data);
        }
      }));
  }

  updateUserData(payload: unknown): void {
    const data = (payload ?? {}) as AuthPayload;
    const stored = this.tokenService.getUser();
    const info = (data.user ?? stored ?? {}) as User;
    const user: User = {
      id: info.id,
      email: info.email,
      fullName: info.fullName,
      role: info.role,
      roleNames: info.roleNames,
      permissions: info.permissions,
      active: info.active,
      emailVerified: info.emailVerified,
      accessToken: data.accessToken ?? stored?.accessToken ?? '',
      refreshToken: data.refreshToken ?? stored?.refreshToken ?? ''
    };
    localStorage.setItem('user', JSON.stringify(user));
  }

  refreshToken(): Observable<ResponseBackend> {
    const body = {
      refreshToken: this.tokenService.getUser()?.refreshToken ?? ''
    }
    return this.http.post<ResponseBackend>(API_URL + 'auth/refresh-token', body, { headers: buildHeaders() })
      .pipe(tap(response => {
        if (response.success) {
          this.updateUserData(response.data);
        }
      }));
  }

  /**
   * Báo backend thu hồi phiên hiện tại. Phải gọi KHI TOKEN CÒN TRONG MÁY: xoá
   * trước rồi gọi thì lệnh đi không kèm token, backend trả 401 và phiên vẫn
   * sống ở phía nó.
   *
   * Lệnh này không tự xoá gì ở máy — nơi gọi quyết định, vì dọn phiên phải xảy
   * ra kể cả khi lệnh hỏng.
   */
  logout(): Observable<ResponseBackend> {
    return this.http.post<ResponseBackend>(API_URL + 'auth/logout', {}, {headers: authHeaders()});
  }

  register(fullName: string, email: string, password: string, confirmPassword: string): Observable<ResponseBackend> {
    const registerData = {
      fullName: fullName,
      email: email,
      password: password,
      confirmPassword: confirmPassword
    };
    return this.http.post<ResponseBackend>(API_URL + 'auth/employer/register', registerData, { headers: buildHeaders() });
  }

  getCustomerInfo(): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(API_URL + 'user/info', { headers: authHeaders() });
  }

  editUser(name: string, address: string): Observable<ResponseBackend> {
    const changeUserData = {
      name: name,
      address: address
    };
    return this.http.put<ResponseBackend>(API_URL + 'user', changeUserData, { headers: authHeaders() });
  }

  /**
   * Đổi mật khẩu — POST auth/change-password.
   *
   * Ba thứ đều đã sai so với OpenAPI và đã sửa theo schema ChangePasswordRequest:
   * đường dẫn không phải 'user/change-password', phương thức là POST chứ không
   * phải PUT, và trường mật khẩu cũ tên là `currentPassword` chứ không phải
   * `oldPassword` — gửi sai tên thì backend đọc ra rỗng và báo sai mật khẩu.
   *
   * newPassword tối đa 50 ký tự.
   */
  changePassword(currentPassword: string, newPassword: string, confirmPassword: string): Observable<ResponseBackend> {
    const changePasswordData = {
      currentPassword: currentPassword,
      newPassword: newPassword,
      confirmPassword: confirmPassword
    };
    return this.http.post<ResponseBackend>(API_URL + 'auth/change-password', changePasswordData, { headers: authHeaders() });
  }

  getMe(): Observable<ResponseBackend> {
    return this.http.get<ResponseBackend>(API_URL + 'auth/employer/me', { headers: authHeaders() });
  }
}
