// Dạng bảng cột (kiểu Kanban) của danh sách hồ sơ: mỗi cột là một trạng thái,
// liếc qua là thấy hàng đợi đang dồn ở bước nào.
//
// CHỈ ĐỌC, không kéo thả. Đổi trạng thái một đơn cần `version` mới nhất, lý do
// từ chối, hay cả một biểu mẫu đề nghị làm việc — kéo một thẻ sang cột khác
// không mang theo được những thứ đó. Bấm thẻ là sang chi tiết đơn, nơi có đủ.
//
// Thành phần này không tự gọi API. Màn danh sách nạp sẵn (tối đa 100 đơn, cùng
// bộ lọc tin / đợt / từ khoá) rồi đưa xuống; số trên đầu cột lấy từ overview
// chứ không đếm thẻ, vì có thể còn đơn chưa nạp hết.

import {CommonModule} from '@angular/common';
import {Component, Input} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslateModule, TranslateService} from '@ngx-translate/core';

import {
  Application,
  ApplicationOverview,
  ApplicationStatus,
  STATUS_TRACK
} from '../../../Models/application';
import {AiAssessmentComponent} from '../ai-assessment/ai-assessment.component';
import {dateTimeText} from '../../../Services/dateText';

/** Hai điểm dừng rẽ ngang: xếp cuối và gập lại, vì không còn việc gì để làm. */
const STOPS: readonly ApplicationStatus[] = ['REJECTED', 'WITHDRAWN'];

export interface BoardColumn {
  status: ApplicationStatus;
  items: Application[];
}

/**
 * Chia đơn vào cột theo đúng thứ tự `statuses`. Đơn mang trạng thái không có
 * cột (bị lọc bỏ, hoặc giá trị lạ) thì không vẽ, chứ không nhét vào cột nào.
 */
export function boardColumns(items: Application[], statuses: readonly ApplicationStatus[]): BoardColumn[] {
  return statuses.map(status => ({status: status, items: items.filter(row => row.status === status)}));
}

@Component({
  selector: 'app-application-board',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule, AiAssessmentComponent],
  templateUrl: './application-board.component.html',
  styleUrl: './application-board.component.scss'
})
export class ApplicationBoardComponent {

  @Input() items: Application[] = [];
  /** Trạng thái đang lọc; rỗng là đủ bảy cột. */
  @Input() picked: readonly ApplicationStatus[] = [];
  @Input() overview: ApplicationOverview | null = null;
  /** Đang lọc một tin thì tên tin trên thẻ là thừa. */
  @Input() showPost: boolean = true;

  constructor(private translate: TranslateService) {
  }

  private wanted(status: ApplicationStatus): boolean {
    return !this.picked.length || this.picked.includes(status);
  }

  /**
   * Giữ nguyên cột theo trạng thái. mainColumns/stopColumns là getter, mỗi vòng
   * soát thay đổi trả mảng mới; không có trackBy thì cả cột (và mọi thẻ trong
   * nó) bị xoá vẽ lại — rê chuột là bấm thẻ hụt, và cột <details> đang mở tự gập.
   */
  byStatus(_: number, column: BoardColumn): string {
    return column.status;
  }

  get mainColumns(): BoardColumn[] {
    return boardColumns(this.items, STATUS_TRACK.filter(status => this.wanted(status)));
  }

  get stopColumns(): BoardColumn[] {
    return boardColumns(this.items, STOPS.filter(status => this.wanted(status)));
  }

  /**
   * Số trên đầu cột. Có overview thì dùng nó — đó là con số thật của cả bộ
   * lọc; chưa có thì đếm thẻ đang có, còn hơn để trống.
   */
  countOf(column: BoardColumn): number {
    if (!this.overview) {
      return column.items.length;
    }
    // Trạng thái vắng trong byStatus là chưa có đơn nào, không phải chưa biết.
    return this.overview.byStatus?.[column.status] ?? 0;
  }

  timeText(value?: string): string {
    return dateTimeText(value);
  }

  trackById(_: number, row: Application): number {
    return row.id;
  }
}
