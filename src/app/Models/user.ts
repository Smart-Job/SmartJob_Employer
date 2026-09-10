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
