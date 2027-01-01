# Ăn Chơi — tra cứu Google Maps và Google Search

## Bản thử 01/01/2027
Thiết kế giống Kho Phim: Cloudflare Worker riêng, Serper API key chỉ lưu dưới dạng secret. Không sửa Worker Kho Phim, không đổi URL/dữ liệu/schema của Ăn Chơi. Nguồn Google Maps qua /maps, dự phòng /search khi chưa đầy đủ; chỉ lấy trường có cấu trúc, không bịa từ snippet. Link rút gọn được mở tối đa 5 redirect qua miền Google đã duyệt. Link điều hướng nhiều điểm bị từ chối. Tọa độ tâm camera @lat,lng chỉ để ưu tiên vùng tìm, không dùng làm tọa độ ghim. Có điều kiện khớp ID hoặc tên + địa chỉ/tọa độ trước khi tự điền; kết quả mơ hồ phải chọn. Tỉnh/thành ở Việt Nam quy đổi theo địa chỉ hành chính hiện hành, giữ nguyên địa chỉ nguồn. Quốc gia/tỉnh thành chưa rõ để trống, backend hiện có có thể bổ sung từ địa chỉ/tọa độ khi lưu. Điền tên, phân loại, loại chi tiết, địa chỉ, thành phố, quốc gia, vĩ/kinh độ; nếu ghi chú trống và có dữ liệu, thêm điện thoại, website, giờ mở cửa, điểm đánh giá công khai có nguồn. Không tự ghi đè ghi chú, đánh giá cá nhân, ảnh, thư mục/trạng thái. Không tự lưu. Nếu Google không phản hồi, dùng thông tin trích từ chính link và cung cấp nút mở Google, không đoán.

## Cấu hình/triển khai — chưa thực hiện
1. Xác nhận ông chủ đồng ý triển khai Worker riêng `an-choi-lookup` trên Cloudflare và đồng ý sử dụng hạn mức Serper. Kiểm tra điều khoản provider về sử dụng/lưu các trường trả về trước khi kích hoạt; không tự bật thanh toán.
2. Dùng Cloudflare Secret `SERPER_API_KEY` của tài khoản được ông chủ cho phép, nhập trong dashboard hoặc CLI secret; không đọc/copy secret Kho Phim, không dán vào chat/GitHub. Rate limit binding `LOOKUP_LIMITER` bắt buộc; nếu thiếu trả 503.
3. Chạy `npx wrangler deploy --config lookup-worker/wrangler.toml` ở repo trên môi trường có quyền đã được xác nhận. Xác nhận URL thật; dự kiến `https://an-choi-lookup.keniz1991.workers.dev/`, thay MAPS_LOOKUP_ENDPOINT nếu khác trong worker/page.html rồi tái tạo trang GitHub Pages/standalone bằng scripts hiện có. Hai origin được phép theo repo hiện hành. Chỉ sau khi Worker thử thành công mới phát hành frontend.
4. Hạn chế lạm dụng: kiểm tra origin, limit 10 request/phút/IP, limit 10 lượt truy vấn mới/phút chung theo vùng, tối đa hai yêu cầu Serper mỗi lần tra, cache dương 1 giờ. CORS không phải xác thực và rate limit theo vùng không phải hạn mức toàn cầu; theo dõi quota, đặt giới hạn chi phí tại provider nếu có. Không tự dùng nhiều lần hoặc tự gọi khi gõ văn bản.
5. Xác minh thực tế một link rút gọn, một link q=..., địa điểm trùng tên, link chỉ có tọa độ, hết quota/lỗi mạng, iPhone, và URL Pages chính thức; hủy form thử, không ghi bản ghi thật. Nếu thiếu thông tin hoặc điều khoản không cho lưu, không tự triển khai tính năng lưu trường đó.

## Kiểm thử địa phương
```
node lookup-worker/test.mjs
node lookup-worker/test-ui.mjs
```
Các test sử dụng kết quả API giả, không tạo lượt Serper, không chạm D1. test-ui mô phỏng DOM và sự kiện dán, không phải kiểm thử trên iPhone thật. Kiểm thêm cú pháp JS trong worker/page.html, docs/index.html, index.html. Bản standalone chỉ đọc thông tin trực tiếp trong URL, không gọi mạng tra cứu Google. Tất cả mã vẫn ở bản thử, chưa commit/deploy.

## Firecrawl dự phòng — đề xuất 02/01/2027

Mặc định TẮT; không gửi bất kỳ dữ liệu nào sang Firecrawl nếu thiếu công tắc, API key hoặc binding giới hạn. Chỉ khi bấm nút tra cứu Google Maps (không tự chạy khi dán link) và kết quả Serper còn thiếu hoặc mơ hồ, thử tối đa một truy vấn web Firecrawl v2. Chỉ gửi tên địa điểm công khai và tên tỉnh/thành nhận diện được; không gửi link Google Maps, tọa độ, dữ liệu danh sách hay ghi chú riêng. Kết quả có tên khớp và địa chỉ được nêu rõ mới trở thành ứng viên, phải chọn thủ công, không đoán tọa độ. Giờ mở cửa/giá có nguồn là gợi ý kiểm tra, không phải xác nhận.

Kiểm thử: `node lookup-worker/test-firecrawl.mjs` (mock, không gọi API thật).
Trước khi kích hoạt: xác minh tài khoản Firecrawl dùng API có hạn mức miễn phí, không tự nạp/vượt gói; đặt secret `FIRECRAWL_API_KEY` trong Cloudflare Worker **an-choi-lookup**, và chỉ sau khi duyệt đặt `FIRECRAWL_ENABLED=1`. Không sao chép token OAuth ChatGPT. Binding `FIRECRAWL_LIMITER` giới hạn 2 lần/phút tại từng vùng; đây không phải hạn mức toàn cầu. Firecrawl được giới hạn 2,8 giây, không retry và lỗi không làm mất kết quả Serper. Tắt bằng bỏ cờ hoặc khóa; không thu phí thêm, không triển khai khi chưa xác minh chi phí. Tài liệu API: https://docs.firecrawl.dev/api-reference/endpoint/search.
