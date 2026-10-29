// Giờ của máy chủ, suy từ `serverTime` kèm trong bản trả về.
//
// VÌ SAO KHÔNG DÙNG THẲNG Date.now(): cửa vào phòng phỏng vấn mở và đóng theo
// giờ máy chủ. Máy người dùng chạy lệch mười phút — chuyện rất thường, nhất là
// máy để múi giờ sai hoặc không đồng bộ NTP — thì nút "Vào phòng" sáng lên sớm
// mười phút rồi bấm vào lỗi, hoặc tắt muộn mười phút sau khi phòng đã đóng.
// Backend trả `serverTime` chính là để bù chuyện đó; không dùng thì nó vô nghĩa.
//
// Cách làm: lúc nhận bản trả về, ghi lại lệch giữa giờ máy chủ và giờ máy mình.
// Từ đó "giờ máy chủ bây giờ" = giờ máy mình + lệch. Đồng hồ máy có sai bao
// nhiêu cũng không sao, miễn là nó chạy đều.

export class ServerClock {

  /** Máy chủ nhanh hơn máy mình bao nhiêu mili giây. */
  private skew: number = 0;

  /** Đã đọc được giờ máy chủ lần nào chưa. */
  private synced: boolean = false;

  /**
   * Ghi nhận giờ máy chủ. Gọi NGAY khi bản trả về tới nơi — chậm một nhịp là
   * lệch đo được gộp luôn cả thời gian xử lý.
   */
  sync(serverTime?: string): void {
    if (!serverTime) {
      return;
    }
    const server = Date.parse(serverTime);
    if (isNaN(server)) {
      return;
    }
    this.skew = server - Date.now();
    this.synced = true;
  }

  /** Giờ máy chủ bây giờ, tính bằng mili giây. */
  now(): number {
    return Date.now() + this.skew;
  }

  /** Đã đồng bộ được với máy chủ hay đang chạy bằng đồng hồ máy. */
  get isSynced(): boolean {
    return this.synced;
  }

  /** Còn bao nhiêu mili giây nữa tới mốc đó. Âm là đã qua. */
  until(time?: string): number | null {
    if (!time) {
      return null;
    }
    const target = Date.parse(time);
    return isNaN(target) ? null : target - this.now();
  }

  /** Mốc đó đã qua chưa. Không đọc được mốc thì coi như chưa. */
  isPast(time?: string): boolean {
    const left = this.until(time);
    return left !== null && left <= 0;
  }
}
