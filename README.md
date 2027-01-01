# Ăn Chơi
Sổ tay địa điểm cá nhân của Nguyễn Tuấn Linh.

- Worker ESM, Cloudflare D1, một kho địa điểm gia đình dùng chung, giữ nguyên hàng dữ liệu cũ.
- Tìm kiếm không dấu, thư mục nhiều thành viên, phân loại, yêu thích, ghi chú.
- Xem Google Maps tại điểm được chọn; OpenStreetMap + Leaflet hiển thị nhiều ghim. GPS tính khoảng cách đường chim bay.
- Nhập Google Takeout Saved dạng CSV/GeoJSON/JSON hoặc sao lưu JSON. Tọa độ chỉ dùng nếu có trong dữ liệu/link; không đoán.
- Mã nguồn giao diện: worker/page.html; API: worker/index.js; migration: drizzle/0000_places.sql.
- Build: bash scripts/build.sh; kiểm tra: node scripts/validate-artifact.mjs.
- Hosted API xác thực khóa của đường dẫn gia đình (fragment, truyền riêng bằng X-AnChoi-Key) hoặc ID tài khoản chủ sở hữu. Cấu hình FAMILY_COLLECTION_ID và FAMILY_ACCESS_KEY qua runtime secrets; không ghi khóa hoặc ID vào Git. Chỉ người có link gia đình mới xem/sửa dữ liệu ẩn danh. Hai thiết bị kiểm tra thay đổi mỗi 6 giây và xử lý xung đột phiên bản.
- Dữ liệu riêng không nằm trong Git. Luôn xuất JSON trước khi chuyển sang tài khoản hoặc hosting khác.

Bản độc lập index.html có thể mở trực tiếp bằng trình duyệt. Bản này lưu trên thiết bị, cần xuất JSON để sao lưu. Chạy node scripts/standalone.mjs để tạo lại sau khi sửa giao diện.

GitHub Pages: chạy `node scripts/github-pages.mjs`, xuất giao diện vào `docs/`. Pages phục vụ từ main /docs; API tiếp tục chạy trên Worker Sites, CORS chỉ cho phép keniz1991.github.io. Không ghi dữ liệu hoặc khóa gia đình vào repo. Đường dẫn có fragment gia đình để khởi tạo lần đầu; sau đó URL gốc dùng được trên trình duyệt đã lưu quyền liên kết.

## Tra cứu địa điểm từ liên kết Google Maps
Mã tra cứu riêng nằm ở `lookup-worker/` (xem README trong thư mục đó). Dán link chia sẻ vào biểu mẫu thêm/sửa địa điểm để tra Google Maps trước; nếu chưa đủ dữ liệu hoặc chưa rõ kết quả, thử Google Search. Không gửi dữ liệu gia đình hoặc ghi vào cơ sở dữ liệu trong khi tra cứu. Chỉ khi bấm Lưu, app mới dùng luồng đồng bộ hiện có.
