import {Component} from '@angular/core';
import {RouterModule} from '@angular/router';
import {ToastComponent} from './Components/Share/toast/toast.component';
import {ChatService} from './Services/chatService';
import {LanguageService} from './Services/languageService';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterModule, ToastComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})

export class AppComponent {
  title = 'app';

  constructor(private languageService: LanguageService, private chat: ChatService) {
    // Áp dụng ngôn ngữ đã lưu (hoặc mặc định) ngay khi ứng dụng khởi động.
    this.languageService.init();
    // Đã đăng nhập từ trước: mở kết nối chat ngay (một socket cho cả tab).
    this.chat.start();
  }
}
