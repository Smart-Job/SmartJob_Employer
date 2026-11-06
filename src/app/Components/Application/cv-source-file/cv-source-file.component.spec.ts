import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {SimpleChange} from '@angular/core';
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {TranslateModule} from '@ngx-translate/core';

import {API_URL} from '../../../app.config';
import {ResumeSourceFile} from '../../../Models/application';
import {TokenService} from '../../../Services/tokenService';
import {CvSourceFileComponent} from './cv-source-file.component';

const FILE_URL = API_URL + 'employer/applications/31/resume/source-file';
const API_ORIGIN = new URL(API_URL).origin;

function source(fileName: string, filePath = FILE_URL): ResumeSourceFile {
  return {id: 55, filePath, type: 'resume-source', fileName, key: 'resume-source/' + fileName};
}

describe('CvSourceFileComponent (nhà tuyển dụng)', () => {

  let fixture: ComponentFixture<CvSourceFileComponent>;
  let http: HttpTestingController;
  let created: Blob[];
  let failures: number;

  function show(file: ResumeSourceFile): HTMLElement {
    fixture.componentInstance.file = file;
    fixture.componentInstance.ngOnChanges({file: new SimpleChange(null, file, true)});
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  beforeEach(() => {
    created = [];
    failures = 0;
    spyOn(URL, 'createObjectURL').and.callFake((blob: Blob | MediaSource) => {
      created.push(blob as Blob);
      return 'blob:test-' + created.length;
    });
    spyOn(URL, 'revokeObjectURL');
    spyOn(TokenService.prototype, 'getToken').and.returnValue('abc');

    TestBed.configureTestingModule({
      imports: [CvSourceFileComponent, TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CvSourceFileComponent);
    fixture.componentInstance.failed.subscribe(() => failures += 1);
  });

  afterEach(() => http.verify());

  it('PDF: tải kèm token, ép kiểu PDF rồi hiện trong iframe', () => {
    const el = show(source('cv.PDF'));
    const request = http.expectOne(FILE_URL);
    expect(request.request.headers.get('Authorization')).toBe('Bearer abc');
    expect(request.request.responseType).toBe('blob');

    request.flush(new Blob(['<script></script>'], {type: 'text/html'}));
    fixture.detectChanges();

    expect(created[0].type).toBe('application/pdf');
    expect(el.querySelector('iframe')).not.toBeNull();
  });

  it('đường dẫn tương đối được ghép vào máy chủ API', () => {
    show(source('cv.pdf', '/api/v1/employer/applications/31/resume/source-file'));
    http.expectOne(API_ORIGIN + '/api/v1/employer/applications/31/resume/source-file').flush(new Blob(['x']));
  });

  it('đường dẫn ở máy chủ khác thì không gọi, báo hỏng để về bản HTML', fakeAsync(() => {
    show(source('cv.pdf', 'https://files.example.test/1'));
    tick();
    http.expectNone('https://files.example.test/1');
    expect(failures).toBe(1);
  }));

  it('DOCX: không tải khi mở; bấm tải gọi download=true và lưu đúng tên tệp', () => {
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    const el = show(source('cv.docx'));
    http.expectNone(FILE_URL);
    expect(el.querySelector('iframe')).toBeNull();
    expect(el.textContent).toContain('appCvFile.noPreview');

    fixture.componentInstance.download();
    http.expectOne(FILE_URL + '?download=true').flush(new Blob(['x']));
    expect((click.calls.mostRecent().object as HTMLAnchorElement).download).toBe('cv.docx');
    expect(failures).toBe(0);
  });

  it('PDF trả 404 thì báo hỏng cho màn cha', () => {
    show(source('cv.pdf'));
    http.expectOne(FILE_URL).flush(new Blob(), {status: 404, statusText: 'Not Found'});
    expect(failures).toBe(1);
  });

  it('rời màn thì thu hồi object URL', () => {
    show(source('cv.pdf'));
    http.expectOne(FILE_URL).flush(new Blob(['x']));
    fixture.destroy();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test-1');
  });
});
