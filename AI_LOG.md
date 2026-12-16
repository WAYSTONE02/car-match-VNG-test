# Nhật ký dùng AI

| Việc | Công cụ | AI làm gì | Bạn phải sửa gì |
| --- | --- | --- | --- |
| Đọc đề, so sánh 3 game, lập kế hoạch | Claude | Tóm tắt đề, bảng so sánh luật/độ khó, đề xuất Car Match, khung 5 màn, lịch 72h | Luật AI mô tả chưa kiểm chứng; tự chơi game gốc và xác nhận lại luật |
| Lõi luật (`src/core/rules.ts`) | Claude | Viết `applyTap`, kiểm tra đường thoát, gom 3, thắng/thua, validator | Validator ban đầu dừng ở lỗi đầu tiên nên bỏ sót lỗi của xe sau; test bắt được, đã sửa |
| Test Vitest | Claude | Viết test cho chắn đường, gom 3, đầy hàng chờ, kẹt xe | |
| Solver (`src/core/solver.ts`) | Claude | DFS ghi nhớ theo tập xe đã ra, đếm trạng thái, chơi ngẫu nhiên | Nhận ra số bước tối thiểu luôn bằng số xe nên đổi thước đo sang tỉ lệ thắng khi chơi bừa |
| Sinh 5 màn (`tools/generate.ts`) | Claude | Sinh màn ngẫu nhiên, lọc theo khoảng tỉ lệ thắng và số xe bị chắn | Màn 2 lúc đầu không có xe bị chắn; thêm tham số `--blocked` |
| Giao diện Canvas (`src/main.ts`) | Claude | Vẽ bãi, xe, hàng chờ, hoạt ảnh bay/gom/rung, màn hình thắng thua | Lỗi bán kính âm khi xe co lại làm dừng vòng vẽ, canvas trắng; sửa và đặt `requestAnimationFrame` lên đầu |
| Đồ họa hoạt hình (`src/ui/draw.ts`, `style.css`) | Claude | Vẽ xe có bánh, đèn, kính; bãi viền cỏ; khay bãi chờ; hạt sao, pháo giấy; nút nổi khối | Font Fredoka đầu tiên không có dấu tiếng Việt; đổi sang Baloo 2. Tên màn bị cắt trên điện thoại và nút Hoàn tác giống nút Chơi lại; sửa sau khi xem ảnh chụp |
| Menu và âm thanh (`src/main.ts`, `src/ui/audio.ts`) | Claude | Menu chính, chọn màn có sao, cách chơi, cài đặt, tạm dừng; âm thanh Web Audio | |
| Kiểm thử bằng trình duyệt tự động | Claude + Playwright | Chơi hết 5 màn theo lời giải của solver, thử thua và hoàn tác | |
| README | Claude | Viết nháp 4 câu trả lời từ số liệu solver | _(tự đọc lại, sửa giọng văn của mình)_ |
