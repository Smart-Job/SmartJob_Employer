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
# Node 22 chứ không phải 20: trên máy chủ (kernel 7.0) `npm install` của
# npm 10.8.2 trong node:20 thoát mã 1 ngay khi khởi động, không một dòng lỗi.
# node:22 cài bình thường.
FROM node:22-bookworm-slim AS build

# Trần vùng nhớ của Node, dùng cho cả bước cài lẫn bước dựng.
#
# 512 chứ không phải mặc định của Node: trần CAO trên máy ít RAM là có hại, vì
# V8 cứ để vùng nhớ phình tới trần rồi mới dọn rác — mà trước khi tới trần thì
# nhân hệ điều hành đã giết tiến trình. Hạ trần xuống là V8 dọn sớm và sống.
#
# Nếu bản dựng báo "JavaScript heap out of memory" thì nâng lên; đổi từ compose,
# khỏi sửa tệp này:
#   docker compose build --build-arg NODE_HEAP_MB=1024
ARG NODE_HEAP_MB=512

# Bộ dựng Angular 17 mặc định mở 4 luồng thợ, MỖI luồng một vùng nhớ V8 riêng,
# cộng thêm tiến trình Go của esbuild. Trên máy build 1-2GB thì tổng số đó vượt
# RAM, Node bị giết, và esbuild ngồi đợi câu trả lời không bao giờ tới rồi đổ
# lõi (exit 139). Một luồng và biên dịch TypeScript ngay trong tiến trình chính:
# chậm hơn, nhưng dựng xong.
#
# Máy build rộng rãi thì bỏ hai dòng này đi, bản dựng nhanh hơn đáng kể.
ENV NG_BUILD_MAX_WORKERS=1
ENV NG_BUILD_PARALLEL_TS=0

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

# Soát rằng esbuild CHẠY ĐƯỢC, không chỉ là có mặt.
#
# `npm install` bị giết giữa chừng — chuyện thường gặp trên máy build ít
# RAM — vẫn để lại một layer mà Docker nhớ như đã thành công, bên trong là
# tệp nhị phân esbuild cụt. Mọi lần dựng sau dùng lại layer ấy, và `ng build`
# chết bằng SIGSEGV ngay giây đầu, không một dòng thông báo nào.
#
# Đặt ở đây thì hỏng lộ ra đúng chỗ và đúng tên, lại nằm CÙNG layer với lệnh
# cài nên bản cài dở không bao giờ được nhớ thành bản tốt.
RUN ./node_modules/.bin/esbuild --version

COPY . .

# Thay URL backend bằng một chỗ giữ chỗ, để lúc chạy container mới điền vào.
# Nhờ vậy một image dùng được cho cả dev / staging / production, không phải
# build lại mỗi khi đổi backend.
RUN sed -i "s#^export const API_URL = .*#export const API_URL = '__API_BASE_URL__/api/v1/';#" src/app/app.constants.ts \
    && grep -q "__API_BASE_URL__" src/app/app.constants.ts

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
