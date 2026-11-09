// Tab của màn tổng quan: mặc định "Việc cần làm", ?tab= mở đúng tab, tab lạ
// về mặc định, và mọi panel vẫn dựng sẵn để bốn API nạp song song một lần.

import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router, convertToParamMap, provideRouter} from '@angular/router';
import {TranslateModule} from '@ngx-translate/core';

import {API_URL} from '../../../app.config';
import {DashboardComponent} from './dashboard.component';

const OVERVIEW = {
  companyId: 1, companyName: 'ACME', companyVerificationStatus: 'VERIFIED',
  totalPosts: 3, postsByStatus: {ACTIVE: 3}, totalApplications: 2, applicationsByStatus: {APPLIED: 2},
  upcomingInterviews: 0
};

describe('DashboardComponent — tab', () => {

  function open(tab: string | null) {
    TestBed.configureTestingModule({
      imports: [DashboardComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap(tab ? {tab} : {})}}}
      ]
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    http.expectOne(API_URL + 'employer/dashboard/overview')
      .flush({success: true, statusCode: 200, message: '', data: OVERVIEW});
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const panel = (key: string) => el.querySelector('#db-panel-' + key) as HTMLElement;
    return {fixture, el, panel};
  }

  it('mặc định mở "Việc cần làm", các tab khác ẩn nhưng vẫn dựng sẵn', () => {
    const {el, panel} = open(null);
    expect(el.querySelectorAll('[role="tab"]').length).toBe(4);
    expect(panel('tasks').hidden).toBeFalse();
    expect(panel('applications').hidden).toBeTrue();
    expect(panel('plan').querySelector('app-dash-plan')).not.toBeNull();
  });

  it('?tab=posts mở thẳng tab tin, tab lạ thì về mặc định', () => {
    expect(open('posts').panel('posts').hidden).toBeFalse();
    TestBed.resetTestingModule();
    expect(open('nope').panel('tasks').hidden).toBeFalse();
  });

  it('chọn tab thì ghi lên địa chỉ, tab đầu thì xoá tham số', () => {
    const {fixture, panel} = open(null);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.componentInstance.setTab('plan');
    fixture.detectChanges();
    expect(panel('plan').hidden).toBeFalse();
    expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual({tab: 'plan'});
    fixture.componentInstance.setTab('tasks');
    expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual({tab: null});
  });
});
