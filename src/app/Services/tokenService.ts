import {User} from '../Models/user';

/**
 * Đọc/ghi phiên đăng nhập trong localStorage. Cả user lẫn token đều nằm trong
 * một key 'user' duy nhất, không còn key 'idToken' riêng.
 *
 *   tokenService: TokenService = new TokenService();
 *
 * Không lo chuyện token hết hạn ở đây — authInterceptor bắt 401 rồi tự refresh
 * và gọi lại request.
 */
export class TokenService {
  constructor() {
  }

  getUser(): User | null {
    const userData = localStorage.getItem('user')?.trim();
    if (!userData) {
      return null;
    }
    try {
      return JSON.parse(userData) as User;
    } catch {
      return null;
    }
  }

  getToken(): string {
    return this.getUser()?.accessToken ?? '';
  }

  clearToken(): void {
    localStorage.removeItem('user');
  }

  isLoggedIn(): boolean {
    const user = this.getUser();
    if (!user) {
      return false;
    }
    return !this.isTokenExpired(user.accessToken) || !this.isTokenExpired(user.refreshToken);
  }

  isTokenExpired(idToken: string): boolean {
    if (!idToken) {
      return true;
    }
    const payload = this.decodePayload(idToken);
    if (typeof payload?.exp !== 'number') {
      return false;
    }
    // Trừ hao 30 giây, tránh token còn hạn lúc gửi nhưng hết hạn lúc server nhận.
    return Date.now() >= (payload.exp - 30) * 1000;
  }

  /** Giải mã phần payload của JWT. Không kiểm tra chữ ký — việc đó của backend. */
  private decodePayload(idToken: string): {exp?: unknown} | null {
    const parts = idToken.split('.');
    if (parts.length !== 3) {
      return null;
    }
    try {
      let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      base64 += '='.repeat((4 - base64.length % 4) % 4);
      const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return null;
    }
  }
}
