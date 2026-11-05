import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {UpdateCompanyInfoComponent} from './update-company-info.component';

describe('UpdateCompanyInfoComponent', () => {
  let component: UpdateCompanyInfoComponent;
  let fixture: ComponentFixture<UpdateCompanyInfoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      // Màn này cần cả ba thứ: nó gọi API, điều hướng sau khi lưu, và dịch
      // mọi nhãn. Thiếu TranslateModule là component không dựng nổi —
      // NullInjectorError cho TranslateService.
      imports: [UpdateCompanyInfoComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    fixture = TestBed.createComponent(UpdateCompanyInfoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
