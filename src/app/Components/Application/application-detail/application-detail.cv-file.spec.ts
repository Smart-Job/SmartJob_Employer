// Đơn dùng CV tải lên hiện tệp gốc; hỏng hoặc đơn cũ thì về tờ HTML.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';
import {of} from 'rxjs';

import {API_URL} from '../../../app.config';
import {ApplicationDetailComponent} from './application-detail.component';

const FILE_URL = API_URL + 'employer/applications/31/resume/source-file';
const ok = (data: unknown) => ({success: true, statusCode: 200, message: '', data});
const file = (fileName: string) => ({id: 55, fileName, type: 'resume-source', filePath: FILE_URL, key: fileName});

describe('ApplicationDetailComponent — CV gốc', () => {

  let fixture: ComponentFixture<ApplicationDetailComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  function open(resume: unknown): void {
    fixture.detectChanges();
    http.expectOne(r => /employer\/applications\/31$/.test(r.url))
      .flush(ok({id: 31, status: 'REVIEWING', version: 1, fullName: 'A'}));
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/employer/applications/31/resume')).flush(ok(resume));
    fixture.detectChanges();
  }

  beforeEach(() => {
    spyOn(URL, 'createObjectURL').and.returnValue('blob:test');
    spyOn(URL, 'revokeObjectURL');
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
    el = fixture.nativeElement;
  });

  it('PDF: hiện tệp gốc, không dựng tờ HTML dù có html', () => {
    open({resumeSource: 'UPLOADED', sourceFile: file('cv.pdf'), html: '<p>x</p>'});
    http.expectOne(FILE_URL).flush(new Blob(['x']));
    fixture.detectChanges();
    expect(el.querySelector('.csf-frame')).not.toBeNull();
    expect(el.querySelector('iframe.sheet')).toBeNull();
    expect(el.textContent).not.toContain('appCvFile.fallback');
  });

  it('PDF trả 404: về tờ HTML, báo không mở được và không thử URL khác', () => {
    open({resumeSource: 'UPLOADED', sourceFile: file('cv.pdf'), html: '<p>x</p>'});
    http.expectOne(FILE_URL).flush(new Blob(), {status: 404, statusText: 'Not Found'});
    fixture.detectChanges();
    expect(el.querySelector('.csf-frame')).toBeNull();
    expect(el.querySelector('iframe.sheet')).not.toBeNull();
    expect(el.textContent).toContain('appCvFile.failed');
    expect(el.textContent).toContain('appCvFile.fallback');
    http.expectNone(r => r.url.includes('/files/'));
  });

  it('DOCX: có nút tải và vẫn có tờ HTML để đọc', () => {
    open({resumeSource: 'UPLOADED', sourceFile: file('cv.docx'), html: '<p>x</p>'});
    http.expectNone(FILE_URL);
    expect(el.textContent).toContain('cv.docx');
    expect(el.querySelector('iframe.sheet')).not.toBeNull();
    expect(el.textContent).toContain('appCvFile.fallback');
  });

  it('thiếu trường, BUILDER hoặc sourceFile null đều dựng HTML như cũ', () => {
    open({resumeSource: 'UPLOADED', sourceFile: null, html: '<p>x</p>'});
    expect(el.querySelector('app-cv-source-file')).toBeNull();
    expect(el.querySelector('iframe.sheet')).not.toBeNull();
    expect(el.textContent).not.toContain('appCvFile.fallback');
    expect(fixture.componentInstance.cvFile).toBeNull();
  });

  it('BUILDER có sourceFile lạc vẫn dựng HTML', () => {
    open({resumeSource: 'BUILDER', sourceFile: file('cv.pdf'), html: '<p>x</p>'});
    http.expectNone(FILE_URL);
    expect(el.querySelector('iframe.sheet')).not.toBeNull();
  });
});
