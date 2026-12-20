import {HttpClient, provideHttpClient, withInterceptors} from '@angular/common/http';
import {ApplicationConfig, importProvidersFrom, inject} from '@angular/core';
import {provideRouter, Router, ViewTransitionInfo, withViewTransitions} from '@angular/router';
import {TranslateLoader, TranslateModule} from '@ngx-translate/core';
import {TranslateHttpLoader} from '@ngx-translate/http-loader';

import {DEFAULT_LANGUAGE} from './app.constants';
import {routes} from './app.routes';
import {authInterceptor} from './Services/authInterceptor';

export function httpLoaderFactory(http: HttpClient): TranslateHttpLoader {
  return new TranslateHttpLoader(http, './assets/i18n/', '.json');
}

/**
 * Chỉ chuyển cảnh khi sang TRANG KHÁC.
 *
 * Đổi tab, đổi bộ lọc hay phân trang chỉ đổi ?query trên cùng một trang, nhưng
 * với router đó vẫn là một lần điều hướng. Để nguyên thì trình duyệt chụp lại
 * cả trang, kể cả menu, rồi chuyển mờ giữa hai ảnh — bấm tab nào cả màn cũng
 * nháy và rung. Cùng đường dẫn thì bỏ qua chuyển cảnh, nội dung đổi tại chỗ.
 */
function skipSamePageTransition({transition}: ViewTransitionInfo): void {
  const router = inject(Router);
  const target = router.getCurrentNavigation()?.finalUrl;
  if (target && router.isActive(target,
    {paths: 'exact', matrixParams: 'exact', queryParams: 'ignored', fragment: 'ignored'})) {
    transition.skipTransition();
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    // withViewTransitions: trinh duyet chup anh trang cu va trang moi roi tu noi
    // chuyen dong giua hai anh do, nen khong con nhat cat giua hai trang.
    provideRouter(routes, withViewTransitions({onViewTransitionCreated: skipSamePageTransition})),
    provideHttpClient(withInterceptors([authInterceptor])),
    importProvidersFrom(
      TranslateModule.forRoot({
        defaultLanguage: DEFAULT_LANGUAGE,
        loader: {
          provide: TranslateLoader,
          useFactory: httpLoaderFactory,
          deps: [HttpClient],
        },
      }),
    ),
  ],
};
