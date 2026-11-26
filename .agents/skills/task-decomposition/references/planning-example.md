# Planning example

Fictional scope and paths; adapt after inspecting the target project. This demonstrates when detail is introduced, not a fixed technology choice.

## Initial implementation-plan.md

# Implementation plan
Scope: customers can place and later cancel unpaid orders.

| Phase | Outcome | Depends on | Acceptance / verification | Status |
|---|---|---|---|---|
| PH01 | Create an order without overselling | None | Concurrent-order integration scenario | planned |
| PH02 | Cancel an unpaid order and restore stock | PH01 | Cancellation and retry scenarios | planned |

Open decision: payment provider is not selected; it does not block PH01.

Stop here during roadmap creation: no task backlog, future algorithms or file lists.

## Only after user says: implement PH01

Add under PH01:
- [ ] T01: reserve stock and persist an order atomically; concurrent requests cannot oversell.
- [ ] T02: expose order creation through the API; validate input and return documented failures. Depends on T01.

Do not decompose PH02.

## Immediately before T01

Use [the task template](../assets/task-plan-template.md). The following is a fictional example of the readable layout, not a new task or an approved implementation.

# Task Plan: T01 — Giữ hàng khi tạo đơn

- **Phase:** PH01 — Tạo đơn hàng (trong plan thực tế, liên kết tới README của phase).
- **Task:** T01 — Giữ đủ số lượng hàng trước khi xác nhận đơn.
- **Trạng thái phê duyệt:** Chờ duyệt.

## 1. Mục tiêu & Tiêu chí nghiệm thu

**Mục tiêu:** Nhiều người đặt cùng lúc vẫn không bán vượt số hàng còn lại.

**Tiêu chí nghiệm thu:**

1. Đủ hàng: tạo đơn và trừ đúng số lượng trong cùng giao dịch.
2. Thiếu hàng: báo lỗi, không tạo đơn hoặc trừ hàng một phần.
3. Hai yêu cầu cùng mua món cuối: chỉ một yêu cầu thành công.

## 2. Giải pháp đề xuất & Điểm tích hợp

- Dùng lại giao dịch cơ sở dữ liệu hiện có.
- Khóa các mặt hàng theo cùng một thứ tự để các yêu cầu đồng thời không ghi đè số lượng của nhau.
- Gộp những dòng có cùng mã hàng trước khi kiểm tồn kho.

### Thuật toán & kỹ thuật sử dụng

- Giao dịch cơ sở dữ liệu.
- Khóa hàng theo thứ tự nhất quán.
- Gộp dòng theo mã hàng.

**Logic giữ hàng:** Sau khi gộp số lượng theo mã hàng và khóa các hàng trong cùng giao dịch, nếu mọi mặt hàng đều có `tồn_kho ≥ số_lượng_yêu_cầu` thì trừ số lượng và tạo đơn. Nếu có bất kỳ mặt hàng nào thiếu thì hoàn tác giao dịch, không tạo đơn hoặc giữ hàng một phần. Đây chỉ là logic của ví dụ; không áp chính sách này cho task khác.

## 3. Các bước thực hiện tuần tự

1. Viết kiểm tra cho đủ hàng, thiếu hàng và hai yêu cầu đồng thời.
2. Bổ sung bước giữ hàng trong luồng tạo đơn.
3. Kiểm tra lỗi giữa chừng hoàn tác toàn bộ giao dịch.

## 4. Các file dự kiến thay đổi

| File minh họa | Thay đổi | Mục đích |
|---|---|---|
| src/orders/service.ts | Sửa | Gọi bước giữ hàng khi tạo đơn |
| src/inventory/repo.ts | Sửa | Khóa và cập nhật số lượng |
| tests/order-creation.test.ts | Tạo mới | Kiểm đủ/thiếu hàng và mua đồng thời |

These paths are fictional. Verify actual definitions and callers before using them in a real plan.

## 5. Xử lý trường hợp ngoại lệ & Rủi ro

| Tình huống | Cách xử lý |
|---|---|
| Số lượng bằng0 hoặc âm | Từ chối trước khi giữ hàng |
| Thiếu một mặt hàng | Hoàn tác cả đơn, không giữ phần còn lại |
| Gửi lại cùng yêu cầu | Dùng quy tắc chống tạo trùng đã được dự án chấp thuận |

## 6. Kịch bản nghiệm thu

- Chạy các bài kiểm tra tạo đơn bằng lệnh thực tế của repository.
- Chạy hai yêu cầu đồng thời mua sản phẩm còn1 đơn vị; kỳ vọng chỉ một đơn được tạo.
- Gây lỗi sau bước giữ hàng; kỳ vọng số lượng hàng được khôi phục.

No repository test command has been supplied in this fictional example; do not invent one.

## 7. Kết quả thực thi

Chưa triển khai. Cập nhật kết quả kiểm tra và giới hạn còn lại sau khi thực hiện.

After saving, summarize the plan, link its real project path and ask: "Do you agree with this task plan?" Wait for explicit approval before implementing T01. Do not treat a request to implement PH01 as approval of this newly written plan. Record the approval after it arrives.

Record execution results and the next step in this task plan, separately from the proposed approach; update task status in the phase README. Write T02's plan at `tasks/order-creation/create-order-api/plan.md` only when it becomes current, then ask for its approval. Material plan changes require renewed approval. A direct request to fix a small bug creates neither this checklist nor a task file unless the user explicitly requests tasks.

The general form is `docs/planning/tasks/<phase>/<task>/plan.md`; phase/task IDs or descriptive slugs vary by project. No task details or execution logs go into the main implementation plan.

