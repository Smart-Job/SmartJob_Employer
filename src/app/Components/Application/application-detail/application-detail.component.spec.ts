// Chi tiết đơn khi AI đang chấm: hỏi lại chỉ được đổi khối đánh giá. `version` phải
// giữ nguyên, nếu không lần đổi trạng thái kế tiếp sẽ gửi số bản khác với thứ đang hiện.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, flush, tick} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';
import {of} from 'rxjs';

import {ApplicationDetailComponent} from './application-detail.component';

const POLL_MS = 10000;

function detail(version: number, aiAssessment: unknown) {
  return {
    success: true, statusCode: 200, message: '',
    data: {id: 31, status: 'REVIEWING', version, fullName: 'A', aiAssessment}
  };
}

describe('ApplicationDetailComponent — chờ đánh giá AI', () => {

  let fixture: ComponentFixture<ApplicationDetailComponent>;
  let http: HttpTestingController;

  const isDetail = (url: string) => /employer\/applications\/31$/.test(url);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ApplicationDetailComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({id: '31'})),
            snapshot: {paramMap: convertToParamMap({id: '31'}), queryParamMap: convertToParamMap({})}
          }
        }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ApplicationDetailComponent);
  });

  it('chỉ cập nhật đánh giá, giữ nguyên version, xong thì dừng', fakeAsync(() => {
    fixture.detectChanges();
    http.expectOne(request => isDetail(request.url)).flush(detail(4, {status: 'PENDING'}));

    tick(POLL_MS);
    http.expectOne(request => isDetail(request.url))
      .flush(detail(9, {status: 'COMPLETED', score: 82}));

    const app = fixture.componentInstance.app!;
    expect(app.aiAssessment?.score).toBe(82);
    expect(app.version).toBe(4);

    tick(POLL_MS * 3);
    http.expectNone(request => isDetail(request.url));
    fixture.destroy();
    flush();
    discardPeriodicTasks();
  }));

  it('rời màn thì dừng hỏi', fakeAsync(() => {
    fixture.detectChanges();
    http.expectOne(request => isDetail(request.url)).flush(detail(4, {status: 'PENDING'}));

    fixture.destroy();
    tick(POLL_MS * 3);
    http.expectNone(request => isDetail(request.url));
    flush();
    discardPeriodicTasks();
  }));
});
