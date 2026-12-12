#!/data/data/com.termux/files/usr/bin/bash
# Chạy app trên máy tính bảng Android (Termux). Dùng: bash start.sh
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Chua co Node.js. Chay: pkg install nodejs"; exit 1; }
command -v termux-open-url >/dev/null && (sleep 2; termux-open-url http://localhost:3070) &
node server.js
