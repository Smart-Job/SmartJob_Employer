import {ComponentFixture, TestBed} from '@angular/core/testing';
import {TranslateModule} from '@ngx-translate/core';

import {AiAssessment} from '../../../Models/application';
import {AiAssessmentComponent} from './ai-assessment.component';

describe('AiAssessmentComponent', () => {

  let fixture: ComponentFixture<AiAssessmentComponent>;

  function show(assessment: AiAssessment | undefined, compact = false): HTMLElement {
    fixture.componentInstance.assessment = assessment;
    fixture.componentInstance.compact = compact;
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({imports: [AiAssessmentComponent, TranslateModule.forRoot()]});
    fixture = TestBed.createComponent(AiAssessmentComponent);
  });

  it('thiếu đánh giá thì báo chưa có, không vỡ', () => {
    expect(show(undefined).textContent).toContain('appAi.status.NONE');
  });

  it('PENDING chưa hiện điểm hay nhận xét', () => {
    const el = show({status: 'PENDING', score: 50, note: 'x'}, true);
    expect(el.textContent).toContain('appAi.status.PENDING');
    expect(el.querySelector('.ai-score')).toBeNull();
    expect(el.querySelector('.ai-note')).toBeNull();
  });

  it('điểm 0 vẫn là một điểm hợp lệ', () => {
    expect(show({status: 'COMPLETED', score: 0}, true).querySelector('.ai-score')!.textContent)
      .toContain('0/100');
  });

  it('COMPLETED thiếu score, note, reviews vẫn dựng được', () => {
    const el = show({status: 'COMPLETED'});
    expect(el.querySelector('.ai-big')).toBeNull();
    expect(el.querySelector('.ai-summary')).toBeNull();
    expect(el.querySelector('.ai-reviews')).toBeNull();
  });

  it('hiện nhận xét từng mục theo đúng thứ tự backend trả', () => {
    const el = show({
      status: 'COMPLETED', score: 82,
      reviews: [
        {key: 'skills:0', section: 'SKILL', title: 'Java', score: 90, strengths: 'Tốt'},
        {key: 'experiences:0', section: 'EXPERIENCE', title: 'Backend', score: 84, gaps: 'Thiếu AWS'}
      ]
    });
    const titles = Array.from(el.querySelectorAll('.ai-review-title')).map(node => node.textContent);
    expect(titles).toEqual(['Java', 'Backend']);
  });
});
