# KẾ HOẠCH TRIỂN KHAI – AI PROGRAMMING EXPLAINER VIDEO

> Tài liệu thiết kế và triển khai MVP | Phiên bản 1.5 — Scene-based Editor & Reusable Visual Library

## 1. Tổng quan dự án

### 1.1. Mục tiêu
Xây dựng quy trình sản xuất video giải thích kiến thức lập trình và công nghệ bằng AI kết hợp Programmatic Animation, lấy cảm hứng từ phương pháp diễn giải trực quan của 3Blue1Brown. AI nghiên cứu nội dung, thiết kế hình ảnh, xây dựng storyboard, lập trình chuyển động, kiểm tra và hoàn thiện video. Video thành phẩm phục vụ đăng tải và kiếm tiền trên YouTube, TikTok và Facebook.

### 1.2. Yêu cầu cốt lõi
- Hình ảnh và chuyển động đẹp, có nhận diện riêng.
- Animation giải thích bản chất kiến thức, không chỉ minh họa lời thoại.
- Nội dung chính xác về kỹ thuật; AI có thể sáng tạo phân cảnh và chuyển động mới.
- Tái sử dụng component, hiệu ứng và phương pháp diễn giải.
- Không phụ thuộc AI Generate Video; tối ưu chi phí và thời gian.
- Đảm bảo quyền sử dụng thương mại.
- Manim là engine mô phỏng kỹ thuật mặc định của MVP, không phải ràng buộc của toàn hệ thống; hỗ trợ mở rộng mà không giới hạn khả năng viết native code.

### 1.3. Phạm vi MVP
| Hạng mục | Phạm vi |
|---|---|
| Chủ đề | Lập trình, backend, database, thuật toán, AI |
| Video ngắn | 60–90 giây |
| Video dài | 5–12 phút, triển khai sau |
| Định dạng | 9:16 và 16:9 |
| Animation | 2D, 2.5D, 3D cơ bản |
| Điều khiển AI | Coding Agent + Skills |
| Render | Local; hybrid: live web + pre-rendered Manim |
| Giao diện chỉnh sửa | Scene-based Editor: Gallery, canvas đa layer, inspector, timeline project/scene, AI editing, audio riêng; không cần dashboard quản trị |
| Mức độ tự động | Bán tự động, có người duyệt |

MVP ưu tiên chất lượng video thành phẩm hơn mức độ tự động hóa.

### 1.4. Chiến lược tái sử dụng mã nguồn
Áp dụng **Architecture First, Selective Code Reuse**: giữ kiến trúc riêng, lấy trực tiếp code phù hợp từ OpenMontage và HyperFrames, sửa để khớp interface nội bộ và tự viết test cho implementation sau khi tích hợp. Không fork toàn bộ, không phụ thuộc workflow đóng của upstream, không bắt buộc mang theo test gốc hay phân tích toàn bộ repository trước khi triển khai.

## 2. Kiến trúc tổng thể

```mermaid
flowchart TD
    A[Input: Topic, Audience, Duration] --> B[Content Intelligence]
    B --> C[Creative Direction: Concept, Script, Storyboard]
    K[Knowledge Library] --> C
    C --> S[Engine-independent Storyboard]
    S --> R[Layer Manifest and Engine Selection]
    R --> D[Native Scene Development]
    L[Component Library] --> D
    D --> M[Manim Adapter - MVP]
    D --> X[Web Layer - HTML SVG JS]
    M --> E[Pre-rendered transparent artifacts]
    X --> W[Live web runtime: frame-driven]
    E --> V
    W --> V[Visual Video Editor: Timeline, Layers, Code, Audio]
    V --> T[Global timeline and external layer animation]
    T --> F[Quality Control]
    F -->|Repair| V
    V -->|Regenerate layer| D
    F -->|Approved| G[Post Production: Composition and Export]
    G --> H[Final MP4, Thumbnail, Title, Description]
```

OpenMontage là nguồn code cho pre-production; HyperFrames là nguồn code cho editor, không phải engine tạo animation. AI chịu trách nhiệm sáng tạo; Manim và web layer thực thi chuyển động. Knowledge Library cung cấp kinh nghiệm. Quality Control kiểm soát chất lượng. Không giới hạn AI trong tập hiệu ứng JSON cố định.

### 2.0. Hybrid Rendering và Two-level Animation

- **Live layer:** HTML/CSS/SVG/JS, GSAP; Three.js khi mở rộng. Giữ native source, thực thi trực tiếp theo frame trong preview và final compositor, không bắt buộc xuất MP4 trung gian.
- **Pre-rendered layer:** Manim, Blender (tương lai) xuất artifact có alpha; giữ native source để tái tạo. Không khóa vị trí hay chuyển động của toàn layer sau khi render.
- **Media layer:** ảnh, video, audio nhập từ bên ngoài hoặc được tạo trong pipeline.
- **Internal animation:** engine thực hiện chuyển động bên trong layer; **External animation:** editor/compositor thực hiện keyframe transform, opacity và timing của toàn layer. Hai cấp diễn ra đồng thời.
- AI và người dùng cùng điều khiển cả hai cấp thông qua source và project manifest. Không phải tạo lại toàn bộ video khi sửa một layer.
- Global timeline, hệ tọa độ composition và thứ tự layer thống nhất. Chỉ tổng hợp video hoàn chỉnh khi export (preview có thể dùng proxy/cache).

### 2.1. Engine Abstraction Layer

Tách pipeline sản xuất khỏi API của từng engine. Core quản lý brief, storyboard, simulation, timeline, artifact và review; adapter quản lý native source, dependency và render. Không tạo API đồ họa chung thay thế toàn bộ API Manim.

| Layer | Trách nhiệm | MVP |
|---|---|---|
| Core | Storyboard, timing, simulation, workflow | Có |
| Engine contract | Nhận render job hoặc cung cấp live frame runtime; trả diagnostics | Tối thiểu |
| Capability registry | Khai báo khả năng và giới hạn engine | Manim và web layer tối thiểu |
| Engine selector | Chọn engine theo yêu cầu scene, hỗ trợ override | Mặc định Manim, kiểm tra khả năng |
| Native implementation | Python scene, updater, custom animation; HTML/SVG/JS | Manim + web |
| Composition | Chồng layer, ghép artifact, âm thanh và chuyển cảnh | Compositor riêng + FFmpeg; thử nghiệm renderer web |
| Plugin discovery | Đăng ký adapter bổ sung | Thiết kế điểm mở rộng; chưa cần discovery động |

### 2.2. Engine Contract

Contract đề xuất, chưa phải API đã triển khai:

```python
from typing import Protocol

class EngineAdapter(Protocol):
    def capabilities(self) -> "EngineCapabilities": ...
    def validate(self, job: "RenderJob") -> "ValidationResult": ...
    def render(self, job: "RenderJob") -> "RenderResult": ...
```

- `RenderJob`: scene ID, engine ID, native entrypoint, asset references, render profile, thời lượng/timeline, seed nếu cần và output directory.
- `RenderResult`: trạng thái, đường dẫn video, duration thực tế, resolution, FPS, engine/version, diagnostics, manifest và cache key.
- Adapter chịu trách nhiệm kiểm tra entrypoint, gọi renderer và báo lỗi; không tự thay đổi ý đồ storyboard.
- Core không import `manim` trực tiếp. Native code có thể sử dụng toàn bộ tính năng của engine, kể cả custom shader nếu renderer hỗ trợ.

Với live layer, bổ sung contract runtime web `mount`, `seek(frame)`, `ready`, `dispose` (tên API đề xuất). Không ép live layer render ra file trung gian. Preview và export phải dùng cùng cách tính frame; chờ font, asset và runtime sẵn sàng trước khi capture. Adapter pre-rendered cung cấp artifact và ánh xạ frame nguồn; giữ source và cache key.

### 2.3. Capability Registry và lựa chọn engine

| Engine | Phù hợp | Trạng thái |
|---|---|---|
| Manim Community | Toán học, thuật toán, cấu trúc dữ liệu, sơ đồ động | MVP |
| Blender | Mô hình 3D, vật liệu, ánh sáng, mô phỏng nâng cao | Tương lai |
| Motion Canvas | Đồ họa 2D và animation TypeScript | Tương lai |
| Web layer (HTML/SVG/JS, GSAP khi cần) | Vector, UI, code và motion graphics | PoC/MVP tối thiểu |
| Remotion | UI, typography, React composition | Tùy chọn sau PoC |

Registry lưu engine ID, version, trạng thái cài đặt, capability theo renderer, giới hạn, render profiles và adapter entrypoint. Đây là metadata định hướng, không phải cam kết mọi tính năng đều chạy được. MVP dùng cấu hình tĩnh cho Manim và web layer; nếu scene cần tính năng chưa hỗ trợ, báo rõ để AI đổi thiết kế hoặc người dùng phê duyệt phương án khác. Không tự động đổi engine chưa cài đặt.

### 2.4. Nguyên tắc mở rộng

Ưu tiên custom object, animation, layout và plugin trước khi sửa core Manim. Chỉ tích hợp engine mới hoặc fork khi có giới hạn thực tế đã được đo lường. Không giả định native scene có thể chuyển tự động giữa các engine; chỉ tái sử dụng ý đồ, logic simulation, tài nguyên tương thích và timeline.

### 2.5. Selective Code Reuse — OpenMontage & HyperFrames

Hai repository là nguồn code tham chiếu, không phải nền tảng điều phối bắt buộc. Manim vẫn được dùng như thư viện animation. Khi cần triển khai một chức năng, Coding Agent tìm implementation tương ứng, lấy code cần thiết và dependencies tối thiểu, điều chỉnh theo kiến trúc hiện tại rồi tự viết test mới.

| Nguồn | Module ứng viên để lấy code |
|---|---|
| OpenMontage | Pre-production: nghiên cứu, ý tưởng, viết kịch bản/lời thoại, chia scene và xác định nội dung từng scene; TTS nếu có code phù hợp |
| HyperFrames | Visual editor: timeline, layer, preview, chỉnh sửa trực tiếp HTML/SVG/code, thuộc tính và ghép audio/subtitle; không giao trách nhiệm tạo animation hay render cho HyperFrames |
| Manim | Dùng API thư viện trực tiếp; mở rộng component/animation khi cần |
| Nội bộ | Visual storytelling, simulation, scene graph, shared timeline, cross-engine anchors và logic chuyên biệt cho lập trình |

Danh sách trên là hướng tìm code, không khẳng định các module upstream đã có thể tách độc lập. Không cần lấy toàn bộ danh sách; triển khai theo nhu cầu từng video.

Quy trình tối giản: **Tìm code phù hợp → Copy code và dependencies cần thiết → Điều chỉnh interface → Tự viết test → Tích hợp.** Không yêu cầu copy test upstream, đọc git history, lập bản đồ toàn bộ dependencies hoặc thực hiện một phase khảo sát riêng. Chỉ kiểm tra dependencies và giấy phép liên quan đến đoạn code được lấy. Nếu code không phù hợp, tự triển khai phần đó thay vì ép kiến trúc chạy theo upstream.

Mỗi module được tái sử dụng phải ghi repository, commit, đường dẫn source, giấy phép và thay đổi chính trong `docs/reuse-registry.md`. Giữ thông báo bản quyền và license theo điều kiện tương ứng. Test mới kiểm tra hành vi cần thiết của module, lỗi đầu vào và tích hợp với interface nội bộ; không giả định code upstream sẽ hoạt động đúng sau khi tách.


### 2.6. Ranh giới trách nhiệm và hai chế độ vận hành

- **AI Mode:** nhận nội dung, nghiên cứu, viết script, chia scene, thiết kế phương pháp diễn giải, sinh native code/asset và tạo preview.
- **Editor Mode:** người dùng hoặc AI chỉnh sửa kết quả theo scene/layer, xem trước, duyệt rồi export. Có thể quay lại AI Mode để tái tạo riêng một layer.
- Theo kết quả chạy local do người dùng cung cấp, OpenMontage có workflow khép kín; HyperFrames được dùng như editor chỉnh sửa các nội dung đã được thêm vào. Đây là phân công kiến trúc của dự án, không phải khẳng định đã kiểm tra toàn bộ khả năng upstream.
- Chỉ lấy code từng chức năng phù hợp, tự viết test; không fork hoặc buộc chạy workflow gốc. Renderer và compositor độc lập với editor; không mặc định HyperFrames đảm nhiệm render HTML/SVG hay tạo video.

## 3. Technology Stack

| Thành phần | Công nghệ | Mục đích |
|---|---|---|
| Language | Python + TypeScript/JavaScript | Core/mô phỏng và editor/web animation |
| Animation | Manim Community | Engine mặc định; các engine khác bổ sung qua adapter |
| Engine Integration | Python Protocol + registry cấu hình | Contract tối thiểu, không thay thế native API |
| Coding Agent | Codex | Sinh code, điều phối, sửa lỗi |
| Skills | Markdown, SKILL.md | Hướng dẫn AI |
| Scene Definition | JSON | Storyboard và timeline |
| Vector Graphics | SVG + JS/GSAP khi cần | Icon, đối tượng kỹ thuật, chuyển động theo frame |
| Visual Editor | React/TypeScript (đề xuất) | Lấy code editor phù hợp từ HyperFrames |
| Web Rendering | Browser capture hoặc Remotion | Thử PoC trước khi chọn; độc lập editor |
| Image Processing | Pillow | Xử lý ảnh |
| Video Processing | FFmpeg | Ghép video, âm thanh, trích frame |
| Voiceover | Manim Voiceover / TTS | Giọng đọc và đồng bộ |
| Validation | Pydantic | Kiểm tra dữ liệu |
| Testing | Pytest | Kiểm tra component, simulation |
| Environment | uv / Docker | Quản lý môi trường |
| Storage | Local filesystem | Project và tài nguyên |
| Version Control | Git | Quản lý phiên bản |

Ưu tiên Cairo renderer cho 2D; đánh giá OpenGL khi cần 3D hoặc hiệu năng. Manim Community và ManimGL không hoàn toàn tương thích.

## 4. Content Intelligence Module

### 4.1. Content Research
Input:
```json
{
  "topic": "How Database Index Works",
  "language": "vi",
  "audience": "beginner",
  "duration_seconds": 90,
  "aspect_ratio": "9:16",
  "objective": "Explain why database indexes improve lookup speed"
}
```
AI xác định kiến thức nền tảng, nguyên lý, hiểu lầm phổ biến, ví dụ thực tế, ngoại lệ, nguồn đáng tin cậy và phạm vi phù hợp thời lượng. Output: `research.md`.

### 4.2. Knowledge Modeling
```json
{
  "concept": "database_index",
  "entities": ["table", "row", "query", "index", "tree_node"],
  "relationships": [
    {"from": "query", "to": "index", "type": "search"},
    {"from": "index", "to": "row", "type": "reference"}
  ],
  "processes": ["table_scan", "index_lookup"],
  "comparison": ["search_operations", "execution_cost"]
}
```
Output: `knowledge.json`. Không bắt buộc mọi chủ đề dùng entity/relationship; với thuật toán, mô hình trạng thái và bước xử lý có thể quan trọng hơn.

## 5. Visual Storytelling Module

### 5.1. Visual Explanation Patterns
| Pattern | Mục đích | Ví dụ |
|---|---|---|
| Process Simulation | Mô phỏng từng bước | Quét bản ghi tuần tự |
| Decomposition | Phân rã hệ thống | Tách các thành phần backend |
| Structural Transformation | Biến đổi cấu trúc | Từ khóa dữ liệu thành cây index |
| Visual Comparison | So sánh phương pháp | O(n) và O(log n) |
| Progressive Reveal | Tổng quan đến chi tiết | Zoom vào một node |
| Data Flow | Luồng dữ liệu | Client → Redis → DB |

Bổ sung dần State Transition, Cause and Effect, Analogy, Spatial Mapping, Failure Simulation, Timeline và Abstraction.

### 5.2. Cấu trúc lưu trữ Pattern
```text
patterns/
└── structural-transformation/
    ├── PATTERN.md
    ├── metadata.json
    ├── examples/
    │   ├── array_to_tree.py
    │   └── table_to_index.py
    └── previews/
        └── example.mp4
```
Mỗi pattern có Purpose, Use cases, Visual grammar, Motion grammar, Constraints, Anti-patterns, Example code nguyên bản và Preview thực tế. Pattern định hướng sáng tạo, không phải template bắt buộc sao chép.

## 6. Script & Storyboard Module

### 6.1. Script Generation
| Giai đoạn | Thời lượng tham khảo | Mục đích |
|---|---|---|
| Hook | 0–5s | Tò mò |
| Problem | 5–15s | Đặt vấn đề |
| Intuition | 15–30s | Hình thành trực giác |
| Explanation | 30–65s | Giải thích nguyên lý |
| Insight | 65–80s | Giá trị thực tế |
| Conclusion | 80–90s | Chốt kiến thức |
Không áp dụng cứng nhắc cho mọi video.

### 6.2. Storyboard Generation
```json
{
  "scene_id": "scene_02",
  "title": "The problem with table scanning",
  "duration": 8,
  "narration": "Nếu không có index, database có thể phải kiểm tra từng bản ghi.",
  "visual_objective": "Make sequential search intuitive",
  "pattern": "process_simulation",
  "objects": [
    {"id": "records", "type": "record_grid", "count": 100},
    {"id": "target", "type": "record", "value": 87}
  ],
  "beats": [
    {"time": 0, "description": "Display 100 database records"},
    {"time": 2, "description": "Highlight records sequentially"},
    {"time": 6, "description": "Find the target record"}
  ],
  "transition": "transform_records_into_index"
}
```
JSON mô tả ý đồ thiết kế, không phải ngôn ngữ animation engine. AI tự viết Python hoặc HTML/SVG/JS để thực hiện chuyển động sáng tạo trong MVP.

### 6.3. Engine-independent Storyboard

Storyboard chứa semantic object ID, visual objective, layout intent, trạng thái, các beat, thời lượng, camera intent và yêu cầu capability. Không chứa lớp `Mobject`, lệnh `self.play()` hoặc API engine trong phần dùng chung. Đơn vị thời gian là giây; tọa độ nếu cần dùng quy ước layout chuẩn hóa có khai báo hệ quy chiếu.

Lưu quyết định engine và native entrypoint trong `scene_manifest.json` riêng, liên kết bằng scene ID. Ví dụ:

```json
{
  "schema_version": "1.0",
  "scene_id": "scene_02",
  "engine": "manim",
  "entrypoint": "scenes/manim/scene_02.py:Scene02",
  "required_capabilities": ["2d", "object_transform"],
  "render_profile": "preview_portrait"
}
```

Cho phép metadata riêng của engine dưới namespace riêng; validator không diễn giải chúng như lệnh chung. Khi đổi engine, giữ storyboard và simulation, viết lại native scene và kiểm tra lại continuity/timing. Không xây DSL animation tổng quát trong MVP.

### 6.4. Content-to-script và Scene Breakdown

Tận dụng implementation pre-production phù hợp từ OpenMontage cho bốn đầu vào: topic, nội dung/bài viết, tài liệu và script có sẵn. Với script có sẵn, giữ lời thoại trừ khi người dùng yêu cầu sửa. Tách lời thoại theo ý nghĩa, xác định mục tiêu truyền đạt, scene boundary, visual intent, thời lượng dự kiến và quan hệ giữa các scene. AI Visual Director phát triển storyboard cùng lời thoại, không chỉ minh họa sau khi script đã khóa. Người dùng có thể duyệt hoặc sửa từng scene trước khi tạo animation.

Lưu `script.md`, `scene_breakdown.json`, `storyboard.json` độc lập; khi sửa script phải đánh dấu audio/timing/scene liên quan cần cập nhật, không tái tạo toàn bộ video nếu không cần.

Storyboard có thể mô tả nhiều nhóm đối tượng và ý đồ chuyển động trong cùng scene. Quyết định live/pre-rendered/media, internal source và external keyframes nằm trong manifest/editor project, không nhúng API engine vào storyboard. AI có thể chỉnh từng nhóm độc lập; khi cần tương tác xuyên layer, khai báo anchor và thời điểm chung.

## 7. Art Direction & Design System

### 7.1. Visual Identity
Modern Technical Visualization: nền tối, hình học rõ ràng, màu có ngữ nghĩa, bố cục thoáng, ưu tiên khả năng đọc trên điện thoại. Concept mẫu: tiêu đề ngắn, cây tìm kiếm ở trung tâm, đường dẫn tìm kiếm màu teal, thông số độ phức tạp ở cuối.

### 7.2. Design Tokens
```python
THEME = {
    "background": "#0B101A",
    "primary": "#63DDC1",
    "secondary": "#769BC7",
    "highlight": "#F5BC62",
    "success": "#63DDC1",
    "error": "#F87171",
    "text": "#F1F5F9",
    "muted": "#94A3B8",
    "stroke_width": 2,
    "corner_radius": 0.15,
}
```
### 7.3. Typography
| Thành phần | Font |
|---|---|
| Headline, Body | Inter |
| Code, Thông số | JetBrains Mono |
| Công thức | LaTeX |

### 7.4. Motion Design Rules
- Mỗi chuyển động có mục đích diễn giải.
- Màu sắc nhất quán theo ngữ nghĩa.
- Duy trì vị trí đối tượng giữa các cảnh khi có thể.
- Ưu tiên biến đổi đối tượng hiện tại thay vì xóa rồi tạo mới.
- Không lạm dụng glow, particle, zoom, hiệu ứng trang trí.
- Có khoảng nghỉ để tiếp nhận kiến thức.
- Đồng bộ chuyển động với lời thoại.
- Hạn chế nhiều nội dung quan trọng xuất hiện đồng thời.
- Không cắt chữ hoặc đối tượng trên màn hình điện thoại.

## 8. Extensible Component Library (Manim-first)

### 8.1. Object Library
| Category | Components |
|---|---|
| Infrastructure | Server, Client, Database, Container, Proxy |
| Data Structures | Array, Stack, Queue, Tree, Graph, HashTable |
| Programming | CodeBlock, Variable, Function, CallStack |
| Memory | MemoryCell, Heap, Pointer, Reference |
| Network | Packet, Request, Response, Connection |
| Database | Table, Record, Index, Transaction |
| Messaging | Producer, Consumer, Topic, Partition |
| AI | Token, Vector, EmbeddingSpace, Neuron |
| Visualization | Chart, Counter, Timeline, Grid, Axis |

### 8.2. Animation Library
| Category | Animations |
|---|---|
| Movement | MoveTo, FollowPath, Transfer |
| Transformation | Morph, Expand, Collapse, Split, Merge |
| Attention | Highlight, Pulse, Indicate, Focus |
| Data Flow | SendPacket, Stream, Broadcast |
| State | ChangeState, Success, Failure |
| Camera | Zoom, Pan, Track, Focus |
| Comparison | Compare, Align, Scale |
| Code | TypeCode, HighlightLine, ExecuteLine |
| Layout | Rearrange, Group, Distribute |

Các tên trên là abstraction dự kiến, không phải toàn bộ API có sẵn trong Manim. Tận dụng animation native; chỉ viết wrapper khi có giá trị tái sử dụng.

### 8.3. Stateful Components
API minh họa:
```python
server.set_state("idle")
server.receive(request)
server.set_state("processing")
server.send(response)
server.set_state("idle")

queue.enqueue(message)
queue.dequeue()
queue.highlight_head()
```
Tách Simulation Model → State Changes → Visual Component → Native Animation (Manim trong MVP). Logic dữ liệu phải độc lập với hiển thị để animation phản ánh đúng hành vi kỹ thuật.

### 8.4. Custom Scene Development
AI được phép dùng component có sẵn, kết hợp animation, tạo đối tượng mới, viết custom animation, updater, phép biến đổi toán học, mô phỏng thuật toán và điều khiển camera theo ngữ cảnh. Không ép mọi video dùng cùng hình thức.

### 8.5. Component & Plugin Extension

- Tách semantic specification và simulation thuần Python khỏi lớp hiển thị Manim.
- Mỗi engine sở hữu native component/animation riêng; dùng chung design tokens, asset tương thích và visual pattern, không ép một class đồ họa chạy trên mọi engine.
- Metadata component khai báo ID, engine, version, capability, input schema, preview và license.
- MVP đăng ký component/adapter bằng import hoặc cấu hình tĩnh. Plugin loader động và sandbox chuyên biệt chỉ triển khai khi có nhu cầu. Native code AI sinh cần được chạy trong môi trường giới hạn quyền, không chứa bí mật, giới hạn tài nguyên và mạng khi phù hợp.
- Custom object, animation, updater và hiệu ứng riêng được phép đi ngoài wrapper chung; chỉ cần tuân thủ contract artifact và kiểm tra chất lượng.

## 9. AI Skills System

### 9.1. Danh sách Skills
| Skill | Trách nhiệm |
|---|---|
| content-research | Nghiên cứu kiến thức |
| technical-validation | Kiểm tra chính xác |
| script-writing | Lời thoại, hook |
| visual-storytelling | Phương pháp diễn giải |
| storyboard-design | Phân cảnh |
| art-direction | Hình ảnh |
| manim-development | Code Manim |
| animation-design | Chuyển động |
| voiceover-sync | Đồng bộ âm thanh |
| visual-review | Đánh giá hình ảnh |
| motion-review | Đánh giá chuyển động |
| video-production | Render, hậu kỳ |
| content-publishing | Tiêu đề, mô tả, thumbnail |

### 9.2. Cấu trúc Skill
```text
skills/visual-storytelling/
├── SKILL.md
├── references/
│   ├── visual-grammar.md
│   ├── storytelling-patterns.md
│   └── anti-patterns.md
├── examples/
│   ├── database-index.md
│   └── message-queue.md
└── templates/
    └── visual-concept.md
```
### 9.3. Nguyên tắc vận hành
Một Coding Agent thực hiện tuần tự các skill. Không cần mỗi skill là một Agent riêng. `AGENTS.md` quy định workflow, tiêu chuẩn, đầu ra và điều kiện chuyển bước.

### 9.4. Quy tắc bổ sung cho AGENTS.md
- Trước khi tự viết chức năng đã có khả năng tồn tại ở OpenMontage hoặc HyperFrames, tìm code liên quan trong repository tham chiếu.
- Ưu tiên lấy trực tiếp implementation phù hợp và điều chỉnh, không chỉ đọc README rồi viết lại.
- Không import workflow tổng thể hay bắt buộc fork upstream.
- Tự viết unit/integration test theo contract của project; không bắt buộc lấy test gốc.
- Ghi nguồn và giữ các thông báo bản quyền cần thiết; kiểm tra giấy phép trước khi đưa code vào project.
- Không trì hoãn sản xuất video để khảo sát toàn bộ upstream.
- Giữ native source và external keyframes riêng; AI phải hỗ trợ sửa cả hai cấp animation. Không render live layer thành media trung gian nếu không có lý do kỹ thuật.

## 10. Rendering System

### 10.1. Render Profiles
| Profile | Resolution | FPS | Mục đích |
|---|---|---|---|
| Draft Portrait | 360 × 640 | 15 | Kiểm tra nhanh |
| Preview Portrait | 540 × 960 | 30 | Đánh giá bố cục |
| Production Portrait | 1080 × 1920 | 30 | Shorts, TikTok, Reels |
| Preview Landscape | 854 × 480 | 30 | Kiểm tra ngang |
| Production Landscape | 1920 × 1080 | 60 | YouTube dài |
Có thể dùng 30 FPS cho video ngang nếu 60 FPS không có lợi ích đáng kể.

### 10.2. Scene-Based Rendering
Render từng scene độc lập rồi ghép thành video. Chỉ render lại scene lỗi. Với chuyển động liên tục, giữ chung scene hoặc chuyển giao trạng thái hình ảnh để tránh giật khi ghép.

### 10.3. Render Cache
Hash source code, component dependencies, assets, theme, audio, render configuration, engine ID/version, adapter version và renderer/backend; bao gồm seed nếu có ảnh hưởng. Tái sử dụng kết quả nếu các phụ thuộc không thay đổi.

### 10.4. Responsive Video Composition
Không chỉ crop 16:9 thành 9:16. Dùng cùng logic animation nhưng layout riêng: ví dụ Client → Redis → Database theo hàng ngang ở 16:9 và xếp dọc ở 9:16.

### 10.5. Multi-Engine Composition

Chuẩn hóa artifact ở ranh giới ghép video thay vì chuẩn hóa toàn bộ engine. Manifest mỗi scene chứa engine/version, file path, duration, FPS, resolution, aspect ratio, timing, codec/pixel format và trạng thái audio. FFmpeg chuẩn hóa các thông số cần thiết trước khi ghép; không giả định các file render từ engine khác nhau có thể concat trực tiếp.

- Dùng timeline chung cho narration và scene boundaries; kiểm tra duration thực tế trước khi ghép.
- Đồng nhất màu sắc, typography, safe area, scale và continuity theo design system.
- Chuyển cảnh liên tục giữa hai engine cần handoff bằng frame/asset/layout đã thống nhất hoặc transition thiết kế riêng; không giả định chuyển được trạng thái native object.
- MVP thử ghép Manim và web layer trong cùng khung hình. Blender/Motion Canvas/Remotion là tùy chọn khi có yêu cầu cụ thể; Remotion có thể được chọn sớm nếu PoC web rendering phù hợp.

### 10.6. Multi-layer Scene Composition

Một scene có nhiều layer thuộc các engine khác nhau, cùng sử dụng project FPS, kích thước khung hình và timeline. Layer có ID, source, engine, start/duration, z-index, transform, opacity, visibility và artifact (nếu cần render trước). Storyboard vẫn độc lập engine. Ví dụ manifest đề xuất:

```json
{
  "scene_id": "scene_02",
  "fps": 30,
  "width": 1080,
  "height": 1920,
  "layers": [
    {"id": "graph", "engine": "manim", "source": "scenes/manim/graph.py", "start_frame": 0, "duration_frames": 240, "z": 1, "alpha": true},
    {"id": "packet", "engine": "web", "source": "scenes/web/packet.html", "start_frame": 0, "duration_frames": 240, "z": 2},
    {"id": "caption", "engine": "web", "source": "scenes/web/caption.html", "start_frame": 0, "duration_frames": 240, "z": 3}
  ]
}
```

Manim render layer trong suốt (ưu tiên PNG sequence cho PoC; kiểm tra alpha thực tế). Web layer được thực thi theo frame xác định, không dựa vào đồng hồ thời gian thực. Compositor chồng các layer theo z-order. Tọa độ dùng pixel với gốc trên trái ở composition; adapter chuyển đổi từ hệ tọa độ native. Tương tác xuyên engine được tính trước bằng timestamp/anchor/event; không giả định video Manim đã render có thể phản ứng trực tiếp. Shared state, camera sync nâng cao để sau MVP.

### 10.7. Visual Video Editor Module

Mục tiêu: mở Editor ngay sau khi script hoàn thành, xây dựng visual cho từng scene từ Gallery hoặc AI, đồng thời chỉnh sửa video mà không phải chạy lại toàn bộ pipeline. Tận dụng code phù hợp từ HyperFrames cho giao diện và thao tác editor, tự viết test mới. Editor không chịu trách nhiệm sáng tạo animation hay thực thi renderer.

| Chức năng | MVP | Mở rộng |
|---|---|---|
| Preview & playback | Play/pause, seek, xem theo frame | Preview proxy, cache nâng cao |
| Timeline | Scene/layer/audio tracks, trim, move, keyframe transform/opacity cơ bản | Graph editor, snapping nâng cao |
| Layer manager | Thêm/xóa/ẩn/đổi thứ tự, vị trí, scale, rotation, opacity, pivot | Mask, group, blend mode |
| Code editor | Chỉnh live source và native source; live preview hoặc render lại layer tương ứng | AI chỉnh sửa vùng chọn, autocomplete |
| Audio | Thêm/thay voiceover, nhạc, SFX; timing và volume | Waveform, ducking tự động |
| Subtitles | Chỉnh text và timing | Style animation nâng cao |
| Project persistence | Lưu/reopen manifest, source, asset | Version history nâng cao |
| Render/export | Gửi job cho adapter/compositor độc lập | Queue và background worker |

**Source of truth:** `editor_project.json` chứa timeline/layer/thuộc tính chỉnh sửa; native source lưu riêng. Storyboard giữ ý đồ sáng tạo. Editor và AI cùng cập nhật project qua interface chung, không ghi đè file đã chỉnh mà không kiểm tra revision. Thay đổi vị trí/opacity/audio chỉ cần compose lại; thay đổi code Manim cần render lại layer; thay đổi lời thoại cần cập nhật timing/audio liên quan. Preview web chạy trong môi trường cô lập; native code AI sinh chỉ chạy trong môi trường render giới hạn quyền, không cấp secrets mặc định.

Acceptance test: mở project có Manim và SVG/HTML cùng khung hình, seek đến frame xác định, sửa layer web, thay audio, lưu/reopen và export đúng thứ tự/timing. Không yêu cầu editor đầy đủ như phần mềm dựng phim chuyên nghiệp.

### 10.8. Hybrid layer contract và hai cấp độ animation

Mọi visual layer có thuộc tính chỉnh sửa chung, không phụ thuộc engine. Schema đề xuất (TypeScript minh họa, chưa triển khai):

```typescript
type Frame = number;
type Vec2 = { x: number; y: number };
type Transform = {
  position: Vec2; scale: Vec2; rotation: number;
  opacity: number; pivot: Vec2;
};
type Keyframe = {
  frame: Frame; value: Partial<Transform>;
  easing: "linear" | "ease-in" | "ease-out" | "ease-in-out" | "step";
};
interface VisualLayer {
  id: string;
  engine: string;
  mode: "live" | "pre-rendered" | "media";
  source: string;
  artifact?: string;
  startFrame: Frame;
  durationFrames: number;
  sourceInFrame: Frame;
  playbackRate: number;
  zIndex: number;
  visible: boolean;
  transform: Transform;
  keyframes: Keyframe[];
}
```

- Dùng frame nguyên; `startFrame` của visual thuộc scene là tương đối với scene, còn manifest đưa vào compositor được biên dịch sang frame tuyệt đối của project. Interval hiển thị `[startFrame, startFrame + durationFrames)`; keyframe dùng frame tương đối của layer, không phải frame nguồn.
- `localFrame = globalFrame - (sceneStartFrame + startFrame)` đối với visual thuộc scene; nếu manifest đã biên dịch sang frame tuyệt đối thì `localFrame = globalFrame - absoluteStartFrame`; thời gian nội bộ = `sourceInFrame + localFrame * playbackRate` với source đã chuẩn hóa về project FPS. Adapter xử lý lấy mẫu frame và kiểm tra giới hạn nguồn; MVP chỉ playbackRate dương, không tự loop.
- External transform được nội suy độc lập với playbackRate. Tọa độ pixel gốc trên trái; scale là hệ số, rotation là độ, opacity 0–1, pivot là tọa độ local của layer. Mặc định position (0,0), scale (1,1), rotation 0, opacity 1; pivot trung tâm layer. Dùng cùng quy tắc nội suy và transform ở preview/export. Keyframe ngoài khoảng layer không hợp lệ.
- Internal animation giữ logic native: ví dụ Manim làm node phát sáng; editor đồng thời di chuyển cả cây từ trái sang phải. HTML/SVG chỉ chỉnh riêng đối tượng trực tiếp khi source/runtime cung cấp ID hoặc property có thể truy cập; không giả định mọi code đều tự động editable ở cấp object.
- Pre-rendered layer có thể di chuyển, xoay, scale, fade, trim, đổi tốc độ và keyframe mà không render lại nội dung bên trong. Sửa node, material, camera 3D hoặc logic native cần render lại layer tương ứng. Có thể tách nhóm đối tượng thành nhiều artifact alpha nếu cần điều khiển độc lập; không tách mọi đối tượng mặc định.
- PNG sequence có alpha là lựa chọn PoC; định dạng video alpha chỉ dùng sau khi kiểm tra decoder, preview và export. Không dùng MP4 thông thường làm artifact trong suốt.
- Cross-engine anchor/event tính trước theo timeline; thay đổi transform/timing ảnh hưởng anchor phải tính lại các layer phụ thuộc. Không giả định artifact đã render phản ứng thời gian thực. Chưa triển khai hệ thống shared state hoặc camera sync tổng quát trong MVP.
- Audio dùng track riêng trên timeline chung (volume, trim, timing); không cần thuộc tính transform hình ảnh.

### 10.9. Selective rendering, preview và export

| Thay đổi | Hành động |
|---|---|
| External transform, opacity, z-order, keyframe | Cập nhật composition; tái sử dụng artifact nguồn |
| Trim, move, playback rate | Cập nhật ánh xạ timeline; kiểm tra phạm vi nguồn và dependency |
| Live HTML/SVG/JS source | Reload runtime, seek lại frame hiện tại; không tạo MP4 trung gian |
| Manim/Blender native source hoặc asset nội bộ | Invalidate cache và render lại layer bị ảnh hưởng |
| Event/anchor ảnh hưởng layer khác | Cập nhật dependency và render lại layer phụ thuộc nếu cần |
| Audio/subtitle | Cập nhật track; chỉ tạo lại voiceover nếu nội dung thay đổi |

Cache tách **internal artifact cache** khỏi **composition cache**; thay đổi external transform không làm đổi internal cache key trừ khi thay đổi đầu vào nội bộ. Final export dùng revision project đã lưu, cùng FPS, timeline, nguồn và phép transform với preview. Renderer/compositor độc lập editor; HyperFrames chỉ là nguồn code editor, OpenMontage chỉ là nguồn code pre-production. AI chỉnh sửa qua cùng contract như người dùng, có validation và revision check.

### 10.10. Scene-based Editor và Visual Gallery

**Bối cảnh triển khai:** Người dùng đã hoàn thành chức năng tạo script. Không viết lại module này. Kiểm tra interface và dữ liệu thực tế của project để kết nối sang Editor; tài liệu không xác nhận code hiện tại đã có scene breakdown hay các chức năng khác.

#### 10.10.1. Bố cục giao diện

| Khu vực | Trách nhiệm |
|---|---|
| Top toolbar | Project, save, undo/redo, preview, export |
| Scene strip | Thumbnail, tên, duration, chọn scene, nút + Add Scene, kéo sắp xếp |
| Left panel | Visual Gallery: tìm kiếm, lọc engine/category, preview, kéo thả; tab Layers hiển thị visual của scene đang chọn |
| Center canvas | Hiển thị đồng thời mọi visual đang hoạt động tại playhead; chọn, kéo, resize, xoay visual |
| Right inspector | Transform, timing, parameters, keyframes, source code, Modify with AI; khi không chọn visual hiển thị thông tin scene và narration |
| Bottom timeline | Chuyển Project Timeline/Scene Timeline, playback, visual clips, audio tracks, playhead |

Canvas hiển thị đúng aspect ratio project. Tọa độ kéo thả và transform phải quy đổi từ viewport zoom/pan về tọa độ canvas thực. Không dùng thứ tự DOM hay thứ tự danh sách Gallery để suy ra zIndex của visual đã đặt.

#### 10.10.2. Luồng tạo scene

1. Từ màn hình Script, người dùng chọn mở Editor. Nếu script có scene breakdown thì nhập các scene hiện có; nếu chưa có, thực hiện scene breakdown trước khi mở hoặc ngay trong Editor. Không tự tạo lại script.
2. Khởi tạo mỗi scene với ID, tên, narration, visual objective, duration ước tính, background, transition và danh sách visual rỗng. Việc mở lại project không tạo trùng scene, không ghi đè visual đã chỉnh.
3. `+ Add Scene`: thêm scene trống sau scene đang chọn (hoặc cuối project nếu chưa chọn), cho phép nhập tên, narration và duration; chọn scene mới ngay sau khi thêm.
4. `Duplicate Scene`: sao chép visual instances, source/parameters, keyframes, background; cấp ID mới và remap tham chiếu nội bộ. Audio project-level không tự nhân đôi; nếu người dùng chọn copy audio gắn scene, tạo clip mới riêng.
5. Hỗ trợ xóa, đổi thứ tự, đổi duration và split tại playhead. Split phải giữ đúng khoảng visual đang hiển thị, source offset và keyframe đã cắt; cảnh báo nếu narration/audio cần điều chỉnh. Không âm thầm cắt nội dung khi giảm duration.
6. Chọn scene cập nhật canvas, layers, inspector, scene timeline và playhead; không tự gọi AI.

Scene có thể tồn tại ở trạng thái empty, draft hoặc ready; không yêu cầu có visual mới cho phép lưu hoặc chuyển sang scene khác. AI tạo visual theo yêu cầu người dùng, không bắt buộc generate toàn bộ video.

#### 10.10.3. Visual Gallery: template và instance

Gallery chứa visual tĩnh hoặc động có thể chỉnh sửa/tái sử dụng, không chỉ ảnh hoặc video. Hỗ trợ thư viện mặc định và visual do người dùng lưu trong quá trình sản xuất. Ví dụ Binary Tree, Server, Database, Data Flow, Code Block, Array, Graph.

Mỗi `VisualTemplate` gồm ID/version, tên, mô tả, tags/category, engine/mode, source entry và files, asset/dependency references, thumbnail/animation preview, default dimensions/duration, default parameters và parameter schema, default internal animation, default external transform/keyframes nếu có, thông tin giấy phép. Parameter schema nêu rõ kiểu dữ liệu, giới hạn và cách cập nhật runtime hoặc render lại.

Mỗi `VisualInstance` chứa ID độc lập, sceneId, tham chiếu template ID/version nếu có, source snapshot hoặc bản copy-on-write bất biến theo revision, parameter values, identityId tùy chọn, artifact/cache reference và layer contract ở mục 10.8. Template không phải điều kiện bắt buộc để tạo visual. Instance sửa đổi không ảnh hưởng template gốc hoặc scene khác.

Gallery có hai hành động riêng biệt:

- **Add to Canvas:** tạo instance trực tiếp từ template, dùng thiết kế và chuyển động mặc định.
- **Use as AI Reference:** đưa source, tham số, preview và mô tả template vào context AI; không tự thêm visual lên canvas. Có thể chọn nhiều template hoặc bỏ chọn tất cả.

`Save to Gallery` lưu visual hoàn thiện thành template mới, kèm source, dependencies, parameters và preview. Không tự ghi đè template đã có; cập nhật phiên bản là thao tác riêng. Gallery có thể dùng lại qua nhiều project, lưu nguồn gốc và phiên bản để project cũ vẫn mở được.

#### 10.10.4. Luồng thêm visual

| Thao tác | Hành vi |
|---|---|
| Drag from Gallery | Drop tại tọa độ canvas, tạo instance từ template, thêm layer và timeline clip |
| Generate with AI | Nhập mô tả, chọn engine Auto hoặc cụ thể, chọn reference tùy ý, tạo visual mới |
| Add Custom Code | Chọn engine, tạo visual với source tối thiểu hợp lệ, mở code editor |
| Import Asset | Nhập image/video/SVG hoặc source phù hợp; xác định media/live/pre-rendered mode, validate file và dependencies |
| Duplicate / Copy to Scene | Tạo instance độc lập từ visual hiện tại, giữ style, source và animation; điều chỉnh timing theo scene đích |

Drag/drop cụ thể: xác định scene đích và tọa độ canvas → tạo instance với ID mới → đặt startFrame tại playhead tương đối của scene → lấy duration mặc định (giới hạn phần còn lại của scene, cho phép người dùng mở rộng scene) → khởi tạo runtime hoặc enqueue Manim render → đăng ký layer/clip → chọn visual và mở inspector. Drop ngoài canvas hoặc scene không còn tồn tại phải bị từ chối. Nếu playhead nằm ở cuối scene, yêu cầu chọn vị trí hợp lệ hoặc mở rộng scene; không tạo clip dài 0 frame.

Live visual chạy trực tiếp; Manim hiện thumbnail/placeholder và trạng thái rendering cho đến khi có artifact alpha. Lỗi runtime/render hiển thị tại visual, cho phép retry và sửa source; không làm mất các layer khác. Source và revision đã lưu là cơ sở để render lại.

Layer manager đồng bộ với canvas và timeline: chọn, ẩn/hiện, khóa, xóa, duplicate, đổi zIndex, chỉnh code, Modify with AI, Save to Gallery. Ẩn layer ảnh hưởng output; khóa chỉ ngăn thao tác chỉnh sửa, không ẩn output. Thao tác thêm/xóa/sửa phải hỗ trợ undo/redo và lưu/reopen.

#### 10.10.5. AI trong Editor

| Hành động | Phạm vi |
|---|---|
| Generate All Scenes | Tạo visual cho các scene đã chọn để xử lý hàng loạt; mặc định không ghi đè visual đã có |
| Generate Selected Scene | Tạo một hoặc nhiều visual cho scene hiện tại |
| Add Visual with AI | Bổ sung visual mới từ mô tả; tùy chọn reference và engine |
| Regenerate Visual | Tạo lại nội dung bên trong instance đang chọn; giữ external transform/timing trừ khi người dùng yêu cầu khác |
| Modify Existing Visual | Sửa tham số, source, internal animation hoặc external keyframes của visual đã chọn |
| Modify Scene | Sửa bố cục, nhiều visual và timing trong phạm vi scene được yêu cầu |

Context tối thiểu: script/narration, visual objective, scene duration, canvas dimensions/FPS, global theme, danh sách visual hiện tại với bounds/zIndex/timing, source và parameters của visual đích, visual references được chọn, identity của visual từ scene trước nếu liên quan, yêu cầu người dùng và project revision.

AI trả về một edit proposal gồm danh sách thao tác có ID đích rõ ràng (create/update/delete visual, update parameters/source/transform/keyframes). Validate schema, engine capability, dependencies, timing, revision; chạy source trong sandbox như mục 10.7. Không ghi đè project hoặc visual ngoài phạm vi yêu cầu. Preview và chấp nhận/undo thay đổi; khi render mới lỗi, giữ bản artifact hợp lệ trước đó nhưng báo rõ là stale. AI không được giới hạn trong template parameters: có thể viết native code mới, custom animation và tạo visual không có reference.

#### 10.10.6. Timeline và âm thanh

Project Timeline hiển thị thứ tự scene, duration, transitions và các audio track toàn project. Scene Timeline hiển thị visual clips/keyframes và phần audio giao với scene đang chọn. Hai chế độ chỉ là hai view của cùng project state, không phải hai timeline độc lập.

`sceneStartFrame` được suy ra từ thứ tự/duration và quy tắc transition của project. MVP có thể dùng cut nối tiếp, chưa yêu cầu overlap transition. Visual lưu startFrame tương đối với scene. Audio có thể dùng absolute startFrame hoặc sceneId + offset (voiceover/SFX gắn scene); phải khai báo rõ kiểu anchor. Khi reorder/resize scene, tính lại clip gắn scene; nhạc nền absolute giữ vị trí trừ khi người dùng chọn di chuyển. Cả preview/export dùng cùng phép biên dịch thời gian.

Voiceover, background music, SFX và ambient là audio track riêng, có trim, move, volume, fade và mute. Không gộp audio vào visual artifact mặc định. Thay đổi lời thoại có thể cần tạo lại voiceover và cập nhật timing, nhưng không bắt buộc render lại visual nếu nội dung/internal timing không đổi.

#### 10.10.7. Tính nhất quán giữa scene

Global Theme quản lý palette, typography, stroke, spacing, background và motion style. Shared Visual Identity dùng identityId để nhận diện cùng đối tượng qua nhiều scene, nhưng mỗi instance vẫn có trạng thái và source override riêng. AI ưu tiên reuse visual phù hợp và giữ nhận diện nếu không có yêu cầu đổi. Copy visual sang scene khác không tự tạo liên kết cập nhật ngược. Transition liên tục xuyên scene là hướng mở rộng; MVP có thể tái sử dụng cùng thiết kế với cut, không giả định renderer tự duy trì trạng thái giữa hai scene.

#### 10.10.8. Schema bổ sung (minh họa)

```typescript
interface Scene {
  id: string;
  title: string;
  narration: string;
  visualObjective: string;
  durationFrames: number;
  background: string;
  visualIds: string[];
  transition?: { type: string; durationFrames: number };
}
interface VisualTemplate {
  id: string;
  version: string;
  name: string;
  description: string;
  tags: string[];
  engine: string;
  mode: "live" | "pre-rendered" | "media";
  sourceRef: string;
  assetRefs: string[];
  defaultParameters: Record<string, unknown>;
  parameterSchema: Record<string, unknown>;
  defaultDurationFrames: number;
  dimensions: { width: number; height: number };
  previewRef?: string;
}
interface VisualInstance extends VisualLayer {
  sceneId: string;
  templateRef?: { id: string; version: string };
  identityId?: string;
  parameters: Record<string, unknown>;
  sourceRevision: string;
  locked: boolean;
}
type AudioAnchor =
  | { type: "project"; startFrame: number }
  | { type: "scene"; sceneId: string; offsetFrames: number };
```

Đây là schema bổ sung cho contract 10.8, không phải một schema timeline thứ hai. Project persistence lưu ordered scene IDs, instances, template snapshots/version refs, audio clips, theme, source/assets, revision và render config; artifact là dữ liệu có thể tái tạo. Lựa chọn UI hiện tại (scene đang chọn, playhead, zoom) có thể lưu riêng như editor preferences.

#### 10.10.9. Acceptance tests

- Mở Editor từ script hiện có, tạo scene đúng một lần, không ghi đè khi reopen.
- Thêm scene trống, duplicate, reorder, split và xóa; ID và timeline/anchor đúng.
- Kéo template vào canvas: tạo đúng instance, tọa độ, clip, zIndex và selection.
- Sửa instance không thay đổi template hoặc instance ở scene khác; Save to Gallery và tái sử dụng được.
- Generate visual không reference và có nhiều reference; reference-only không tự thêm layer; sửa một visual không ảnh hưởng visual ngoài phạm vi.
- Manim alpha + HTML/SVG đồng thời trong canvas, có internal animation và external keyframe; lỗi layer độc lập.
- Project/Scene Timeline cùng playhead; reorder scene cập nhật audio gắn scene, giữ nhạc absolute.
- Undo/redo, save/reopen, seek, preview và export nhất quán; external edit không render lại artifact nội bộ nếu không có dependency thay đổi.

#### 10.10.10. Thứ tự triển khai Editor

P0: kết nối script hiện tại → Scene Manager → layout editor → template/instance schema → Gallery + drag/drop → canvas nhiều layer → HTML/SVG live + Manim alpha → inspector → timeline/keyframes → AI generation/editing → audio tracks → persistence + preview/export. Tích hợp lưu project và test từ đầu theo từng lát cắt chức năng, không đợi cuối mới lưu/test.

P1: Save to Gallery hoàn chỉnh, shared identity xuyên scene, code editor nâng cao, versioning Gallery, undo/redo nâng cao. P0 vẫn cần chỉnh source cơ bản và khả năng lưu template tối thiểu để kiểm chứng vòng tái sử dụng. P2: semantic search, Blender/Three.js và transition/cross-engine interaction nâng cao.

Tận dụng trực tiếp code phù hợp của HyperFrames cho UI/editor/timeline và OpenMontage cho script/scene breakdown theo chiến lược mục 1.4; tự viết test nội bộ, không fork toàn bộ hoặc buộc dùng pipeline upstream. Không mặc định HyperFrames là renderer. Các UI/contract ở đây là thiết kế đề xuất, chưa đối chiếu với code project thực tế.

## 11. Audio & Post Production

### 11.1. Voiceover Pipeline
```mermaid
flowchart TD
 A[Final Script] --> B[Generate Voiceover]
 B --> C[Extract Audio Duration]
 C --> D[Generate Timestamp]
 D --> E[Adjust Animation Timeline]
 E --> F[Render Scene]
 F --> G[Audio Mixing]
 G --> H[Final Video]
```
Tạo giọng đọc trước khi hoàn thiện timing animation để tránh lệch thời lượng.

### 11.2. Audio Components
| Thành phần | Chức năng |
|---|---|
| Voiceover | Giải thích |
| Background Music | Không khí |
| Transition Sound | Chuyển cảnh |
| Object Sound | Nhấn mạnh thao tác |
| Ambient Sound | Chiều sâu |
| Audio Ducking | Giảm nhạc khi có lời thoại |
| Normalization | Đồng nhất âm lượng |
Ưu tiên giọng đọc rõ ràng. Chỉ bổ sung hiệu ứng khi cải thiện trải nghiệm.

## 12. Quality Control & Self-Correction

### 12.1. Technical Validation
Kiểm tra Python syntax/import, render thành công, asset tồn tại, thời lượng, độ phân giải/FPS, storyboard hợp lệ, unit test simulation và đồng bộ audio/video.

Kiểm thử hybrid: cùng frame khi play/seek/export, alpha, transform và keyframe interpolation, thay đổi source so với external property, cache hit/miss và đồng bộ audio. Kiểm tra preview/export trên cùng revision; đối chiếu frame với dung sai hình ảnh phù hợp renderer, không cam kết pixel-identical giữa các runtime chưa kiểm thử.

### 12.2. Visual Validation
Trích frame quan trọng để AI Vision kiểm tra bố cục, màu sắc, typography, chồng lấn chữ, đối tượng ngoài khung, tương phản, khả năng đọc trên điện thoại và nhất quán giữa scene.

### 12.3. Motion Validation
Kiểm tra nhiều frame liên tiếp hoặc video ngắn: độ mượt, xuất hiện đột ngột, camera gây mất phương hướng, tốc độ, thời gian tiếp nhận và tính đúng đắn của logic chuyển động.

### 12.4. Quality Score
| Tiêu chí | Trọng số |
|---|---:|
| Technical Accuracy | 25% |
| Visual Storytelling | 25% |
| Visual Quality | 20% |
| Motion Quality | 15% |
| Audio & Timing | 10% |
| Originality | 5% |

Chấm mỗi tiêu chí từ 0–10. Tổng điểm = tổng (điểm / 10 × trọng số). Ngưỡng đề xuất 85/100. Sai kiến thức nghiêm trọng hoặc vi phạm bản quyền phải sửa bất kể tổng điểm.

### 12.5. Self-Correction Loop
```mermaid
flowchart TD
 A[Generate Scene] --> B[Render Preview]
 B --> C[Review]
 C --> D{Quality Passed?}
 D -->|Yes| E[Approve Scene]
 D -->|No| F[Generate Repair Instructions]
 F --> G[Update Code]
 G --> B
```
Giới hạn số lần sửa tự động để kiểm soát chi phí; nếu vẫn không đạt, chuyển người duyệt. AI không thay thế hoàn toàn việc xem video thành phẩm.

## 13. Project Directory Structure

```text
ai-explainer-video/
├── AGENTS.md
├── README.md
├── pyproject.toml
├── uv.lock
├── manim.cfg
├── references/                  # Source upstream để tra cứu, không sửa trực tiếp
│   ├── OpenMontage/
│   └── HyperFrames/
├── docs/
│   └── reuse-registry.md        # Nguồn, commit, license, thay đổi
├── configs/
│   ├── themes/
│   ├── render_profiles/
│   ├── engine_registry.yaml
│   └── production.yaml
├── skills/
│   ├── content-research/
│   ├── technical-validation/
│   ├── script-writing/
│   ├── visual-storytelling/
│   ├── storyboard-design/
│   ├── art-direction/
│   ├── manim-development/
│   ├── animation-design/
│   ├── voiceover-sync/
│   └── visual-review/
├── knowledge/
│   ├── visual_patterns/
│   ├── motion_patterns/
│   ├── design_rules/
│   └── anti_patterns/
├── src/
│   ├── core/
│   │   ├── scene.py
│   │   ├── theme.py
│   │   ├── timeline.py
│   │   └── layer.py             # External transform/keyframes
│   ├── engines/
│   │   ├── contracts.py
│   │   ├── registry.py
│   │   ├── web/               # Live runtime/frame seek
│   │   └── manim/
│   │       ├── adapter.py
│   │       ├── components/
│   │       └── animations/
│   ├── components/  # semantic specs, không import Manim
│   │   ├── infrastructure/
│   │   ├── data_structures/
│   │   ├── database/
│   │   ├── network/
│   │   ├── programming/
│   │   └── ai/
│   ├── simulations/
│   ├── layouts/  # layout intent dùng chung
│   ├── composition/
│   ├── preproduction/
│   ├── editor_api/
│   ├── rendering/
│   ├── audio/
│   ├── validation/
│   ├── schemas/
│   └── pipeline/
├── editor/                     # React/TypeScript, timeline và code editor
├── assets/
│   ├── icons/
│   ├── illustrations/
│   ├── fonts/
│   ├── music/
│   ├── sounds/
│   └── licenses.json
├── projects/
│   └── database-index/
│       ├── brief.json
│       ├── research.md
│       ├── knowledge.json
│       ├── visual_concept.md
│       ├── script.md
│       ├── storyboard.json
│       ├── scene_manifest.json
│       ├── scene_breakdown.json
│       ├── editor_project.json
│       ├── scenes/
│       │   ├── manim/
│       │   └── web/
│       ├── audio/
│       ├── previews/
│       ├── reviews/
│       └── output/
├── tools/
│   ├── create_project.py
│   ├── render_scene.py
│   ├── render_video.py
│   ├── extract_frames.py
│   ├── validate_project.py
│   └── export_video.py
└── tests/
    ├── components/
    ├── simulations/
    ├── engine_contracts/
    ├── editor/
    ├── composition/
    └── rendering/
```

Bổ sung các module logic cho Editor v1.5 vào cấu trúc hiện có (tên thư mục thực tế theo conventions của project): `scene_manager/`, `visual_gallery/`, `visual_instances/`, `editor/canvas/`, `editor/inspector/`, `editor/timeline/`, `editor/ai_editing/`, `project_persistence/`. Lưu template source/assets và instance overrides riêng; test theo mục 10.10.9.

## 14. Production Workflow

Brief mẫu: Database Index; đối tượng lập trình viên mới/người học IT; 90 giây; 9:16; Technical Visualization; mô phỏng table scan và B-Tree index, không chỉ sơ đồ tĩnh.

| Step | Output |
|---|---|
| 01. Research | research.md |
| 02. Knowledge modeling | knowledge.json |
| 03. Visual concept | visual_concept.md |
| 04. Script | script.md |
| 05. Storyboard | storyboard.json |
| 06. Open Editor & scene initialization | Scene list từ script/storyboard; visual có thể rỗng; audio + timestamp khi cần |
| 07. Add/generate visuals | Gallery instances, AI/native Manim scenes và web layers; chỉnh từng scene |
| 08. Preview rendering | Manim alpha artifact + live web runtime; preview tổng hợp |
| 09. Editor & Review | editor_project.json + keyframes, timeline, quality report |
| 10. Repair | Updated source/layers/audio; render lại phần thay đổi |
| 11. Production rendering | Final MP4 |
| 12. Publishing preparation | Title, description, thumbnail |

Trong MVP, người dùng phê duyệt visual concept, storyboard và video cuối cùng. Các bước 06–10 có thể lặp hoặc thực hiện từng scene độc lập; người dùng có thể thêm visual, chỉnh audio, preview hoặc lưu và tiếp tục sau, không cần pipeline khép kín.

## 15. Implementation Roadmap

| Phase | Ngày | Kết quả |
|---|---|---|
| 1. Foundation | 1–3 | Môi trường và scene mẫu |
| 2. Proof of Concept | 4–7 | Video Database Index |
| 3. Skills & Patterns | 8–12 | Bộ hướng dẫn AI |
| 4. Component Library | 13–17 | Component tái sử dụng |
| 5. Production Pipeline | 18–22 | CLI và editor local tối thiểu |
| 6. Quality Control | 23–26 | Validation và review |
| 7. Content Production | 27–30 | Video đăng tải |

### Phase 1 — Foundation
Chuẩn bị repository tham chiếu OpenMontage và HyperFrames tại commit xác định. Tái sử dụng code ngay trong các phase cần chức năng tương ứng; không thêm Phase 0 khảo sát toàn bộ hoặc yêu cầu chuyển test upstream.

Python environment, Manim Community, FFmpeg, cấu hình project, render profiles, design system và scene mẫu chạy được. Thiết lập contract tối thiểu, Manim Adapter và web layer PoC. Chưa tích hợp engine 3D riêng.

### Phase 2 — Proof of Concept
Tạo video Database Index, thử object creation, morphing, state-based animation, data structure visualization, camera, voiceover sync và scene transition. Acceptance criteria: video 60–90 giây đủ chất lượng để cân nhắc đăng. Thử thêm clip 10–15 giây chồng Manim alpha và SVG/HTML động cùng frame, kiểm tra seek và đồng bộ; cho Manim layer có internal animation đồng thời di chuyển bằng external keyframes, sửa live SVG và xác nhận cache Manim không bị invalidate; chọn web renderer dựa trên kết quả.

### Phase 3 — Skills & Visual Patterns
Rút kinh nghiệm từ video đầu tiên; tạo skill cốt lõi, visual pattern, motion rules, storyboard schema, prompt và ví dụ chuẩn.

### Phase 4 — Component Library
| Component | Priority |
|---|---|
| DataGrid, CodeBlock, Node, Arrow, Counter | P0 |
| Server, Database, Tree, MessageQueue, NetworkPacket | P1 |
| MemoryBlock, VectorSpace | P2 |
Chỉ xây dựng component đã có nhu cầu thực tế. Tách simulation/semantic spec khỏi native visual; không tạo wrapper chung cho mọi API Manim.

### Phase 5 — Production Pipeline
CLI dự kiến (chưa triển khai). Render qua adapter theo scene/layer manifest; xuất artifact chuẩn hóa để composition ghép video. Tích hợp editor tối thiểu theo mục 10.7–10.10, lấy code phù hợp từ HyperFrames. Lấy code script/scene breakdown từ OpenMontage trong các phase cần dùng:
```bash
python tools/create_project.py database-index
python tools/render_scene.py database-index scene_01
python tools/render_video.py database-index --preview
python tools/validate_project.py database-index
python tools/export_video.py database-index --portrait
```

### Phase 6 — Quality Control
Frame extraction, technical validation, visual review, motion review, AI repair loop và quality report.

### Phase 7 — Content Production
Sản xuất, đăng video đầu tiên và thu thập phản hồi để quyết định công nghệ cần phát triển tiếp. Lộ trình 30 ngày là mục tiêu tham khảo từ bản trước, chưa được kiểm chứng; phạm vi editor và multi-layer có thể làm tăng thời gian, cần điều chỉnh sau PoC.

## 16. Pilot Video — Database Index

| Scene | Thời gian | Lời thoại / ý đồ | Chuyển động |
|---|---|---|---|
| 01 – Hook | 0–5s | Làm thế nào database tìm một bản ghi giữa 100 triệu bản ghi? | Lưới dữ liệu, nổi bật mục tiêu |
| 02 – Problem | 5–20s | Tìm kiếm tuần tự | Highlight từng bản ghi |
| 03 – Intuition | 20–40s | Cấu trúc tìm kiếm có thứ tự | Biến đổi khóa dữ liệu thành cây |
| 04 – Index Lookup | 40–65s | Loại bỏ nhánh không cần tìm | Highlight đường dẫn, làm mờ nhánh khác |
| 05 – Insight | 65–85s | So sánh tăng trưởng chi phí | Đồ thị O(n) và O(log n) |
| 06 – Trade-off | 85–90s | Index nhanh nhưng tốn lưu trữ và chi phí cập nhật | Minh họa cân bằng lợi ích/chi phí |

Dùng B-Tree hoặc B+Tree phù hợp, không đánh đồng với Binary Search Tree. Đồ thị độ phức tạp là mô hình giản lược, không phải benchmark hiệu năng database thực tế.

## 17. Commercial Usage & Copyright

| Tài nguyên | Quy định |
|---|---|
| Manim Community | MIT, sử dụng thương mại được |
| ManimGL | MIT, sử dụng thương mại được |
| Source video 3Blue1Brown | CC BY-NC-SA 4.0 theo tài liệu tham khảo; chỉ học kỹ thuật, không sao chép khai thác thương mại khi chưa được phép |
| Custom Python Code | Code tự viết hoặc code tái sử dụng đúng giấy phép |
| HyperFrames | Kiểm tra Apache-2.0 tại commit sử dụng; giữ license, notices và ghi thay đổi theo yêu cầu |
| OpenMontage | Kiểm tra AGPL-3.0 tại commit sử dụng; code tích hợp có thể phát sinh nghĩa vụ cấp phép/cung cấp source khi phân phối hoặc cung cấp phiên bản sửa đổi qua mạng |
| Fonts, SVG, Icons | Kiểm tra từng giấy phép |
| Music, Sound Effects | Có quyền khai thác thương mại |
| TTS, hình ảnh AI | Kiểm tra điều khoản và quyền liên quan |

Quản lý nguồn, giấy phép, ngày lấy tài nguyên và quyền thương mại trong `assets/licenses.json`. Giấy phép engine không đồng nghĩa với giấy phép source video. Kiểm tra giấy phép cụ thể của tài nguyên tại thời điểm sử dụng; việc được bật kiếm tiền còn phụ thuộc chính sách nền tảng.

Việc dùng phần mềm nội bộ để sản xuất video thương mại không tự động áp giấy phép AGPL lên video đầu ra. Nếu sau này phân phối phần mềm hoặc cung cấp SaaS, cần đánh giá lại phạm vi code AGPL tích hợp. Không mặc định rằng copy một module nhỏ sẽ loại bỏ nghĩa vụ giấy phép. Kiểm tra license thực tế của từng file/dependency; nếu không phù hợp mục tiêu phân phối, chỉ học ý tưởng và tự triển khai.

## 18. Business Metrics & Production Optimization

| Metric | Ý nghĩa |
|---|---|
| Production Time | Thời gian hoàn thành video |
| AI Cost | Chi phí AI |
| Render Time | Thời gian render |
| Manual Editing Time | Công sức chỉnh sửa |
| Scene Approval Rate | Tỷ lệ scene đạt lần đầu |
| Reuse Rate | Khả năng tái sử dụng |
| Average View Duration | Thời lượng xem trung bình |
| Retention Rate | Khả năng giữ chân |
| Completion Rate | Tỷ lệ xem hết |
| Shares & Saves | Giá trị đối với người xem |
| Revenue | Doanh thu thực tế |

Sau mỗi video, ghi điểm tốt/chưa tốt vào knowledge library. Không kết luận pattern hiệu quả chỉ từ một video; chủ đề, tiêu đề, thời điểm đăng và đối tượng cũng ảnh hưởng kết quả.

## 19. Phạm vi không triển khai trong MVP

| Thành phần | Lý do |
|---|---|
| Custom Animation Engine | Manim đã giải quyết |
| Engine nâng cao / plugin loader động | MVP chỉ Manim và web layer tối thiểu |
| Universal Animation DSL / chuyển đổi native code | Không cần và có thể hạn chế sáng tạo |
| RAG / Vector Database | Knowledge library còn nhỏ |
| Multi-agent Platform | Coding Agent đủ để thử |
| Web Dashboard / editor nâng cao | Chỉ triển khai editor local tối thiểu, không dashboard quản trị |
| Distributed Rendering | Chưa có nhu cầu |
| Fine-tuning LLM | Chưa có dataset chất lượng |
| AI Video Generation | Không phải hướng chính |
| Auto Publishing | Cần duyệt trước |
| Marketplace | Ngoài phạm vi |

MVP chưa hỗ trợ chỉnh riêng native object bên trong artifact đã render, keyframe graph editor nâng cao, cross-engine physics hoặc camera sync tổng quát. Không bắt buộc Blender hay Three.js adapter trong MVP.

## 20. Definition of Done — MVP

- [ ] Cài đặt và render Manim thành công.
- [ ] Có design system nhận diện riêng.
- [ ] Core storyboard/simulation không import Manim; Manim Adapter thực thi render job và trả artifact theo contract.
- [ ] Registry Manim/web, scene/layer manifest và composition hoạt động; kiểm thử contract, cache key, alpha và frame sync.
- [ ] AI Mode và Editor Mode dùng chung project; chỉnh code/layer/audio, lưu/reopen và export thành công.
- [ ] Có PoC Manim và SVG/HTML động cùng khung hình, không cần engine 3D riêng.
- [ ] Live layer chạy trực tiếp, pre-rendered layer giữ alpha và native source; không bắt buộc chuyển web layer thành MP4.
- [ ] Internal và external animation chạy đồng thời; mọi visual layer hỗ trợ position, scale, rotation, opacity và keyframes chung.
- [ ] AI và người dùng sửa cùng manifest, lưu/reopen không mất keyframe; sửa transform không render lại artifact nội bộ.
- [ ] Kiểm thử seek ngẫu nhiên, trim, playbackRate, pivot, z-order, alpha, frame boundary và đồng bộ preview/export; kiểm tra dependency invalidation khi có anchor/event liên quan.
- [ ] Pre-production hỗ trợ nội dung đầu vào, script và scene breakdown độc lập; có thể sửa từng scene.
- [ ] Editor khởi tạo scene từ script, hỗ trợ thêm/duplicate/reorder/split scene và lưu/reopen.
- [ ] Gallery hỗ trợ drag/drop, dùng làm AI reference tùy chọn, tạo visual mới không reference, template/instance độc lập và Save to Gallery tối thiểu.
- [ ] Mỗi scene hỗ trợ nhiều visual, AI chỉnh riêng visual hoặc scene; audio tracks riêng và hai timeline view đồng bộ.
- [ ] Các acceptance tests tại mục 10.10.9 đạt.
- [ ] Có ít nhất 5 visual explanation patterns.
- [ ] Có bộ AI skills cốt lõi.
- [ ] Component library trích xuất từ video thực tế.
- [ ] AI tạo script và storyboard.
- [ ] AI sinh code Manim cho các phân cảnh.
- [ ] Đồng bộ giọng đọc và animation.
- [ ] Có preview và quy trình sửa lỗi.
- [ ] Render Full HD 9:16.
- [ ] Kiểm soát bản quyền tài nguyên.
- [ ] Các module lấy từ upstream có test nội bộ và thông tin nguồn/giấy phép; không bắt buộc đạt số lượng module tái sử dụng cố định.
- [ ] Hoàn thành 5 video đủ chất lượng đăng tải.
- [ ] Có dữ liệu thời gian và chi phí sản xuất.

## 21. Thứ tự triển khai thực tế

**Từ trạng thái hiện tại (đã có script): Scene Manager + Editor shell → Gallery/instance + canvas → Manim/Web PoC → timeline + AI editing + audio → preview/export video mẫu → tích lũy visual và skills.** Roadmap tổng thể mục 15 vẫn là tham chiếu, ưu tiên thực tế theo thứ tự mục 10.10.10; không làm lại phần script đã hoàn thành.

Selective Code Reuse được áp dụng xuyên suốt các bước, lấy code theo nhu cầu và tự viết test, không tạo giai đoạn nghiên cứu upstream độc lập.

Không xây toàn bộ 13 skill và hàng chục component ngay từ đầu. Quá trình sản xuất video đầu tiên sẽ xác định nhu cầu thực tế. Phong cách, màu sắc, thời lượng, tỷ lệ khung hình, trọng số đánh giá và roadmap là đề xuất ban đầu; tốc độ render và khả năng sinh code trên máy người dùng chưa được kiểm thử.

Lợi thế cạnh tranh không nằm ở Manim hoặc render tự động, mà ở kho kiến thức biến khái niệm lập trình phức tạp thành hình ảnh và chuyển động đẹp, chính xác, dễ hiểu.

### 21.1. Lộ trình mở rộng sau MVP

| Phiên bản | Hướng phát triển | Điều kiện thực hiện |
|---|---|---|
| V1 | Manim Native + adapter tối thiểu | Video đầu tiên chạy được |
| V2 | Extended Manim: component, layout, hiệu ứng, plugin | Có nhu cầu lặp lại từ video thực tế |
| V3 | Intelligent Animation Framework: simulation, layout, QA | Có bottleneck đã ghi nhận |
| V4 | Multi-engine: thêm từng adapter | Manim không đạt yêu cầu scene cụ thể |
| V5 | Advanced rendering hoặc fork | Profiling chứng minh giới hạn engine và giải pháp khác không phù hợp |

Không cam kết triển khai V2–V5 theo lịch cố định. Các interface và schema trong phiên bản 1.5 là thiết kế đề xuất, chưa được chạy thử. Giữ phiên bản 1.0 làm bản đối chiếu.

## Tài liệu tham khảo

- Manim Community: https://github.com/ManimCommunity/manim
- Documentation: https://docs.manim.community/
- ManimGL: https://github.com/3b1b/manim
- Source video 3Blue1Brown (tham khảo kỹ thuật): https://github.com/3b1b/videos
- Manim Voiceover: https://github.com/ManimCommunity/manim-voiceover

- OpenMontage: https://github.com/OpenMontageInc/OpenMontage
- HyperFrames: https://github.com/heygen-com/hyperframes
