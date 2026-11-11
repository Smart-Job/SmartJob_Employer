import {inject} from '@angular/core';
import {ActivatedRouteSnapshot, Router, Routes} from '@angular/router';

import {authGuard} from './Services/authGuard';

/**
 * Mọi màn hình đều nạp LƯỜI bằng loadComponent.
 *
 * Import thẳng component vào đây thì cả bảy màn hình nằm trong một gói duy
 * nhất: mở trang đăng nhập cũng phải tải kèm biểu mẫu tạo tin, màn chi tiết,
 * hồ sơ doanh nghiệp... Gói ban đầu đã vượt ngưỡng 500 kB vì chuyện đó. Tách ra
 * thì mỗi route là một tệp riêng, chỉ tải khi người dùng thật sự đi tới.
 *
 * Dùng được cách này vì toàn bộ component trong dự án là standalone — không
 * phải khai NgModule trung gian nào.
 */
/** /index.html?code=... (hoặc vnp_TxnRef) → /payment/result, còn lại → /dashboard. */
export function fromIndexHtml(route: ActivatedRouteSnapshot) {
  const router = inject(Router);
  const query = route.queryParams;
  if (query['code'] || query['vnp_TxnRef']) {
    return router.createUrlTree(['/payment/result'], {queryParams: query});
  }
  return router.createUrlTree(['/dashboard'], {queryParams: query});
}

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./Components/Auth/login/login.component')
      .then(m => m.LoginComponent)
  },
  {
    path: 'register',
    loadComponent: () => import('./Components/Auth/register/register.component')
      .then(m => m.RegisterComponent)
  },

  // Các màn dưới đây gọi API cần đăng nhập, phải có guard chặn trước.
  {
    path: 'dashboard',
    loadComponent: () => import('./Components/Dashboard/dashboard/dashboard.component')
      .then(m => m.DashboardComponent),
    canActivate: [authGuard]
  },
  {
    path: 'update-company-info',
    loadComponent: () => import('./Components/Company/update-company-info/update-company-info.component')
      .then(m => m.UpdateCompanyInfoComponent),
    canActivate: [authGuard]
  },
  {
    path: 'posts',
    loadComponent: () => import('./Components/Post/post-list/post-list.component')
      .then(m => m.PostListComponent),
    canActivate: [authGuard]
  },
  // Sửa bài dùng LẠI CreatePostComponent: trong OpenAPI của backend, body của
  // PUT giống body của POST từng trường một, nên hai chế độ dùng chung một form.
  // Route edit phải khai TRƯỚC 'posts/:id', nếu không ':id' ăn luôn khúc sau.
  {
    path: 'posts/:id/edit',
    loadComponent: () => import('./Components/Post/create-post/create-post.component')
      .then(m => m.CreatePostComponent),
    canActivate: [authGuard]
  },
  {
    path: 'posts/:id',
    loadComponent: () => import('./Components/Post/post-detail/post-detail.component')
      .then(m => m.PostDetailComponent),
    canActivate: [authGuard]
  },
  {
    path: 'applications',
    loadComponent: () => import('./Components/Application/application-list/application-list.component')
      .then(m => m.ApplicationListComponent),
    canActivate: [authGuard]
  },
  {
    path: 'applications/:id',
    loadComponent: () => import('./Components/Application/application-detail/application-detail.component')
      .then(m => m.ApplicationDetailComponent),
    canActivate: [authGuard]
  },
  {
    path: 'interviews',
    loadComponent: () => import('./Components/Interview/interview-list/interview-list.component')
      .then(m => m.InterviewListComponent),
    canActivate: [authGuard]
  },
  {
    path: 'interviews/:id',
    loadComponent: () => import('./Components/Interview/interview-detail/interview-detail.component')
      .then(m => m.InterviewDetailComponent),
    canActivate: [authGuard]
  },
  {
    path: 'create-post',
    loadComponent: () => import('./Components/Post/create-post/create-post.component')
      .then(m => m.CreatePostComponent),
    canActivate: [authGuard]
  },
  {
    path: 'subscription',
    loadComponent: () => import('./Components/Subscription/subscription/subscription.component')
      .then(m => m.SubscriptionComponent),
    canActivate: [authGuard]
  },
  // ĐƯỜNG DẪN CỐ ĐỊNH, không đổi được: backend ghim nó trong cấu hình
  // PAYMENT_RESULT_URL và VNPay chuyển trình duyệt khách về đúng đây sau khi
  // trả tiền. Đổi thành /payments/result là khách trả tiền xong rơi vào 404.
  //
  // Khai TRƯỚC 'payments' thì không cần, vì hai đường khác gốc hẳn nhau
  // ('payment' số ít), nhưng để cạnh nhau cho dễ thấy quan hệ.
  {
    path: 'payment/result',
    loadComponent: () => import('./Components/Payment/payment-result/payment-result.component')
      .then(m => m.PaymentResultComponent),
    canActivate: [authGuard]
  },
  {
    path: 'payments',
    loadComponent: () => import('./Components/Payment/payment-list/payment-list.component')
      .then(m => m.PaymentListComponent),
    canActivate: [authGuard]
  },
  // Tin nhắn với ứng viên. ?c=<conversationId> mở sẵn một hội thoại.
  {
    path: 'messages',
    loadComponent: () => import('./Components/Chat/messages/messages.component')
      .then(m => m.MessagesComponent),
    canActivate: [authGuard]
  },
  {
    path: 'profile',
    loadComponent: () => import('./Components/Profile/profile/profile.component')
      .then(m => m.ProfileComponent),
    canActivate: [authGuard]
  },

  // Chưa đăng nhập thì authGuard đưa về màn đăng nhập.
  {path: '', redirectTo: '/dashboard', pathMatch: 'full'},

  // Trình duyệt có thể về /index.html (cấu hình địa chỉ trả về của cổng thanh
  // toán, máy chủ tĩnh, bookmark cũ...). Không có route này thì Angular báo
  // NG04002 và để trang TRẮNG. Có mã đơn đi kèm thì đó là cú quay về từ VNPay:
  // giữ nguyên query, đưa sang màn kết quả thanh toán.
  {path: 'index.html', children: [], canActivate: [fromIndexHtml]},

  // Mọi địa chỉ lạ khác: về tổng quan thay vì một trang trắng.
  {path: '**', redirectTo: '/dashboard'},
];
