# Task Plan: {Task ID hoặc slug} — {Tên công việc dễ hiểu}

- **Phase:** {Liên kết tới README của phase; bỏ dòng nếu task không thuộc phase}.
- **Task:** {ID/slug và mô tả ngắn}.
- **Trạng thái phê duyệt:** {Chờ duyệt / Đã duyệt theo quyết định thực tế trong chat}.
- **Phạm vi và đầu vào:** {Thay đổi của task, dependency và nguồn tham chiếu; bỏ dòng nếu đã rõ từ metadata trên}.

{Open with a short paragraph: what the system does today → what this task changes → the expected outcome. Write in the user's language. A “Summary” label is optional; the explanation is required.}

{For a workflow with multiple steps, add one line showing input → main actions → outcome. Omit it when it adds no clarity.}

### Thuật ngữ

{Keep this optional glossary only when readers need a reference. Otherwise remove this heading and table. Explain technical terms at first use in the body; a glossary does not replace those explanations.}

| Thuật ngữ | Nghĩa và vai trò trong task |
|---|---|
| {Thuật ngữ thực sự cần giải thích} | {Định nghĩa, phân biệt với tên dễ nhầm nếu cần} |

## 1. Mục tiêu & Tiêu chí nghiệm thu

**Mục tiêu:** {Kết quả công việc mang lại, viết bằng ngôn ngữ dễ hiểu}.

**Tiêu chí nghiệm thu:**

1. {Hành vi hoặc kết quả có thể quan sát và kiểm tra}.
2. {Điều kiện đạt tiếp theo nếu cần}.

{Group requirements under headings that describe behavior. Keep one requirement per sentence. Give each group observable acceptance criteria: what a reviewer does and what they should see. Explain any necessary technical term where first used.}

## 2. Giải pháp đề xuất & Điểm tích hợp

- **Cách thực hiện:** {Làm gì và vì sao chọn cách này}.
- **Phần dùng lại hoặc mở rộng:** {Thành phần đã đối chiếu với source}.
- **Lựa chọn cần cân nhắc:** {Include alternatives only when an actual decision requires approval; otherwise omit this item}.

{Include reasons only when they help evaluate a decision and are grounded in source material. Label inferences explicitly. Put implementation detail here rather than packing it into the opening or acceptance criteria. Keep this section's existing structure.}

{Nếu nhiều lớp cùng xử lý/kiểm dữ liệu, chỉ rõ lớp nào chịu trách nhiệm, đọc dữ liệu từ đâu và kiểm vào lúc nào. Phân biệt kiểm contract với kiểm trạng thái hiện tại hoặc boundary mới; không lặp một validator chỉ vì có nhiều tầng}.

### Thuật toán & kỹ thuật sử dụng

- {Tên thuật toán hoặc kỹ thuật thực sự đề xuất/dùng lại trong task}.

{Liệt kê tên; bỏ tiểu mục nếu không áp dụng. Giữ nguyên các phần giải pháp khác; không bắt buộc thêm lý do/so sánh cho từng dòng}.

{Với logic cần làm rõ, bổ sung gần danh sách hoặc trong phần giải pháp liên quan: đầu vào cần thiết → công thức/điều kiện/các bước → kết quả và xử lý khi không thỏa. Chọn công thức, nếu/thì, bảng quyết định hoặc giả mã tùy trường hợp; không bắt buộc diễn giải mọi kỹ thuật. Không tự đặt ngưỡng hoặc chính sách chưa có căn cứ}.

{Câu hỏi còn mở, nếu có: `[Cần chốt] {Vấn đề} — {ảnh hưởng}, {bằng chứng/cách chốt}, {có chặn task này hay thuộc dependency sau}`. Đọc source trước; không biến mọi chi tiết triển khai thành câu hỏi cần người dùng duyệt}.

## 3. Các bước thực hiện tuần tự

1. **{Tên bước}:** {Hành động và kết quả mong đợi}.
2. **{Tên bước}:** {Hành động tiếp theo}.
3. **Xác minh:** {Các kiểm tra cần chạy sau khi thay đổi}.

## 4. Các file dự kiến thay đổi

| File / thư mục | Thay đổi | Mục đích |
|---|---|---|
| {Đường dẫn thực tế hoặc đường dẫn mới đề xuất} | {Tạo mới / Sửa} | {Lý do thay đổi} |

## 5. Xử lý trường hợp ngoại lệ & Rủi ro

| Tình huống | Cách xử lý |
|---|---|
| {Lỗi hoặc trường hợp biên liên quan tới task} | {Hành vi mong đợi; cách giữ dữ liệu hoặc phục hồi nếu cần} |

## 6. Kịch bản nghiệm thu

{Ghi lệnh thực tế trong code block đúng shell, kèm kết quả kỳ vọng. Nếu công cụ chưa tồn tại, mô tả kịch bản trước và bổ sung lệnh sau khi có; không tạo lệnh giả để điền mẫu}.

- **Kiểm tra:** {Hành động}.
- **Kỳ vọng:** {Điều kiện đạt}.
- **Bằng chứng:** {Test/command/manual check thực tế hoặc kịch bản dự kiến được ghi rõ; kết quả nào phải kiểm bằng dependency thật}.

## 7. Kết quả thực thi

Chưa triển khai. Mục này sẽ được cập nhật sau khi thực hiện.

{Khi cập nhật: nêu thay đổi đã làm, lệnh/kết quả thực tế, mục chưa đạt hoặc chưa kiểm chứng và bước tiếp theo. Không ghi kết quả dự kiến thành kết quả đã đạt}.

{Trước khi hoàn tất draft: đối chiếu lại quyết định chat mới nhất, source/callers thật, scope/dependencies, ý nghĩa thuật ngữ và mapping tiêu chí→nghiệm thu. Không kế thừa kiến trúc hay số test từ mẫu chỉ vì mẫu dễ đọc}.
