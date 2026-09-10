#!/bin/sh
# Điền URL backend vào các file JS đã build, ngay trước khi nginx khởi động.
set -e

: "${API_BASE_URL:=https://api.phhjob.click}"

# Bỏ dấu / thừa ở cuối, tránh thành https://host//api/v1/
API_BASE_URL="${API_BASE_URL%/}"

# Dùng # làm dấu phân cách vì URL có chứa /
find /usr/share/nginx/html -name '*.js' -exec \
  sed -i "s#__API_BASE_URL__#${API_BASE_URL}#g" {} +

echo "SmartJob: API_URL = ${API_BASE_URL}/api/v1/"
