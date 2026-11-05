import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {TokenService} from '../../../Services/tokenService';
import {clearPlanCache, MenuComponent} from './menu.component';

describe('MenuComponent', () => {
  let component: MenuComponent;
  let fixture: ComponentFixture<MenuComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(MenuComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

// Chip gói ở chân menu. Nó nằm trên MỌI màn của app, nên luật quan trọng nhất
// không phải "hiện đúng tên gói" mà là "khu gói hỏng thì thanh menu vẫn đứng".
describe('MenuComponent — chip gói ở chân menu', () => {

  let fixture: ComponentFixture<MenuComponent>;
  let http: HttpTestingController;
  let host: HTMLElement;

  const OVERVIEW = {
    companyId: 7, planCode: 'SUPER_VIP', planName: 'Siêu VIP', free: false,
    badgeLabel: 'SUPER VIP', listingPriority: 2, postVisibleDays: 60, featuredDays: 7,
    posts: {limit: 20, used: 17, remaining: 3},
    featured: {limit: 5, used: 1, remaining: 4},
    interviewMinutes: {limit: 600, used: 60, remaining: 540}
  };

  function build(loggedIn: boolean): void {
    // Bản nhớ gói sống ở mức MODULE nên nó đi xuyên qua các bài kiểm: không
    // dọn thì bài sau thấy sẵn dữ liệu và không còn lệnh gọi nào để trả lời.
    clearPlanCache();
    spyOn(TokenService.prototype, 'isLoggedIn').and.returnValue(loggedIn);

    TestBed.configureTestingModule({
      imports: [MenuComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });

    fixture = TestBed.createComponent(MenuComponent);
    host = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  }

  /** Lệnh gọi lấy gói, hoặc null nếu component không gọi. */
  function overviewCall() {
    const found = http.match(request => request.url.endsWith('/employer/subscription'));
    return found.length ? found[0] : null;
  }

  it('đã đăng nhập và có gói: hiện tên gói, nhãn và số lượt còn lại', () => {
    build(true);
    overviewCall()!.flush({success: true, statusCode: 200, message: '', data: OVERVIEW});
    fixture.detectChanges();

    const chip = host.querySelector('.plan-chip')!;
    expect(chip).not.toBeNull();
    expect(chip.textContent).toContain('Siêu VIP');
    expect(chip.textContent).toContain('SUPER VIP');
    // Khoá dịch không nạp trong bài kiểm nên câu chữ là key; kiểm con số ở đây.
    expect(fixture.componentInstance.postsLeft).toBe(3);
  });

  it('gói không giới hạn lượt đăng: postsLeft là null', () => {
    build(true);
    overviewCall()!.flush({
      success: true, statusCode: 200, message: '',
      data: {...OVERVIEW, posts: {limit: null, used: 9, remaining: null}}
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.postsLeft).toBeNull();
    expect(host.querySelector('.plan-chip')).not.toBeNull();
  });

  it('lệnh gọi hỏng: KHÔNG có chip, và thanh menu vẫn dựng bình thường', () => {
    build(true);
    overviewCall()!.flush({}, {status: 500, statusText: 'Server Error'});
    fixture.detectChanges();

    expect(host.querySelector('.plan-chip')).toBeNull();
    expect(host.querySelectorAll('nav a, nav button').length).toBeGreaterThan(0);
  });

  it('chuyển màn lần nữa KHÔNG gọi lại API gói — máy chủ yếu, đừng hỏi lại', () => {
    build(true);
    overviewCall()!.flush({success: true, statusCode: 200, message: '', data: OVERVIEW});

    // Mỗi màn dựng một thanh menu mới. Đây là lần dựng thứ hai.
    const second = TestBed.createComponent(MenuComponent);
    second.detectChanges();

    expect(overviewCall()).withContext('gọi lại lần nữa').toBeNull();
    expect(second.componentInstance.plan?.planName).toBe('Siêu VIP');
  });

  it('chưa đăng nhập: không gọi API gói, không hiện chip', () => {
    build(false);

    expect(overviewCall()).toBeNull();
    expect(host.querySelector('.plan-chip')).toBeNull();
  });
});
