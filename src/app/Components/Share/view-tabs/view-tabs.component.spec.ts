// Thanh tab: bấm và phím mũi tên đều báo tab mới, tab đang chọn mới nhận Tab.

import {TestBed} from '@angular/core/testing';
import {ViewTabsComponent} from './view-tabs.component';

describe('ViewTabsComponent', () => {

  function make() {
    TestBed.configureTestingModule({imports: [ViewTabsComponent]});
    const fixture = TestBed.createComponent(ViewTabsComponent);
    fixture.componentInstance.tabs = [{key: 'a', label: 'A'}, {key: 'b', label: 'B', badge: 3}, {key: 'c', label: 'C'}];
    fixture.componentInstance.active = 'a';
    fixture.componentInstance.idPrefix = 't';
    fixture.detectChanges();
    const picked: string[] = [];
    fixture.componentInstance.activeChange.subscribe(k => picked.push(k));
    return {fixture, picked, tabs: fixture.nativeElement.querySelectorAll('[role="tab"]') as NodeListOf<HTMLButtonElement>};
  }

  it('đánh dấu tab đang chọn và nối id với panel', () => {
    const {tabs} = make();
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].tabIndex).toBe(0);
    expect(tabs[1].tabIndex).toBe(-1);
    expect(tabs[1].id).toBe('t-tab-b');
    expect(tabs[1].getAttribute('aria-controls')).toBe('t-panel-b');
    expect(tabs[1].textContent).toContain('3');
  });

  it('bấm tab khác thì báo, bấm lại tab đang chọn thì thôi', () => {
    const {tabs, picked} = make();
    tabs[0].click();
    tabs[2].click();
    expect(picked).toEqual(['c']);
  });

  it('mũi tên vòng qua hai đầu, Home/End về đầu cuối', () => {
    const {tabs, picked} = make();
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft'}));
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight'}));
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', {key: 'End'}));
    expect(picked).toEqual(['c', 'b', 'c']);
  });

  it('mảng tab mới cùng key thì giữ nguyên nút, không vẽ lại', () => {
    const {fixture, tabs, picked} = make();
    fixture.componentInstance.tabs = fixture.componentInstance.tabs.map(t => ({...t}));
    fixture.detectChanges();
    const after = fixture.nativeElement.querySelectorAll('[role="tab"]');
    expect(after[1]).toBe(tabs[1]);
    tabs[1].click();
    expect(picked).toEqual(['b']);
  });
});
