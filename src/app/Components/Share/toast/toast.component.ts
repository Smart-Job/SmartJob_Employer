import {CommonModule} from '@angular/common';
import {Component} from '@angular/core';
import {TranslateModule} from '@ngx-translate/core';
import {Toast} from '../../../Models/toast';
import {ToastService} from '../../../Services/toastService';

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './toast.component.html',
  styleUrl: './toast.component.scss'
})
export class ToastComponent {
  constructor(public toastService: ToastService) {
  }

  trackById(_index: number, toast: Toast): number {
    return toast.id;
  }
}
