# Kế hoạch triển khai — AI Programming Explainer Video (v1.5)

> Dựa trên thiết kế [AI_PROGRAMMING_EXPLAINER_PLAN_v1.5.md](../../AI_PROGRAMMING_EXPLAINER_PLAN_v1.5.md) (Scene-based Editor & Reusable Visual Library).

## 1. Bối cảnh và trạng thái hiện tại

Hệ thống hướng tới quy trình sản xuất video giải thích lập trình (60–90s cho 9:16 và mở rộng 16:9) kết hợp AI Coding Agent, Manim (pre-rendered alpha), Live Web layer (HTML/SVG/JS theo frame) và Visual Editor cục bộ, theo chiến lược **Architecture First, Selective Code Reuse** (tham chiếu có chọn lọc từ OpenMontage và HyperFrames, tự viết test nội bộ).

### Những gì đã hoàn thành (nền tảng từ PH01–PH05)
- **PH01 — Foundation & Hybrid Render PoC (Hoàn thành):** Đã có `EngineAdapter` contract (`src/engines/contracts.py`), `registry.py`, `ManimAdapter` (`src/engines/manim/adapter.py`), render profiles (`configs/render_profiles/`), themes (`configs/themes/`) và PoC ghép Manim alpha + live web (`scripts/render_hybrid.py`, `scripts/capture-hybrid.mjs`).
- **PH02 — Pilot Database Index (Đang hoàn thiện duyệt xuất bản):** Đã có script render pilot (`scripts/render_database_index.py`, `scripts/render_pilot_captions.py`, `scripts/synthesize-pilot-narration.mjs`).
- **PH03 & PH04 — Skills, Patterns & Components (Đã có deliverables):** Có bộ `skills/`, `knowledge/` và component mẫu (`src/components/binary_search.py`).
- **PH05 — Pre-production & Draft/Pilot Editor (Hoàn thành phần lõi ban đầu):**
  - **Input → Script → Scenes:** Đã có CLI (`scripts/script_intake.py`) và luồng web **New Video / Draft** (`editor/new-video.jsx`, `scripts/video-draft.mjs`, `scripts/video-draft-ai.mjs`). Codex và Gemini qua Antigravity dùng phiên đăng nhập cục bộ để tạo research, script và scene breakdown. Browser lưu kịch bản đã duyệt trong `approvedScript` và từng scene trong `scenes`. Đã có TTS Kokoro, VieNeu-TTS và ZeroTTS, preview từng scene với Manim và live web, chỉnh captions và export bản nháp 360 × 640 @ 15 fps với WebVTT tùy chọn.
  - **Pilot Editor:** Đã có editor React (`editor/main.jsx`, `editor/panels.jsx`, `scripts/preview-editor.mjs`) hỗ trợ scrub timeline, sửa subtitle, trim scene, keyframe pan/zoom, sửa source Hook Manim, thay audio Hook và export có kiểm tra revision.

### Khoảng trống cần triển khai theo v1.5 (§10.10, §20, §21)
Hiện tại luồng **Draft** và **Pilot Editor** còn tách rời; chưa có **Scene-based Editor** thống nhất với **Visual Gallery (Template/Instance)**, **Canvas đa layer tương tác**, **Inspector đầy đủ**, **Project/Scene Timeline đồng bộ**, **AI Editing theo proposal có kiểm soát** và **Quality Control Loop**.

---

## 2. Nguyên tắc triển khai

1. **Không viết lại phần Script đã hoàn thành:** Tận dụng trực tiếp dữ liệu script/scene breakdown hiện có để mở thẳng vào Scene-based Editor (§10.10.2, §21).
2. **Tách biệt hai cấp animation & Selective Rendering (§2.0, §10.8, §10.9):**
   - *Internal animation* thuộc về source của engine (Manim Python hoặc HTML/SVG/JS `drawFrame`).
   - *External animation* (`position`, `scale`, `rotation`, `opacity`, `pivot`, `keyframes`, `trim`, `playbackRate`, `zIndex`) do Editor/Compositor quản lý trong `editor_project.json`.
   - Tách **internal artifact cache** khỏi **composition cache**: sửa transform/opacity/audio chỉ compose lại, **không** render lại Manim artifact.
3. **Selective Code Reuse (§1.4, §2.5):** Chỉ lấy module phù hợp từ `HyperFrames` (UI timeline, layer, canvas interaction) và `OpenMontage` (pre-production nếu cần), điều chỉnh theo interface nội bộ, ghi nhận vào `docs/reuse-registry.md` và tự viết test mới.
4. **Kiểm thử theo lát cắt chức năng:** Mỗi giai đoạn phải có persistence (save/reopen) và test nghiệm thu tương ứng, không đợi cuối dự án mới test.

---

## 3. Lộ trình thực hiện (Ưu tiên P0 → P1 → P2)

**Layout và global visual tracks đã triển khai theo [editor-layout.md](../../editor-layout.md).** Editor có toolbar, thư viện 5 tab, Canvas + playback, Inspector và Global Timeline có thể resize/collapse. Schema v3 lưu visual ở cấp project với track ID, thời điểm tuyệt đối, duration và source offset; visual tiếp tục qua ranh giới scene mà không khởi động lại animation. Project v2 được sao lưu nguyên bản trước khi migration giữ nguyên source/transform/ID. Scene chỉ cung cấp content range/context; thao tác xóa/reorder scene chưa mở. [Kế hoạch editor](tasks/ph05/hybrid-layer-editor/plan.md) và [danh sách tích hợp còn lại](tasks/ph05/README.md) ghi các bước tiếp theo: shared actions/Undo, chỉnh clip, Manim, audio, AI proposals và export chung. Quy tắc global trong editor-layout.md thay thế mô tả visual thuộc scene ở các phần thiết kế cũ bên dưới.

### Giai đoạn A (P0) — Kết nối Script, Scene Manager & Editor Shell
**Mục tiêu:** Mở Editor từ script/draft hiện có, quản lý vòng đời scene mà không ghi đè dữ liệu đã chỉnh.
- **Kết nối đầu vào:** Mở Editor từ bản nháp đã duyệt và đọc trực tiếp `approvedScript` cùng `scenes` đã lưu. Khi đã có scene breakdown, giữ nguyên ID, lời thoại và thứ tự. Khi chưa có, dùng bước **Generate scenes** hiện có. Định dạng bàn giao `script.md` / `scene_breakdown.json` có thể được chuẩn hóa vào cùng hợp đồng nhập dự án khi cần. Lưu dự án bằng `editor_project.json` với kiểm tra revision.
- **Scene Manager (`scene_manager/`):**
  - Khởi tạo scene với `id`, `title`, `narration`, `visualObjective`, `durationFrames`, `background`, `transition`, `visualIds: []` (hỗ trợ trạng thái `empty` / `draft` / `ready`).
  - Thao tác: `+ Add Scene`, `Duplicate Scene` (cấp ID mới, remap tham chiếu, không tự nhân đôi audio cấp project), xóa, kéo sắp xếp thứ tự, đổi duration (cảnh báo nếu ảnh hưởng narration/visual, không âm thầm cắt), `Split at playhead`.
- **Editor Shell (6 vùng theo §10.10.1):** Top toolbar (Save, Undo/Redo, Preview, Export), Scene strip, Left panel (Gallery / Layers), Center canvas, Right inspector, Bottom timeline.
- **Lát cắt đầu tiên:** Thêm đường dẫn mở Editor từ một draft đã có scene breakdown. Tạo dự án một lần, hiển thị danh sách scene và thông tin scene đang chọn, sau đó kiểm tra lưu và mở lại. Dùng hợp đồng dự án mới cho luồng này vì store `editor_project.json` hiện tại chỉ nhận pilot Database Index.
- **Chi tiết màn hình và tương tác:** [Kế hoạch mở draft trong Scene Manager](tasks/ph05/open-draft-in-editor/plan.md) mô tả sáu vùng Editor, cách selection đồng bộ giữa scene strip và timeline, canvas trong suốt, dữ liệu nhập, trạng thái Save và xử lý xung đột.
- **Nghiệm thu:** Mở lại project không tạo trùng scene, không mất dữ liệu đã sửa; thao tác scene cập nhật canvas/inspector/timeline đúng và lưu/reopen ổn định.

### Giai đoạn B (P0) — Visual Gallery, Template/Instance & Canvas Đa Layer
**Mục tiêu:** Cho phép kéo thả visual tái sử dụng hoặc tạo mới lên canvas đa layer (Manim alpha + Live Web + Media).
- **Schema & Lưu trữ (`visual_gallery/`, `visual_instances/`):**
  - `VisualTemplate` (ID, version, engine, mode, sourceRef, assetRefs, `defaultParameters`, `parameterSchema`, `defaultDurationFrames`, dimensions, preview, license).
  - `VisualInstance` (kế thừa `VisualLayer` §10.8, `sceneId`, `templateRef`, `identityId` tùy chọn, `parameters`, `sourceRevision`, `locked`). Sửa instance không ảnh hưởng template gốc hay scene khác.
- **Visual Gallery (Left panel):**
  - Tìm kiếm, lọc theo engine/category, xem preview.
  - Tách 2 hành động: **Add to Canvas** (kéo thả tại tọa độ canvas và playhead hiện tại, tránh clip 0 frame) và **Use as AI Reference** (chỉ đưa vào context AI, không tự thêm lên canvas).
  - Bổ sung bộ template P0 ban đầu (DataGrid/Array, CodeBlock, Binary Tree/Node, Server, Database, Data Flow, Counter) và nút **Save to Gallery** tối thiểu.
- **Center Canvas & Layer Manager:**
  - Hiển thị đồng thời mọi layer hoạt động tại playhead đúng `aspect ratio` và `zIndex` (không suy `zIndex` từ thứ tự DOM).
  - Canvas của mỗi visual mặc định trong suốt. Scene có thể để trống background; chỉ dùng màu nền, ảnh, HTML/CSS hoặc Canvas khi người dùng hoặc nội dung scene cần.
  - Kéo, resize, xoay trực tiếp trên canvas (quy đổi tọa độ viewport zoom/pan về pixel canvas gốc trên-trái).
  - Tab **Layers** đồng bộ với canvas & timeline: chọn, ẩn/hiện (ảnh hưởng output), khóa (chặn sửa, không ẩn output), xóa, duplicate, đổi `zIndex`, hỗ trợ Undo/Redo.
- **Nghiệm thu:** Kéo template vào canvas tạo đúng instance/clip/zIndex; sửa instance không ảnh hưởng template; Manim alpha + HTML/SVG hiển thị cùng khung hình.

### Giai đoạn C (P0) — Hybrid Runtime, Inspector & Selective Caching
**Mục tiêu:** Chạy đồng thời internal animation và external keyframes; tách biệt cache để chỉnh sửa nhanh.
- **Live Web & Manim Alpha:**
  - Live layer (`HTML/CSS/SVG/JS`) chạy theo frame xác định (`mount`, `seek(frame)`, `ready`, `dispose`), không ép xuất MP4 trung gian.
  - Manim layer render artifact có alpha (PNG sequence hoặc video alpha đã kiểm chứng) trong môi trường sandbox/Docker; hiển thị placeholder/trạng thái khi đang render, báo lỗi độc lập theo từng layer (retry/sửa source không làm mất layer khác).
- **Right Inspector:**
  - Khi chọn visual: chỉnh Transform (`position`, `scale`, `rotation`, `opacity`, `pivot`), Timing (`startFrame`, `durationFrames`, `sourceInFrame`, `playbackRate`), `parameters` theo schema, `keyframes` (`linear`, `ease-in`, `ease-out`, `ease-in-out`, `step`), và Code Editor cho native/live source.
  - Khi không chọn visual: hiển thị thông tin scene và narration.
- **Cache & Selective Rendering:** Tách `internal artifact cache` và `composition cache`. Đổi transform/opacity/zIndex/keyframe không invalidate artifact Manim.
- **Nghiệm thu:** Seek ngẫu nhiên khớp play tuần tự và export; sửa live source hoặc external keyframe không render lại Manim artifact; kiểm tra trim, `playbackRate`, `pivot`, `alpha`.

### Giai đoạn D (P0) — Project/Scene Timeline Đồng Bộ & Audio Tracks
**Mục tiêu:** Quản lý thời gian toàn cục và các track âm thanh độc lập.
- **Hai chế độ Timeline trên cùng một Project State:**
  - **Project Timeline:** thứ tự scene, duration, transitions (cut nối tiếp trong MVP), audio tracks toàn project.
  - **Scene Timeline:** visual clips, keyframes của scene đang chọn và phần audio giao với scene.
  - Đồng bộ playhead và phép biên dịch `sceneStartFrame` + `localFrame` giữa preview và export.
- **Audio Tracks (`audio/`):**
  - Track riêng cho Voiceover, Background Music, SFX, Ambient (trim, move, volume, fade, mute).
  - Hỗ trợ `AudioAnchor`: `project` (absolute `startFrame`) và `scene` (`sceneId` + `offsetFrames`). Khi reorder/resize scene, tự tính lại clip gắn scene và giữ nguyên nhạc nền absolute.
- **Nghiệm thu:** Reorder/split scene cập nhật đúng audio gắn scene, giữ nhạc absolute; preview và export khớp khung hình và âm thanh.

### Giai đoạn E (P0) — AI Editing trong Editor & Persistence / Export Hoàn Chỉnh
**Mục tiêu:** Cho phép AI chỉnh sửa theo từng visual/scene qua cùng contract với người dùng và export Full HD.
- **AI Editing (`editor/ai_editing/`):**
  - Các hành động: `Generate All Scenes` (không ghi đè visual đã có), `Generate Selected Scene`, `Add Visual with AI`, `Regenerate Visual` (giữ external transform/timing), `Modify Existing Visual`, `Modify Scene`.
  - Context tối thiểu: narration, visual objective, duration, dimensions/FPS, theme, danh sách visual hiện tại, source/params đích, AI references đã chọn, identity từ scene trước, revision.
  - AI trả về **edit proposal** có target ID rõ ràng → validate schema, engine capability, timing, revision → chạy sandbox → preview và Accept/Undo. Nếu render mới lỗi, giữ artifact hợp lệ cũ và đánh dấu *stale*.
- **Project Persistence & Export (`project_persistence/`, `tools/`):**
  - Lưu/reopen toàn bộ `editor_project.json`, source, assets, template refs, audio clips, theme, revision (tách biệt UI preferences).
  - Export theo Render Profiles (`Production Portrait 1080×1920 @ 30fps`, `Production Landscape 1920×1080 @ 60fps/30fps`), dùng cùng logic tính frame và transform như preview.
  - Chạy trọn bộ acceptance tests tại **§10.10.9**.

### Giai đoạn F (PH06) — Quality Control & Self-Correction Loop
**Mục tiêu:** Kiểm soát chất lượng kỹ thuật, hình ảnh, chuyển động và bản quyền trước khi xuất bản.
- **Technical Validation:** Kiểm tra syntax/import, asset tồn tại, resolution/FPS/duration, frame sync preview vs export, cache hit/miss, anchor dependency invalidation.
- **Visual & Motion Review:** Trích frame quan trọng kiểm tra bố cục mobile (không cắt chữ, tương phản, chồng lấn), độ mượt chuyển động và nhịp tiếp nhận.
- **Quality Score & Bounded Repair Loop:** Chấm điểm theo trọng số §12.4 (ngưỡng 85/100; lỗi kỹ thuật nghiêm trọng hoặc vi phạm bản quyền bắt buộc sửa). Giới hạn số lần AI tự sửa theo scene/layer lỗi, vượt ngưỡng chuyển người duyệt.
- **Kiểm soát bản quyền:** Cập nhật `assets/licenses.json` và `docs/reuse-registry.md` (đặc biệt lưu ý điều khoản Apache-2.0 của HyperFrames và AGPL-3.0 của OpenMontage).

### Giai đoạn G (PH07 & P1/P2) — Sản xuất thực tế & Mở rộng có kiểm chứng
**Mục tiêu:** Hoàn thiện bộ video đầu tay, đo lường hiệu quả và trích xuất tài sản tái sử dụng.
- **Sản xuất 5 video đạt chuẩn xuất bản (§20):** Bắt đầu từ pilot *Database Index* (B-Tree/B+Tree, table scan vs index lookup, $O(n)$ vs $O(\log n)$) và 4 chủ đề lập trình/backend/AI tiếp theo; hỗ trợ layout responsive 9:16 và 16:9.
- **Đo lường & Tích lũy:** Ghi nhận Production Time, AI Cost, Render Time, Manual Editing Time, Reuse Rate vào `knowledge/` và hoàn thiện tối thiểu 5 Visual Explanation Patterns + bộ AI Skills cốt lõi.
- **Mở rộng P1 (sau khi P0 ổn định):** `Save to Gallery` đầy đủ với versioning, `Shared Visual Identity` (`identityId`) xuyên scene, Code Editor nâng cao (autocomplete, AI sửa vùng chọn), Undo/Redo lịch sử đầy đủ.
- **Mở rộng P2 (khi có bottleneck thực tế):** Semantic search Gallery, Blender/Three.js adapter, transition/camera sync xuyên scene nâng cao.

---

## 4. Ma trận đối chiếu trạng thái triển khai

| Giai đoạn | Nội dung chính | Trạng thái hiện tại | Tài liệu liên quan |
|---|---|---|---|
| PH01 | Foundation & Hybrid Render PoC | Hoàn thành | [ph01/README.md](tasks/ph01/README.md) |
| PH02 | Pilot Database Index | Đang duyệt xuất bản | [ph02/README.md](tasks/ph02/README.md) |
| PH03–PH04 | Skills, Patterns & Components ban đầu | Có deliverables, mở rộng theo nhu cầu thực tế | [ph03/README.md](tasks/ph03/README.md), [ph04/README.md](tasks/ph04/README.md) |
| PH05 (nền) | Script intake, Draft flow, TTS, Pilot editor | Hoàn thành phần lõi | [ph05/README.md](tasks/ph05/README.md) |
| **Giai đoạn A–E (v1.5 P0)** | **Scene-based Editor, Visual Gallery, Multi-layer Canvas, Timeline/Audio đồng bộ, AI Editing** | **Kế hoạch trọng tâm tiếp theo** | [§10.10 v1.5](../../AI_PROGRAMMING_EXPLAINER_PLAN_v1.5.md#1010-scene-based-editor-và-visual-gallery) |
| **Giai đoạn F (PH06)** | **Quality Control, Validation & Repair Loop** | **Đã lên kế hoạch** | [§12 v1.5](../../AI_PROGRAMMING_EXPLAINER_PLAN_v1.5.md#12-quality-control--self-correction) |
| **Giai đoạn G (PH07 & P1/P2)** | **5 video xuất bản, đo lường, Gallery versioning & mở rộng** | **Đã lên kế hoạch** | [§18, §20, §21 v1.5](../../AI_PROGRAMMING_EXPLAINER_PLAN_v1.5.md#20-definition-of-done--mvp) |
