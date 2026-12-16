# Car Match – Builder (LA-317029)

Dựng lại cơ chế chính của *Car Match – Traffic Puzzle* bằng TypeScript + Canvas 2D, phong cách hoạt hình cho trẻ em, 5 màn khó dần, có solver kiểm tra màn.

**Chơi:** `<link GitHub Pages>` · **Mã nguồn:** `<link repo>` · **Nhật ký AI:** [AI_LOG.md](AI_LOG.md)

Luật: chạm xe, xe chạy thẳng theo mũi tên nếu không có xe chắn rồi vào hàng chờ; đủ 3 xe cùng màu thì biến mất. Thắng khi dọn sạch bãi. Thua khi hàng chờ đầy hoặc không xe nào chạy ra được. Có menu chính, chọn màn (kèm sao), cách chơi, cài đặt (âm thanh, rung, xóa tiến độ), tạm dừng, Chơi lại, Hoàn tác (phím Z, R, Esc, ←/→). Thắng không hoàn tác được 3 sao, hoàn tác 1–2 lần được 2 sao.

## 1. Chọn game nào, vì sao?

Car Match. Chỉ cần chạm nên dễ làm cho mượt, nhưng hàng chờ giới hạn biến thứ tự rút xe thành quyết định thật, đủ để màn 5 phải tính. Luật đủ gọn để viết solver, và một màn chỉ là danh sách xe nên thêm màn tại chỗ mất vài phút. Block Out! bị loại vì kéo khối nhiều ô có va chạm là phần tốn thời gian nhất trong 72 giờ; Maze Out! gần như luôn giải được nên khó tạo độ khó.

## 2. Làm được gì, chưa làm được gì?

Làm được:
- Lõi luật tách riêng (`src/core/`), không phụ thuộc đồ họa; 16 test Vitest.
- 5 màn trong `levels/*.json`; game tự nạp mọi file trong thư mục, thêm `06.json` là có màn 6, không sửa code. File sai được báo lỗi rõ ràng (xe chồng nhau, ra ngoài lưới, màu không chia hết cho 3).
- Solver (`npm run solve`): giải được không, một lời giải, số trạng thái, tỉ lệ thắng khi chơi bừa. Test tự chạy solver trên mọi màn.
- Trình sinh màn (`npm run generate`) lọc màn giải được theo khoảng độ khó.
- Chơi được trên điện thoại và máy tính; xe bị chắn thì rung, bấm còi, xe chắn nhấp nháy; gom 3 bắn sao, thắng có pháo giấy; âm thanh tự tổng hợp bằng Web Audio.
- Mọi màn đều mở sẵn để người chấm vào thẳng màn 5; tiến độ và sao lưu trong trình duyệt.

Chưa làm / khác game gốc:
- Xe chỉ chạy thẳng ra mép bãi, không đi vòng theo đường như bản gốc.
- Xe bay theo đường cong vào bãi chờ, chưa có hoạt ảnh chạy trên đường; âm thanh chỉ là tiếng bíp tổng hợp.
- Chưa có xe đặc biệt, chướng ngại, giới hạn thời gian.
- Màn 2–5 do trình sinh màn tạo rồi chọn theo số liệu, chưa được người chơi thật thử nhiều.

## 3. Màn 5 khó hơn màn 1 ở chỗ nào?

| Màn | Lưới | Xe / màu | Ô chờ | Thắng khi chạm bừa | Trạng thái thua |
| --- | --- | --- | --- | --- | --- |
| 1 Làm quen | 4×4 | 6 / 2 | 7 | 100% | 0 |
| 2 Bị chặn | 5×5 | 9 / 3 | 7 | 100% | 0 |
| 3 Hàng chờ chật | 6×6 | 12 / 4 | 6 | 54.9% | 45 |
| 4 Cùng màu bị chôn | 6×7 | 15 / 5 | 6 | 23.4% | 212 |
| 5 Thử thách | 7×8 | 18 / 6 | 5 | 2.3% | 63 |

Mọi lời giải dài đúng bằng số xe (mỗi chạm đưa một xe ra), nên "số bước tối thiểu" không phân biệt được độ khó. Thay vào đó solver đo tỉ lệ thắng khi chạm ngẫu nhiên vào xe chạy được: càng thấp thì càng phải tính trước. Bốn núm tăng độ khó: bớt ô chờ (7 → 5), thêm màu (2 → 6), chuỗi xe chắn sâu hơn, và đặt xe thứ ba của một màu ở chỗ khó lấy. Màn 1 không thể thua; màn 5 chạm bừa chỉ thắng khoảng 2 lần trên 100.

## 4. Thêm 1 tuần thì làm gì trước?

Đưa người thật chơi 5 màn và ghi lại chỗ họ thua, vì "thắng khi chạm bừa" chỉ là thước đo gần đúng. Sau đó thêm đường đi vòng cho xe (luật gốc), rồi thêm chỉ số độ khó thứ hai: số lần rẽ nhánh "sai là thua" trên lời giải, và dùng trình sinh màn tạo một dải 30 màn có đường cong độ khó đều.

---

Chạy: `npm install` → `npm run dev`. Kiểm tra: `npm test`, `npm run solve`. Build: `npm run build` (ra `dist/`). Hình vẽ bằng Canvas, không dùng ảnh. Font: [Baloo 2](https://github.com/EkType/Baloo2) (SIL Open Font License 1.1), cài qua gói npm `@fontsource/baloo-2`.
