# ---------- Giai đoạn 1: build ----------
#
# Nền glibc (bookworm-slim), KHÔNG phải alpine. Bộ dựng `application` của
# Angular 17 chạy esbuild bản biên dịch sẵn cùng nhiều luồng phụ; musl của
# alpine chỉ cho mỗi luồng 128KB ngăn xếp (glibc cho 8MB) và bản dựng chết bằng
# SIGSEGV giữa chừng — chết kiểu ấy, không kèm thông báo lỗi nào, là dấu hiệu
# của tầng dưới chứ không phải của code.
#
# Đổi nền build KHÔNG làm image cuối nặng thêm một byte: giai đoạn 2 chỉ chép
# sang thư mục tĩnh đã dựng xong.
FROM node:20-bookworm-slim AS build

# Trần vùng nhớ của Node, dùng cho cả bước cài lẫn bước dựng. Máy build nhỏ thì
# hạ xuống 512; nếu bản dựng báo "JavaScript heap out of memory" thì nâng lên
# 2048. Đổi được từ compose, khỏi sửa tệp này:
#   docker compose build --build-arg NODE_HEAP_MB=2048
ARG NODE_HEAP_MB=1024

WORKDIR /app

# Cài dependency trước, tách khỏi source code. Sửa code mà package.json không đổi
# thì Docker dùng lại lớp cache này, khỏi cài lại từ đầu.
#
# Dùng `npm install` chứ không `npm ci`, và chặn vùng nhớ của Node ở 512MB:
# máy build nhỏ bị hết RAM giữa chừng, chặn lại thì Node dọn rác sớm thay vì
# bị hệ điều hành giết. Đánh đổi: `npm install` được phép sửa package-lock.json
# và lấy bản mới hơn trong khoảng cho phép, nên bản build không còn lặp lại y
# hệt như `npm ci`.
COPY package.json package-lock.json ./
RUN NODE_OPTIONS="--max-old-space-size=${NODE_HEAP_MB}" npm install

COPY . .

# Thay URL backend bằng một chỗ giữ chỗ, để lúc chạy container mới điền vào.
# Nhờ vậy một image dùng được cho cả dev / staging / production, không phải
# build lại mỗi khi đổi backend.
RUN sed -i "s#^export const API_URL = .*#export const API_URL = '__API_BASE_URL__/api/v1/';#" src/app/app.config.ts \
    && grep -q "__API_BASE_URL__" src/app/app.config.ts

# Bước này mới là bước ngốn RAM, không phải bước cài. Đặt NODE_OPTIONS kiểu
# tiền tố chỉ áp cho đúng một lệnh, nên phải lặp lại ở đây.
RUN NODE_OPTIONS="--max-old-space-size=${NODE_HEAP_MB}" npm run build

# ---------- Giai đoạn 2: phục vụ ----------
FROM nginx:1.27-alpine

# URL backend mặc định. Ghi đè lúc chạy bằng -e API_BASE_URL=...
ENV API_BASE_URL=https://api.phhjob.click

COPY nginx.conf /etc/nginx/conf.d/default.conf

# Angular 17 xuất file tĩnh vào dist/<tên project>/browser
COPY --from=build /app/dist/qlbs/browser /usr/share/nginx/html

# Image nginx chính thức tự chạy mọi script trong /docker-entrypoint.d/ lúc khởi
# động, nên không cần khai báo lại ENTRYPOINT.
COPY docker-entrypoint.sh /docker-entrypoint.d/40-smartjob-api-url.sh
RUN chmod +x /docker-entrypoint.d/40-smartjob-api-url.sh

EXPOSE 80
