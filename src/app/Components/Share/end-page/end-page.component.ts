import {Component} from '@angular/core';
import {TranslateModule} from '@ngx-translate/core';

/** Footer dùng chung, đặt ở cuối mỗi trang: <app-end-page></app-end-page> */
@Component({
  selector: 'app-end-page',
  standalone: true,
  imports: [TranslateModule],
  templateUrl: './end-page.component.html',
  styleUrl: './end-page.component.scss'
})
export class EndPageComponent {

}
