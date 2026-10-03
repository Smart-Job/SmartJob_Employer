import {CommonModule} from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnDestroy,
  ViewChild
} from '@angular/core';
import {TranslateModule} from '@ngx-translate/core';

/**
 * Jobi — linh vật dõi mắt theo con trỏ, bấm vào thì nó nảy lên và chớp mắt.
 *
 *   <app-mascot></app-mascot>
 *
 * SVG phải nội tuyến trong template chứ không nạp bằng <img src="...">: ảnh
 * nạp qua <img> là một tài liệu đóng, không với vào trong để xoay con ngươi
 * được. File assets/mascot/robot-search.svg vẫn giữ làm bản gốc của hình vẽ —
 * sửa hình thì nhớ sửa cả hai chỗ.
 *
 * Ý tưởng lấy từ gói page-mascot (MIT, https://koboyo.com/page-mascot). Gói đó
 * chỉ chạy với React và cần hai sheet ảnh 3x3, nên đây là bản viết lại cho
 * Angular, dùng luôn hình vẽ sẵn có.
 */
@Component({
  selector: 'app-mascot',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './mascot.component.html',
  styleUrl: './mascot.component.scss'
})
export class MascotComponent implements AfterViewInit, OnDestroy {

  /** Bề ngang hiển thị, tính bằng pixel. Chiều cao tự suy theo tỉ lệ hình. */
  @Input() size: number = 88;

  @ViewChild('button') private button?: ElementRef<HTMLButtonElement>;
  @ViewChild('scene') private scene?: ElementRef<SVGGElement>;
  @ViewChild('head') private head?: ElementRef<SVGGElement>;
  @ViewChild('eyeLeft') private eyeLeft?: ElementRef<SVGGElement>;
  @ViewChild('eyeRight') private eyeRight?: ElementRef<SVGGElement>;

  /** Đang trong cú bấm: nhắm mắt, giơ tay, cười to hơn. */
  booping: boolean = false;

  // Càng xa thì con ngươi càng lệch, tới REACH là chạm mức tối đa rồi thôi.
  // Gần quá mà vẫn lệch hết cỡ thì nhìn như bị lác.
  private readonly REACH = 260;

  // Đơn vị của viewBox chứ không phải pixel màn hình: CSS transform trên phần
  // tử con của SVG ăn theo hệ toạ độ trong viewBox. Con ngươi bán kính 7.6 —
  // lệch quá số này là rơi khỏi tròng mắt.
  private readonly EYE_SHIFT = 2.6;

  // Đầu chỉ nghiêng theo chiều ngang và rất nhẹ. Quá tay thì thành lắc đầu,
  // mà đây là thứ nằm cạnh menu nên không được hút mắt quá.
  private readonly TILT = 4.5;

  private pointer: { x: number; y: number } | null = null;
  private frame: number = 0;
  private boopTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private zone: NgZone) {
  }

  ngAfterViewInit(): void {
    // Màn cảm ứng không có con trỏ để dõi theo, và người đã xin giảm chuyển
    // động thì đừng bắt họ nhìn mắt đảo liên tục.
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    // Chạy NGOÀI vùng Angular: pointermove bắn hàng trăm lần mỗi giây, để
    // trong vùng thì mỗi lần di chuột là một vòng change detection cho cả
    // ứng dụng. Ở đây chỉ ghi thẳng style nên không cần Angular biết.
    this.zone.runOutsideAngular(() => {
      window.addEventListener('pointermove', this.onPointerMove, {passive: true});
      window.addEventListener('scroll', this.onScroll, {passive: true});
    });
  }

  ngOnDestroy(): void {
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('scroll', this.onScroll);
    cancelAnimationFrame(this.frame);
    if (this.boopTimer) {
      clearTimeout(this.boopTimer);
    }
  }

  /** Bấm vào Jobi: nảy một cái, chớp mắt rồi cười. */
  boop(): void {
    this.booping = true;

    if (this.boopTimer) {
      clearTimeout(this.boopTimer);
    }
    this.boopTimer = setTimeout(() => (this.booping = false), 260);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    // Easing đặt trên từng khung chứ không đặt cho cả hiệu ứng: để easing ở
    // ngoài thì trình duyệt diễn giải lại toàn bộ offset và dồn hết cú nảy về
    // đầu, nhìn giật một phát rồi thôi.
    this.scene?.nativeElement.animate([
      {transform: 'scale(1, 1)', easing: 'ease-in'},
      {transform: 'scale(1.10, 0.86)', offset: .18, easing: 'ease-out'},
      {transform: 'scale(0.95, 1.08)', offset: .45, easing: 'ease-in-out'},
      {transform: 'scale(1.03, 0.97)', offset: .72, easing: 'ease-in-out'},
      {transform: 'scale(1, 1)'}
    ], {duration: 420, easing: 'linear'});
  }

  private onPointerMove = (event: PointerEvent): void => {
    this.pointer = {x: event.clientX, y: event.clientY};
    this.schedule();
  };

  private onScroll = (): void => {
    this.schedule();
  };

  // Gom nhiều lần bắn sự kiện vào một khung hình: di chuột nhanh có thể bắn
  // vài lần giữa hai lần vẽ, tính lại từng lần là công bỏ đi.
  private schedule(): void {
    if (this.frame) {
      return;
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.aim();
    });
  }

  private aim(): void {
    const button = this.button?.nativeElement;
    if (!button || !this.pointer) {
      return;
    }

    const box = button.getBoundingClientRect();
    const dx = this.pointer.x - (box.left + box.width / 2);
    // Mắt nằm ở khoảng 40% chiều cao tính từ đỉnh chứ không phải chính giữa
    // hình, lấy tâm hình thì Jobi luôn nhìn hơi chếch xuống.
    const dy = this.pointer.y - (box.top + box.height * .4);

    const distance = Math.hypot(dx, dy);
    if (!distance) {
      return;
    }

    // Quy về vector đơn vị rồi nhân với mức bão hoà, nên ux/uy luôn nằm trong
    // khoảng -1..1 và dùng lại được cho cả mắt lẫn độ nghiêng đầu.
    const reach = Math.min(1, distance / this.REACH) / distance;
    const ux = dx * reach;
    const uy = dy * reach;

    // Hai mắt lệch cùng hướng cùng mức — lệch khác nhau là thành lác.
    this.shift(this.eyeLeft, ux * this.EYE_SHIFT, uy * this.EYE_SHIFT);
    this.shift(this.eyeRight, ux * this.EYE_SHIFT, uy * this.EYE_SHIFT);

    if (this.head) {
      this.head.nativeElement.style.transform = `rotate(${(ux * this.TILT).toFixed(2)}deg)`;
    }
  }

  private shift(target: ElementRef<SVGGElement> | undefined, x: number, y: number): void {
    if (target) {
      target.nativeElement.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
    }
  }

}
