import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { API_URL } from '../app.config';
import { ResponseBackend } from '../Models/response';
import { buildHeaders } from './apiHeader';
import { TokenService } from './tokenService';
import { User } from '../Models/user';

/**
 * Mẫu service cho dự án mới. Cách dùng trong component giữ nguyên như cũ:
 *   userService: UserService = new UserService(this.http);
 *
 * Copy khối hàm bên dưới để thêm API mới.
 */
export class UserService {
  constructor(private http: HttpClient) {
  }

  apiUrl: string | undefined;
  idToken: string | undefined;
  tokenService: TokenService = new TokenService();

  login(email: string, password: string): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'auth/employer/login';
    const loginData = {
      email: email,
      password: password
    };
    return this.http.post<ResponseBackend>(this.apiUrl, loginData, { headers: buildHeaders() })
      .pipe(tap(response => {
        if (response.success) {
          this.updateUserData(response.data);
        }
      }));
  }

  updateUserData(data: any): void {
    const stored = this.tokenService.getUser();
    const info: any = data.user ?? stored ?? {};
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
    this.apiUrl = API_URL + 'auth/refresh-token';
    const body = {
      refreshToken: this.tokenService.getUser()?.refreshToken ?? ''
    }
    return this.http.post<ResponseBackend>(this.apiUrl, body, { headers: buildHeaders() })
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
    this.apiUrl = API_URL + 'auth/logout';
    this.idToken = this.tokenService.getToken();
    return this.http.post<ResponseBackend>(this.apiUrl, {}, {headers: buildHeaders(this.idToken)});
  }

  register(fullName: string, email: string, password: string, confirmPassword: string): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'auth/employer/register';
    const registerData = {
      fullName: fullName,
      email: email,
      password: password,
      confirmPassword: confirmPassword
    };
    return this.http.post<ResponseBackend>(this.apiUrl, registerData, { headers: buildHeaders() });
  }

  // registerEmployer(fullName: string, email: string, password: string, confirmPassword: string): Observable<ResponseBackend> {
  //   this.apiUrl = API_URL + 'auth/employer/register';
  //   const registerData = {
  //     fullName: fullName,
  //     email: email,
  //     password: password,
  //     confirmPassword: confirmPassword
  //   };
  //   return this.http.post<ResponseBackend>(this.apiUrl, registerData, {headers: buildHeaders()});
  // }

  getCustomerInfo(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'user/info';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, { headers: buildHeaders(this.idToken) });
  }

  editUser(name: string, address: string): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'user';
    this.idToken = this.tokenService.getToken();
    const changeUserData = {
      name: name,
      address: address
    };
    return this.http.put<ResponseBackend>(this.apiUrl, changeUserData, { headers: buildHeaders(this.idToken) });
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
    this.apiUrl = API_URL + 'auth/change-password';
    this.idToken = this.tokenService.getToken();
    const changePasswordData = {
      currentPassword: currentPassword,
      newPassword: newPassword,
      confirmPassword: confirmPassword
    };
    return this.http.post<ResponseBackend>(this.apiUrl, changePasswordData, { headers: buildHeaders(this.idToken) });
  }

  getMe(): Observable<ResponseBackend> {
    this.apiUrl = API_URL + 'auth/employer/me';
    this.idToken = this.tokenService.getToken();
    return this.http.get<ResponseBackend>(this.apiUrl, { headers: buildHeaders(this.idToken) });
  }
}
