// Đánh giá CV bằng AI: dạng gọn cho một hàng danh sách, dạng đầy đủ cho chi tiết đơn.
//
// `score`, `note`, `scoredAt`, `reviews` đều có thể vắng, kể cả khi đã COMPLETED,
// nên mọi trường phải được kiểm trước khi hiện. Điểm số chỉ là gợi ý: không tô màu
// đạt/trượt để tránh biến nó thành một phán quyết.

import {CommonModule} from '@angular/common';
import {Component, Input} from '@angular/core';
import {TranslateModule} from '@ngx-translate/core';

import {AiAssessment, AiStatus} from '../../../Models/application';

const KNOWN_STATUSES: readonly AiStatus[] = ['PENDING', 'COMPLETED', 'UNAVAILABLE', 'FAILED'];

@Component({
  selector: 'app-ai-assessment',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './ai-assessment.component.html',
  styleUrl: './ai-assessment.component.scss'
})
export class AiAssessmentComponent {
  @Input() assessment: AiAssessment | null | undefined = null;
  /** Dạng một ô trong bảng danh sách đơn. */
  @Input() compact: boolean = false;

  /** Trạng thái hiển thị. Thiếu hoặc giá trị lạ đều là "chưa có đánh giá". */
  get state(): AiStatus | 'NONE' {
    const status = this.assessment?.status;
    return status && KNOWN_STATUSES.includes(status) ? status : 'NONE';
  }

  get hasScore(): boolean {
    return this.state === 'COMPLETED' && typeof this.assessment?.score === 'number';
  }
}
