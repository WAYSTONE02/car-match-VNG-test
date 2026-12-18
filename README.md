# Bãi Xe Vui – Builder (LA-317029)

Làm lại cơ chế chính của *Car Match – Traffic Puzzle* (Grand Games) dưới tên riêng *Bãi Xe Vui*, bằng TypeScript + Canvas 2D, phong cách hoạt hình, 5 màn khó dần, có solver kiểm tra màn.

**Chơi:** https://waystone02.github.io/car-match-VNG-test/ · **Mã nguồn:** https://github.com/WAYSTONE02/car-match-VNG-test · **Nhật ký AI:** `<link bảng tính nhật ký AI, điền khi nộp>`

**Luật:** mỗi xe chiếm 1 ô, bãi có tường, lối ra ở cạnh dưới. Chạm xe: nếu có đường qua các ô trống tới lối ra thì xe tự chạy ra rồi vào bãi chờ; đủ 3 xe cùng màu thì biến mất. Hộp **?** là xe giấu màu, lộ màu khi có đường ra. Thắng khi dọn sạch bãi; thua khi bãi chờ đầy. Có menu chính, chọn màn kèm sao, cách chơi, cài đặt (âm thanh, rung), tạm dừng, Chơi lại, Hoàn tác (phím Z, R, Esc, ←/→).

**Thêm màn:** tạo `levels/06.json`, không sửa code. Bản đồ vẽ bằng chữ: `#` tường, `.` ô trống, khoảng trắng là ngoài bãi, chữ hoa là xe (R đỏ, B xanh dương, G xanh lá, Y vàng, P tím, O cam, K hồng, T xanh ngọc), chữ thường là xe giấu màu.
```json
{ "name": "Màn 6", "slots": 7, "map": ["#RrB#", "#B#R#", "#bYY#", "..Y.."] }
```
File sai (màu không chia hết cho 3, xe bị tường nhốt, ký tự lạ…) được báo lỗi rõ ràng ngay trong game và trong `npm test`.

## 1. Chọn game nào, vì sao?

Car Match. Chỉ cần chạm nên dễ làm cho mượt, nhưng bãi chờ giới hạn biến thứ tự lấy xe thành quyết định thật, đủ để màn 5 phải tính. Luật gọn nên viết được solver, và màn là một bản đồ chữ nên thêm màn tại chỗ mất vài phút. Block Out! bị loại vì kéo khối nhiều ô có va chạm tốn thời gian nhất trong 72 giờ; Maze Out! gần như luôn giải được nên khó tạo độ khó.

## 2. Làm được gì, chưa làm được gì?

Làm được: lõi luật tách riêng trong `src/core/` (tìm đường BFS, bãi chờ, thắng/thua), 18 test Vitest; solver và trình tô màu màn; hoạt ảnh xe chạy theo đường trong bãi rồi xuống bãi chờ, nhiều xe chạy cùng lúc, bãi chờ trượt nhường chỗ, bộ ba nảy lên nổ sao, hộp ? vỡ vụn gỗ; âm thanh tự tổng hợp; chạy trên điện thoại và máy tính. Mọi màn mở sẵn để người chấm vào thẳng màn 5.

Chưa làm / khác game gốc: chưa có các nút trợ giúp (xáo, nam châm, thêm ô); xe đi theo đường ngắn nhất nhưng chưa có đường cong mượt ở góc rẽ; chưa có xe đặc biệt hay giới hạn thời gian; màn 2–5 mới được thử bằng solver và vài lượt chơi, chưa có người chơi thật thử nhiều.

## 3. Màn 5 khó hơn màn 1 ở chỗ nào?

| Màn | Điểm nhấn | Xe / màu | Hộp ? | Ô chờ | Thắng khi chạm bừa |
| --- | --- | --- | --- | --- | --- |
| 1 Làm quen | Dạy chạm và gom 3, có mũi tên chỉ xe đầu tiên | 6 / 2 | 0 | 7 | 100% |
| 2 Hộp bí ẩn | Dạy hộp ?, bãi chờ chỉ 5 ô | 9 / 3 | 3 | 5 | 70.6% |
| 3 Ngôi nhà | Mọi xe phải qua một cửa duy nhất | 27 / 4 | 0 | 7 | 52.3% |
| 4 Ngã tư | 4 nhánh hai làn dồn về một ngã tư | 30 / 4 | 0 | 7 | 29.9% |
| 5 Lâu đài | Hai tháp canh đầy hộp ?, mỗi màu 6–15 xe | 48 / 5 | 14 | 7 | 3.0% |

Mọi lời giải dài đúng bằng số xe (mỗi chạm đưa một xe ra), nên "số bước tối thiểu" không phân biệt được độ khó. Solver đo tỉ lệ thắng khi chạm ngẫu nhiên vào xe ra được: càng thấp càng phải tính trước. Các núm độ khó: tường tạo hàng xe sâu và chỗ thắt (cửa, ngã tư), thêm xe (6 → 48; một màu có thể có 6, 9, 15 xe như game gốc), thêm màu, bớt ô chờ, và hộp ? giấu thông tin. Mỗi màn thêm đúng một ý mới; hộp ? được dạy ở màn 2 rồi mới dồn vào màn 5. Test tự kiểm tra tỉ lệ thắng giảm dần qua 5 màn. Thước đo có điểm mù: người chơi bừa không bị ảnh hưởng bởi hộp ?, nên với người có suy nghĩ, màn 2 và 5 khó hơn con số trong bảng. Khuôn tường do AI đề xuất và mình duyệt (`tools/templates/`); `npm run generate` tô màu và chỉ giữ cách tô có tỉ lệ thắng nằm trong khoảng mong muốn.

## 4. Thêm 1 tuần thì làm gì trước?

Cho người thật chơi và ghi lại chỗ họ thua, vì "thắng khi chạm bừa" chỉ là thước đo gần đúng. Sau đó thêm các nút trợ giúp như game gốc (cũng là chỗ để cân bằng độ khó), rồi dùng trình tô màu tạo một dải 30 màn có đường cong độ khó đều.

---

Chạy: `npm install` → `npm run dev`. Kiểm tra: `npm test`, `npm run solve`. Build: `npm run build`. Hình vẽ bằng Canvas, không dùng ảnh. Font [Baloo 2](https://github.com/EkType/Baloo2) (SIL Open Font License 1.1), cài qua `@fontsource/baloo-2`.
