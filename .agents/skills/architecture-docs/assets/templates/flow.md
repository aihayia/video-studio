> Status: <partial|implemented> · Last verified: <revision or unknown> · Entry: <path:symbol>

# Flow: <Hành động người dùng hoặc pipeline>

## Luồng tổng thể

<Nêu trigger thật, rồi các bước chính đến kết quả quan sát được. Có thể dùng chuỗi mũi tên, danh sách đánh số hoặc sơ đồ; không bắt mọi flow theo cùng số bước.>

1. <Đầu vào → thành phần xử lý → đầu ra> — <path:symbol>; <sync/async hoặc job/RPC nếu liên quan>.
2. <Bước tiếp theo trong source> — <path:symbol>; lỗi → <hành vi thực đã quan sát>.
3. <Kết quả trả về hoặc trạng thái cuối> — <path:symbol>.

## Vì sao cần từng bước

| Bước | Mục đích cụ thể | Trạng thái / giới hạn |
|---|---|---|
| <Bước trong luồng trên> | <Năng lực/invariant cung cấp hoặc lỗi cụ thể ngăn được> | <Đã có / một phần; giới hạn có bằng chứng> |

<Giải thích chức năng quan sát được; không bịa lý do lịch sử tác giả chọn thiết kế. Nếu chưa có căn cứ, ghi chưa rõ. Không lặp một validator chỉ vì overview có hai ô liền nhau; nêu boundary khác nhau nếu cần kiểm lại.>

<Luồng đích chưa triển khai đặt ở planning và liên kết từ đây. Không nhận các bước dự kiến là runtime đã chạy. Link mechanism cho kỹ thuật khó hiểu; chỉ thêm sequence diagram khi cần làm rõ timing.>
