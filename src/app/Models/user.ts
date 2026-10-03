export interface User {
  id: number;
  email: string;
  fullName: string;
  role: string;
  roleNames: string[];
  permissions: string[];
  active: boolean;
  emailVerified: boolean;
  accessToken: string;
  refreshToken: string;
}

/** Hồ sơ trả về từ auth/employer/me — giống User nhưng không kèm token. */
export type Profile = Omit<User, 'accessToken' | 'refreshToken'>;
