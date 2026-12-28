# Ăn Chơi
Sổ tay địa điểm cá nhân của Nguyễn Tuấn Linh.

- Worker ESM, Cloudflare D1, dữ liệu phân tách theo ID người dùng ChatGPT.
- Tìm kiếm không dấu, thư mục nhiều thành viên, phân loại, yêu thích, ghi chú.
- Xem Google Maps tại điểm được chọn; OpenStreetMap + Leaflet hiển thị nhiều ghim. GPS tính khoảng cách đường chim bay.
- Nhập Google Takeout Saved dạng CSV/GeoJSON/JSON hoặc sao lưu JSON. Tọa độ chỉ dùng nếu có trong dữ liệu/link; không đoán.
- Mã nguồn giao diện: worker/page.html; API: worker/index.js; migration: drizzle/0000_places.sql.
- Build: bash scripts/build.sh; kiểm tra: node scripts/validate-artifact.mjs.
- API cần header nhận diện người dùng từ Sites; không công khai dữ liệu riêng.
- Dữ liệu riêng không nằm trong Git. Luôn xuất JSON trước khi chuyển sang tài khoản hoặc hosting khác.

Bản độc lập index.html có thể mở trực tiếp bằng trình duyệt. Bản này lưu trên thiết bị, cần xuất JSON để sao lưu. Chạy node scripts/standalone.mjs để tạo lại sau khi sửa giao diện.
