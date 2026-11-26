# Ví dụ chọn và viết sơ đồ Mermaid

> Cách dùng: chỉ đọc phần liên quan khi viết diagram. Không tạo một trang ví dụ trong docs project; đặt sơ đồ cần thiết vào overview, containers, flow, data-model hoặc mechanism tương ứng. Đây là ví dụ hư cấu; source code project quyết định tên, trạng thái, nhánh lỗi và quan hệ. Các mẫu là những góc nhìn giản lược, không phải một đặc tả đầy đủ.
>
> Dự án minh họa: **ShopLite** (API bán hàng, giả định). Tên module, bảng, hàm đều là ví dụ.
> Xem trên GitHub, GitLab, VS Code (Markdown Preview), Obsidian hoặc https://mermaid.live để thấy sơ đồ được vẽ ra.

| Chuẩn | Dùng để | Mermaid hỗ trợ | Mục |
|---|---|---|---|
| Flowchart (ký hiệu gần ISO 5807) | Luồng xử lý, thuật toán, quyết định | `flowchart` | [1](#1-flowchart-ký-hiệu-gần-với-iso-5807) |
| UML | Sequence, Class, State, Activity... | `sequenceDiagram`, `classDiagram`, `stateDiagram-v2` | [2](#2-uml) |
| ERD | Quan hệ bảng database | `erDiagram` | [3](#3-erd) |
| C4 model | Kiến trúc 4 tầng: Context, Container, Component, Code | `C4Context`, `C4Container`, `C4Component` (experimental) | [4](#4-c4-model) |

Quy ước chung: mỗi sơ đồ một mục đích, một mức chi tiết; tối đa khoảng 10-15 node; mọi nhánh quyết định đều có nhãn và có đường ra; tên khớp với tên trong code.

---

## 1. Flowchart (ký hiệu gần với ISO 5807)

**Dùng khi:** mô tả luồng xử lý, thuật toán, pipeline, các điểm quyết định.

**Ký hiệu:** `([...])` bắt đầu/kết thúc · `[...]` bước xử lý · `{...}` quyết định · `[/.../]` vào/ra dữ liệu.

```mermaid
flowchart TD
    A([Bắt đầu: POST /orders]) --> B[/Nhận payload và token/]
    B --> C{Token hợp lệ?}
    C -- Không --> X1([Trả 401])
    C -- Có --> D{Payload hợp lệ?}
    D -- Không --> X2([Trả 400])
    D -- Có --> E{Key idempotency đã có?}
    E -- Có --> R1([Trả đơn cũ 200])
    E -- Không --> F[Giữ hàng trong transaction]
    F --> G{Đủ hàng?}
    G -- Không --> X3([ROLLBACK, trả 409])
    G -- Có --> H[Lưu đơn, COMMIT]
    H --> I[/Đẩy job order.created/]
    I --> R2([Trả 201])
```

**Mũi tên:** `-->` thường · `---` đường thẳng · `-.->` nét đứt (bất đồng bộ/tùy chọn) · `==>` nét đậm.

**Ví dụ liên kết flowchart (chỉ thêm khi trang đích thực sự tồn tại; khả năng click phụ thuộc viewer và cấu hình bảo mật):**

```mermaid
flowchart LR
    API[API] --> Inv[Inventory]
    click API href "modules/orders.md" "Xem module orders"
    click Inv href "modules/inventory.md" "Xem module inventory"
```

---

## 2. UML

### 2.1 Sequence: lời gọi theo thời gian

**Dùng khi:** thấy ai gọi ai, thứ tự, đường lỗi giữa các thành phần. Nên có `alt`/`opt`/`loop` cho lỗi, timeout, retry (chỉ vẽ cái có thật trong code).

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API
    participant Inv as Inventory
    participant DB
    participant Q as Queue

    Client->>API: POST /orders
    alt payload không hợp lệ
        API-->>Client: 400
    else hợp lệ
        API->>DB: BEGIN
        API->>Inv: reserve(items)
        alt hết hàng
            Inv-->>API: InsufficientStock
            API->>DB: ROLLBACK
            API-->>Client: 409
        else đã giữ hàng
            API->>DB: insert order, COMMIT
            API-)Q: order.created (bất đồng bộ)
            API-->>Client: 201
        end
    end
```

Mũi tên: `->>` gọi đồng bộ · `-->>` trả về · `-)` bất đồng bộ.

### 2.2 Class: kiểu và quan hệ

**Dùng khi:** mô tả kiểu dữ liệu, quan hệ giữa chúng (cũng dùng cho tầng Code của C4).

```mermaid
classDiagram
    class Order {
        +UUID id
        +OrderStatus status
        +int totalCents
        +transition(to OrderStatus) void
    }
    class OrderItem {
        +string sku
        +int qty
        +int unitPriceCents
    }
    class OrderStatus {
        <<enumeration>>
        pending
        paid
        shipped
        cancelled
    }
    Order "1" *-- "1..*" OrderItem : chứa
    Order --> OrderStatus : có trạng thái
```

### 2.3 State: vòng đời

**Dùng khi:** đối tượng có các trạng thái và quy tắc chuyển (đơn hàng, thanh toán, job).

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Paid: thanh toán xác nhận
    Pending --> Cancelled: khách hủy / hết hạn
    Paid --> Shipped: tạo vận đơn
    Shipped --> [*]
    Cancelled --> [*]
```

### 2.4 Activity: hoạt động có nhiều bên tham gia

Để tương thích với viewer của project, có thể dùng `flowchart` với `subgraph` làm làn (swimlane); ghi rõ đây là **xấp xỉ** UML Activity, không phải chứng nhận tuân thủ UML. Kiểm tra phiên bản viewer trước khi dùng cú pháp chuyên biệt khác.

```mermaid
flowchart TD
    subgraph Customer[Khách hàng]
        A([Bắt đầu]) --> B[Gửi đơn]
    end
    subgraph API[API]
        B --> C{Hợp lệ?}
        C -- Không --> X([Trả lỗi 400])
        C -- Có --> D[Giữ hàng và lưu đơn]
    end
    subgraph Worker[Worker]
        D --> E[Gửi email xác nhận]
        E --> F([Kết thúc])
    end
```

---

## 3. ERD

**Dùng khi:** mô tả bảng và quan hệ trong database. Ký hiệu quan hệ: `||` đúng một · `o|` không hoặc một · `}o` không hoặc nhiều · `}|` một hoặc nhiều.

```mermaid
erDiagram
    USER ||--o{ ORDER : "đặt"
    ORDER ||--|{ ORDER_ITEM : "gồm"
    PRODUCT ||--o{ ORDER_ITEM : "được đặt trong"

    USER {
        uuid id PK
        string email UK
    }
    ORDER {
        uuid id PK
        uuid user_id FK
        string status
        int total_cents
        string idempotency_key UK
    }
    ORDER_ITEM {
        uuid order_id PK, FK
        string sku PK, FK
        int qty
        int unit_price_cents
    }
    PRODUCT {
        string sku PK
        string name
        int available
    }
```

---

## 4. C4 model

Bốn tầng, **mỗi sơ đồ chỉ một tầng**: Context → Container → Component → Code. Cú pháp C4 native của Mermaid còn **experimental**: kiểm tra viewer của bạn có vẽ được không, nếu không thì dùng flowchart ở mục 4.5.

### 4.1 Tầng 1, System Context: hệ thống và thế giới bên ngoài

```mermaid
C4Context
    title System Context: ShopLite
    Person(customer, "Khách hàng", "Mua hàng qua web")
    Person(admin, "Admin", "Quản lý sản phẩm và đơn")
    System(shop, "ShopLite", "API đơn hàng và tồn kho")
    System_Ext(gateway, "Cổng thanh toán", "Thu tiền, gọi webhook")

    Rel(customer, shop, "Đặt hàng", "HTTPS")
    Rel(admin, shop, "Quản lý", "HTTPS")
    Rel(shop, gateway, "Tạo yêu cầu thanh toán", "HTTPS")
    Rel(gateway, shop, "Báo kết quả", "Webhook")
```

### 4.2 Tầng 2, Container: các đơn vị triển khai

```mermaid
C4Container
    title Containers: ShopLite
    Person(customer, "Khách hàng")
    System_Ext(gateway, "Cổng thanh toán")

    System_Boundary(b, "ShopLite") {
        Container(api, "API", "Node/TypeScript", "HTTP, stateless")
        Container(worker, "Worker", "Node/TypeScript", "Xử lý job nền")
        ContainerDb(db, "Database", "PostgreSQL 16", "Đơn hàng, tồn kho")
        ContainerQueue(q, "Queue", "Redis 7 / BullMQ", "Hàng đợi job")
    }

    Rel(customer, api, "Sử dụng", "HTTPS")
    Rel(api, db, "Đọc/ghi", "SQL")
    Rel(api, q, "Đẩy job", "BullMQ")
    Rel(worker, q, "Nhận job", "BullMQ")
    Rel(gateway, api, "Webhook", "HTTPS")
```

### 4.3 Tầng 3, Component: bên trong một container

```mermaid
C4Component
    title Components: API container
    Container_Boundary(api, "API") {
        Component(routes, "Routes", "Express", "Handler HTTP")
        Component(orders, "Orders service", "TypeScript", "Vòng đời đơn hàng")
        Component(inv, "Inventory client", "TypeScript", "Giữ hàng")
    }
    ContainerDb(db, "Database", "PostgreSQL 16")

    Rel(routes, orders, "gọi")
    Rel(orders, inv, "reserve()")
    Rel(inv, db, "SELECT ... FOR UPDATE", "SQL")
```

### 4.4 Tầng 4, Code

Dùng `classDiagram` (xem mục 2.2) cho một component quan trọng. Thường chỉ cần khi thật sự cần giải thích; đa số dự án dừng ở tầng 3.

### 4.5 Phương án dự phòng: flowchart nếu viewer không hỗ trợ C4 native

Giữ nguyên ý nghĩa tầng Container, ghi rõ trong tiêu đề đây là biểu diễn bằng flowchart.

```mermaid
flowchart LR
    Customer([Khách hàng])
    Gateway[/Cổng thanh toán: hệ thống ngoài/]
    subgraph ShopLite[ShopLite: tầng Container, biểu diễn bằng flowchart]
        API[API<br/>Node/TypeScript]
        Worker[Worker<br/>Node/TypeScript]
        DB[(PostgreSQL 16)]
        Q[(Redis / BullMQ)]
    end
    Customer -->|HTTPS| API
    API -->|SQL| DB
    API -->|đẩy job| Q
    Worker -->|nhận job| Q
    Gateway -->|webhook| API
```

---

## Chọn sơ đồ nào?

| Câu hỏi cần trả lời | Dùng |
|---|---|
| Hệ thống nằm ở đâu trong thế giới bên ngoài? | C4 Context |
| Gồm những thứ gì chạy riêng, nói chuyện ra sao? | C4 Container |
| Một request đi qua ai, lỗi thì sao? | Sequence |
| Logic rẽ nhánh, thuật toán, pipeline | Flowchart |
| Đối tượng có những trạng thái nào? | State |
| Dữ liệu lưu thế nào, bảng nào liên quan? | ERD |
| Kiểu dữ liệu và quan hệ trong code | Class |
## Kiểm tra trước khi công bố

- Chọn một câu hỏi và một mức chi tiết; không tạo đủ mọi loại cho đủ bộ.
- Đối chiếu thứ tự kiểm tra, nhánh lỗi, state transition và cardinality giữa sơ đồ, văn bản và source.
- Các mẫu trên không chứng minh enqueue thành công, retry hay hoàn tiền; không suy diễn thêm guarantee.
- Mũi tên nét đứt không tự mang nghĩa async: giữ một quy ước và ghi chú khi có thể hiểu nhầm.
- Với viewer toolkit, link flowchart dùng #doc=modules/<slug>.md; với Markdown thông thường dùng đường dẫn tương đối từ trang đang viết. Luôn có link Markdown bên cạnh nếu click không hoạt động. Không đổi securityLevel chỉ để bật click.
- Kiểm tra render bằng đúng viewer/phiên bản đích khi có công cụ. Nếu chưa render, báo rõ chỉ đã kiểm tra nội dung/cú pháp bằng đọc, không nói đã render thành công.

Tài liệu cú pháp chính thức: [flowchart](https://mermaid.js.org/syntax/flowchart.html), [C4](https://mermaid.js.org/syntax/c4.html). Khả năng hỗ trợ phụ thuộc phiên bản viewer; ưu tiên flowchart theo từng tầng C4 khi chưa kiểm tra native C4.
