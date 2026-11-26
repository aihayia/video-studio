# Compact documentation examples

Read when generating a project documentation set. These fictional ShopLite examples demonstrate page depth and separation, not technologies or facts to copy. All symbols, revisions, guarantees and commands are illustrative. Verify replacements against target source. Example cross-page references are shown as text to avoid publishing nonexistent links. Use the bundled assets/templates for authoring.

## Reader navigation example

The project docs/README.md contains a short purpose and a table: understand the system -> architecture/overview.md; follow a flow -> its flow page; run locally -> guides/setup.md; diagnose an incident -> its runbook; look up configuration -> reference/config.md; see future work -> planning/implementation-plan.md when requested. Publish only links to pages that exist.

---

Example output: docs/architecture/overview.md

# Overview
> Status: implemented · Last verified: a1b2c3d

## Mục đích
API backend cho cửa hàng online: sản phẩm, giỏ hàng, đặt hàng, thanh toán.

## Actor
| Actor | Làm gì |
|---|---|
| Khách | Duyệt, đặt hàng qua web SPA |
| Admin | Quản lý sản phẩm, xem đơn |
| Cổng thanh toán (ngoài) | Gọi webhook khi thanh toán xong |

## Module
| Module | Nguồn | Trách nhiệm | Trang |
|---|---|---|---|
| orders | `src/orders/` | Vòng đời đơn hàng | modules/orders (modules/orders.md) |
| inventory | `src/inventory/` | Tồn kho, giữ hàng | modules/inventory (modules/inventory.md) |
| payments | `src/payments/` | Tích hợp cổng thanh toán | modules/payments (modules/payments.md) |

## Stack (kèm bằng chứng)
| Tầng | Công nghệ | Bằng chứng |
|---|---|---|
| Runtime | Node 20, TypeScript 5.4 | `package.json`, `.nvmrc` |
| DB | PostgreSQL 16 | `docker-compose.yml:db` |
| Queue | BullMQ trên Redis 7 | `src/queue/index.ts` |

```mermaid
flowchart LR
  SPA --> API
  API --> DB[(Postgres)]
  API --> Q[(Redis queue)]
  Q --> Worker
  Gateway[Cổng thanh toán] -->|webhook| API
```

---

Example output: docs/architecture/modules/orders.md

# Module: orders
> Status: implemented · Last verified: a1b2c3d · Source: `src/orders/`

## Vai trò
Sở hữu vòng đời đơn hàng. Tách riêng vì là nơi duy nhất được đổi trạng thái đơn.

## Thao tác chính
- `createOrder(userId, items)` ← `POST /orders`
- `cancelOrder(orderId)` ← `POST /orders/:id/cancel`

## Bảo đảm
| Bảo đảm | Mức | Bằng chứng |
|---|---|---|
| Không tạo đơn khi hết hàng | verified | `orders.test.ts: rejects when stock insufficient` |
| Tạo đơn idempotent theo `Idempotency-Key` | verified | `orders/service.ts:createOrder`, test cùng tên |
| Chuyển trạng thái chỉ theo máy trạng thái | assumed | chưa có test cho `shipped → pending` |

## Phụ thuộc / được dùng bởi
Gọi: `inventory.reserve`, `payments.createIntent`. Được gọi bởi: API routes.

## Phần nên tái sử dụng
`src/orders/state.ts:transition()` là nơi duy nhất kiểm tra chuyển trạng thái. Đừng viết lại.

## Giới hạn / chưa rõ
- Không thấy xử lý khi `emit(OrderCreated)` thất bại sau COMMIT (unverified).

---

Example output: docs/architecture/flows/flow-01-create-order.md

# Flow: tạo đơn hàng
> Status: implemented · Last verified: a1b2c3d · Entry: `src/api/orders.ts:createOrder`

```
1. validate(payload)            orders/schema.ts:parse        | lỗi → 400
2. user = verify(token)         auth/jwt.ts:verify            | lỗi → 401
3. dedupe(Idempotency-Key)      orders/service.ts:dedupe      | trùng → trả đơn cũ 200
4. BEGIN TX
   4.1 reserve(items)           inventory/service.ts:reserve  | thiếu hàng → 409, ROLLBACK
   4.2 insert(order)            orders/repo.ts:insert         | lỗi DB → 500, ROLLBACK
   COMMIT
5. enqueue(order.created)       queue/jobs.ts:orderCreated    | async; lỗi enqueue: KHÔNG THẤY XỬ LÝ (unverified)
6. return 201 {orderId}
```

Ghi chú: bước 4.1 dùng khóa dòng, xem mechanism (../mechanisms/inventory-reservation.md).

---

Example output: docs/architecture/mechanisms/inventory-reservation.md

# Mechanism: giữ hàng chống bán vượt
> Status: implemented · Last verified: a1b2c3d

## Chạy ở đâu
Bước 4.1 của create-order (../flows/flow-01-create-order.md), `inventory/service.ts:reserve`.

## Cách hoạt động
1. `SELECT ... FROM stock WHERE sku = ANY($1) ORDER BY sku FOR UPDATE`
2. Nếu có sku nào `available < qty` → ném `InsufficientStock`.
3. `UPDATE stock SET available = available - qty`.

## Tham số
Không có timeout khóa cấu hình (`lock_timeout` mặc định của DB). Sắp xếp theo `sku` để tránh deadlock giữa hai đơn.

## Chi phí
Đơn tranh cùng sku bị xếp hàng tuần tự. Hiệu năng **chưa đo**.

## Bằng chứng
`inventory/service.ts:reserve`, test `inventory.test.ts: concurrent reserves`.

---

Example output: docs/architecture/data-model/orders.md

# Data model: orders
> Status: implemented · Last verified: a1b2c3d

| Bảng | Khóa | Cột đáng chú ý | Bằng chứng |
|---|---|---|---|
| orders | `id` uuid | `status`, `total_cents`, `idempotency_key` UNIQUE | `migrations/003_orders.sql` |
| order_items | `(order_id, sku)` | `qty`, `unit_price_cents` | `migrations/003_orders.sql` |

## Bất biến
- `total_cents` = tổng `qty * unit_price_cents` (tính ở `orders/service.ts:total`, không có ràng buộc DB).
- `status` ∈ `pending | paid | shipped | cancelled`.

## Chuyển trạng thái
`pending → paid → shipped`; `pending → cancelled`. Không có đường quay lại.

---

Example output: docs/architecture/containers.md

# Containers
> Status: implemented · Last verified: a1b2c3d

| Container | Entry | Cổng | Ghi chú |
|---|---|---|---|
| api | `src/server.ts` | 8080 | HTTP, stateless |
| worker | `src/worker.ts` | - | Xử lý job email, đồng bộ kho |
| db | postgres:16 | 5432 | Nguồn dữ liệu chính |
| redis | redis:7 | 6379 | Queue, rate limit |

## Hợp đồng giữa các container
| Từ → Đến | Giao thức | Payload | Sync? | Khi lỗi | Bằng chứng |
|---|---|---|---|---|---|
| api → worker | BullMQ job `order.created` | `{orderId}` | async | retry 3 lần, backoff 5s, rồi vào dead-letter | `src/queue/jobs.ts:orderCreated` |
| gateway → api | HTTPS webhook | JSON + chữ ký HMAC | sync | trả 400 nếu sai chữ ký, gateway tự gọi lại | `src/payments/webhook.ts:verify` |

---

Example output: docs/architecture/decisions/ADR-001-use-postgres-row-locks.md

# ADR-001: Dùng khóa dòng Postgres để giữ hàng
> Status: accepted · Evidence: trao đổi với chủ dự án, 2026-03

## Bối cảnh
Cần chống bán vượt tồn kho, lưu lượng dự kiến thấp (< 50 đơn/phút), chỉ có một DB.

## Quyết định
Khóa dòng `SELECT ... FOR UPDATE` trong cùng transaction tạo đơn.

## Vì sao
Đơn giản, không thêm hạ tầng. (Lý do: **confirmed** bởi chủ dự án.)

## Phương án khác
Redis lock; tăng/giảm tồn kho bằng queue. Cả hai thêm phức tạp mà chưa cần ở quy mô này.

## Hệ quả
Không scale ngang tốt khi một sku bị tranh chấp cao. Xem lại nếu vượt ~500 đơn/phút.

---

Example output: docs/guides/setup.md

# Chạy local
Yêu cầu: Node 20 (`nvm use`), Docker.

1. `cp .env.example .env`
2. `docker compose up -d db redis`
3. `npm ci && npm run migrate`
4. `npm run dev` → http://localhost:8080/health trả `ok`

Chạy test: `npm test` (cần db đang chạy). Lỗi hay gặp: `ECONNREFUSED 5432` → quên bước 2.

---

Example output: docs/runbooks/queue-backlog.md

# Runbook: hàng đợi job ùn tắc
**Triệu chứng:** email xác nhận đến trễ, `GET /admin/queue` báo `waiting > 1000`.

**Kiểm tra theo thứ tự**
1. Worker còn sống không: `docker compose ps worker`
2. Redis còn bộ nhớ không: `redis-cli info memory`
3. Có job lỗi lặp không: xem dead-letter `order.created:failed`

**Xử lý**
- Worker chết → khởi động lại: `docker compose restart worker`
- Job lỗi lặp → sửa nguyên nhân trước, rồi mới `npm run queue:retry-failed`

**Báo lại khi:** backlog không giảm sau 15 phút.

---

Example output: docs/reference/config.md

# Biến môi trường
> Sinh từ `src/config.ts`; đừng sửa tay phần bảng.

| Biến | Bắt buộc | Mặc định | Ý nghĩa |
|---|---|---|---|
| `DATABASE_URL` | có | - | Chuỗi kết nối Postgres |
| `REDIS_URL` | có | - | Chuỗi kết nối Redis |
| `JWT_SECRET` | có | - | Ký token đăng nhập |
| `ORDER_RETRY_MAX` | không | 3 | Số lần retry job `order.created` |

