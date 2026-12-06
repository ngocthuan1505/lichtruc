# Lịch Trực Cư Xá

Web tĩnh bằng HTML/JavaScript chạy trên GitHub Pages. Dữ liệu dùng chung lưu trên Firebase Realtime Database (`cuxa_data`); thay đổi trên một thiết bị tự đồng bộ sang các thiết bị khác.

## Tính năng chính

- **4 khu vực làm việc rõ ràng**: `Lịch tuần`, `Lịch bận`, `Nhân sự`, `Thống kê`.
- **Spotlight hôm nay & chế độ "Tôi là"**: Xem nhanh các ca trực trong ngày, theo dõi tiến độ tuần và lọc tô sáng ca trực của bản thân.
- **Tối ưu di động & Dark Mode**: Giao diện thẻ ngày (`Thẻ ngày`) trên điện thoại, cột đầu tiên cố định khi cuộn bảng ngang, thanh điều hướng dưới cùng và hỗ trợ Giao diện Sáng / Tối.
- **Thuật toán xếp lịch công bằng**: Xử lý nợ/bù không cộng vào thành tích thường, tránh xếp liên tiếp 2 ngày hoặc lặp lại việc tuần trước, phân bổ ca vượt đều khi thiếu người, kiểm tra tính khả thi trước khi xếp.
- **Xuất ảnh Retina PNG thuần Canvas 2D**: Xem trước trong app, bật/tắt trạng thái hoàn thành, tải PNG chất lượng 2x hoặc chia sẻ trực tiếp trên điện thoại mà không phụ thuộc thư viện ngoài.
- **Đồng bộ an toàn**: Transaction kiểm tra phiên bản khi ghi Firebase, tự lưu nháp cục bộ khi xung đột hoặc mất mạng để tải JSON đối chiếu.

## Kiểm tra

Tại thư mục gốc, chạy bằng Node.js hoặc Bun:

```bash
node tests/sync.cjs
node tests/logic.cjs
node tests/upgrade.cjs
```

(Hoặc thay `node` bằng `bun`.) Kiểm thử chạy trên dữ liệu giả trong sandbox, không ghi lên Firebase thật.

## Triển khai

GitHub Pages phục vụ nhánh `main`, thư mục gốc. File `.nojekyll` giữ chế độ phục vụ file tĩnh.

## Giới hạn

- Chế độ công khai cho cư xá: không có đăng nhập/phân quyền quản trị, ai có đường link đều có thể đọc và sửa dữ liệu.
- Tối đa 25 thành viên và lưu tối đa 20 tuần lịch sử.
- Chưa kiểm thử cảm ứng trên iPhone thật.
