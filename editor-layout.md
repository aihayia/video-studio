Editor là một workspace chỉnh sửa video chuyên nghiệp, kết hợp giữa trình chỉnh sửa video truyền thống, trình thiết kế đồ họa bằng code và AI Assistant.

Sau khi người dùng hoàn thành bước tạo script, hệ thống chuyển sang màn hình Editor, tự động khởi tạo các scene tương ứng với nội dung kịch bản.

Giao diện sử dụng toàn bộ không gian màn hình, chia thành 5 khu vực chính:
┌─────────────────────────────────────────────────────────────────┐
│                         TOP TOOLBAR                             │
├───────────────┬───────────────────────────────┬─────────────────┤
│               │                               │                 │
│ Gallery       │        Canvas Toolbar         │ Inspector       │
│ Scenes        ├───────────────────────────────┤                 │
│ Assets        │                               │ Properties      │
│               │                               │ Animation       │
│               │         VIDEO CANVAS          │ Parameters      │
│               │                               │ Source Code     │
│               │                               │ AI Assistant    │
│               │                               │                 │
│               ├───────────────────────────────┤                 │
│               │       Playback Controls       │                 │
├───────────────┴───────────────────────────────┴─────────────────┤
│                       TIMELINE TOOLBAR                          │
├─────────────────────────────────────────────────────────────────┤
│ Scene Track                                                     │
│ Visual Track 1                                                  │
│ Visual Track 2                                                  │
│ Visual Track 3                                                  │
│ Voiceover Track                                                 │
│ Music Track                                                     │
│ Sound Effects Track                                             │
└─────────────────────────────────────────────────────────────────┘


Các panel có thể thay đổi kích thước, thu gọn hoặc mở rộng. Canvas luôn là khu vực trung tâm của Editor.

2. Top Toolbar — Thanh công cụ chính
Nằm trên cùng màn hình, quản lý các thao tác ở cấp project.
Thành phần	Chức năng
Back	Quay lại màn hình Script
Project Name	Hiển thị và chỉnh sửa tên project
Save Status	Trạng thái lưu tự động
Undo / Redo	Hoàn tác và khôi phục thao tác
Aspect Ratio	Chọn 16:9, 9:16, 1:1
Resolution	Cấu hình độ phân giải
FPS	Cấu hình frame rate
Theme	Quản lý phong cách hình ảnh
AI Assistant	Mở AI Assistant cấp project
Preview	Xem trước video
Export	Xuất video thành phẩm


3. Left Panel — Thư viện và quản lý nội dung
Panel bên trái có chiều rộng mặc định khoảng 280–320px, có thể thu gọn.

Bao gồm 5 tab.
3.1. Scenes
Hiển thị danh sách scene được tạo từ script.

Mỗi scene card hiển thị:
- Thumbnail.
- Số thứ tự và tên scene.
- Nội dung lời thoại rút gọn.
- Thời điểm bắt đầu và kết thúc.
- Thời lượng.
- Trạng thái tạo visual.
- Trạng thái voiceover.
Ví dụ:
SCENES                         + Add

┌──────────────────────────────┐
│ [Thumbnail]                 │
│ Scene 01 — Introduction     │
│ 00:00 - 00:05               │
│ "Imagine having 100 million │
│ database records..."        │
│ Visuals: Ready              │
└──────────────────────────────┘

┌──────────────────────────────┐
│ [Thumbnail]                 │
│ Scene 02 — Table Scan       │
│ 00:05 - 00:15               │
│ Visuals: Not generated      │
└──────────────────────────────┘


Khi click một scene, playhead di chuyển đến thời điểm bắt đầu của scene và Canvas hiển thị tất cả visual đang hoạt động tại thời điểm đó.

Scene hỗ trợ các thao tác:
- Thêm scene trống.
- Chia scene.
- Sao chép scene.
- Thay đổi thứ tự.
- Chỉnh sửa lời thoại.
- Thay đổi thời lượng.
- Generate Visuals with AI.
- Regenerate Scene.
- Xóa scene.
Scene không sở hữu visual. Khi xóa scene, không được tự động xóa những visual đang xuất hiện xuyên nhiều scene.
3.2. Visual Gallery
Đây là thư viện visual có thể tái sử dụng giữa các scene và project.

Phần đầu Gallery có ô tìm kiếm, bộ lọc engine, category và tags.

Các category mặc định:
Category	Visual mẫu
Infrastructure	Server, Database, Client, Proxy
Network	Packet, Connection, Data Flow
Data Structures	Array, Tree, Stack, Queue
Programming	Code Block, Variable, Function
Algorithms	Sorting, Searching
AI	Token, Vector, Neural Network
Charts	Line Chart, Bar Chart
Effects	Glow, Particle, Highlight
Custom	Visual người dùng đã lưu

Mỗi Gallery Card hiển thị thumbnail hoặc animation preview, tên visual, engine, thời lượng mặc định và phiên bản.
VISUAL GALLERY

[Search visuals...]

[All] [Manim] [HTML] [SVG]

┌─────────────┐ ┌─────────────┐
│   Preview   │ │   Preview   │
│ Binary Tree │ │ Data Flow   │
│ MANIM       │ │ SVG / GSAP  │
└─────────────┘ └─────────────┘

┌─────────────┐ ┌─────────────┐
│   Preview   │ │   Preview   │
│ Server Rack │ │ Code Block  │
│ SVG         │ │ HTML        │
└─────────────┘ └─────────────┘


Mỗi visual hỗ trợ 4 thao tác:
Thao tác	Hành vi
Drag to Canvas	Thêm visual tại vị trí thả
Drag to Timeline	Thêm visual tại thời điểm thả
Use as AI Reference	Cung cấp visual mẫu cho AI
Preview	Xem trước chuyển động mặc định

Khi hover lên thumbnail, có thể phát animation preview ngắn.
3.3. Assets
Quản lý các tài nguyên của project.

Bao gồm hình ảnh, video, SVG, font, texture, background, file âm thanh và source code được import.

Hỗ trợ upload, drag/drop, preview, tìm kiếm và tái sử dụng asset.
3.4. Audio Library
Thư viện tài nguyên âm thanh gồm Voiceover, Background Music, Sound Effects và Ambient Sound.

Cho phép nghe thử và kéo trực tiếp audio xuống timeline.

Audio không phải visual và không được thêm vào Canvas.
3.5. Project Visuals
Hiển thị tất cả visual đã được tạo trong project hiện tại, kể cả những visual chưa được đưa vào timeline.

Khác với Gallery, đây là nơi quản lý các visual cụ thể của video đang làm.

Người dùng có thể lấy lại một visual từ scene trước, sao chép, tạo biến thể hoặc lưu thành template trong Gallery.

4. Center Panel — Video Canvas
Canvas là khu vực hiển thị kết quả tổng hợp của tất cả visual đang hoạt động tại thời điểm playhead.

Canvas không bị giới hạn bởi một animation engine.

Có thể đồng thời chứa:
- HTML/CSS.
- SVG/GSAP.
- Manim.
- Blender.
- Three.js.
- Image.
- Video.
- Text.
4.1. Canvas Toolbar
Thanh công cụ nằm phía trên Canvas.
Công cụ	Chức năng
Select	Chọn visual
Hand	Di chuyển vùng quan sát
Zoom	Phóng to, thu nhỏ Canvas
Add Visual	Thêm visual mới
Add Text	Thêm văn bản
Add Shape	Thêm hình khối
Alignment	Căn chỉnh visual
Snap	Bắt dính đối tượng
Guides	Hiển thị đường căn chỉnh
Grid	Hiển thị lưới
Safe Area	Vùng an toàn khi xem trên điện thoại
Fit	Hiển thị toàn bộ Canvas

Zoom và pan của Canvas chỉ thay đổi góc nhìn trong Editor, không làm thay đổi video đầu ra.
4.2. Canvas Interaction
Khi người dùng chọn một visual, Canvas hiển thị bounding box cùng các điểm điều khiển.
       ■─────────────────■
       │                 │
       │                 │
       │     VISUAL      │
       │                 │
       │                 │
       ■─────────────────■


Hỗ trợ kéo thả vị trí, resize, rotation, multi-select, group, ungroup, căn chỉnh, sao chép và xóa.

Có thể thay đổi thứ tự layer thông qua context menu: Bring Forward, Send Backward, Bring to Front và Send to Back.

Các thao tác này áp dụng cho mọi visual, bất kể engine.
4.3. Add Visual
Khi nhấn nút + Add Visual, hiển thị các phương thức:
ADD VISUAL

Generate with AI
Create HTML / CSS / JS
Create SVG
Create Manim
Import Image
Import Video
Add Text
Add Shape
Choose from Gallery


Nếu chọn Generate with AI, người dùng có thể nhập mô tả, chọn engine hoặc để AI tự chọn, đồng thời chọn các visual tham chiếu từ Gallery.

Sau khi tạo thành công, visual được thêm vào Canvas và Global Timeline.
4.4. Hybrid Layer Rendering
Canvas hỗ trợ hai cơ chế thực thi visual:
Visual	Cơ chế hiển thị
HTML/CSS	Live DOM
SVG	Live SVG
GSAP	Animation theo timeline
Three.js	Canvas/WebGL
Manim	WebM Alpha hoặc PNG Sequence
Blender	Video Alpha hoặc PNG Sequence
Image	Image Layer
Video	Video Layer

Tất cả visual sử dụng chung hệ tọa độ Canvas và được tổng hợp theo thứ tự layer.

Khi playhead thay đổi, Canvas cập nhật trạng thái của tất cả visual tương ứng với thời điểm mới.
4.5. Playback Controls
Nằm phía dưới Canvas.

Bao gồm Play, Pause, Previous Frame, Next Frame, Previous Scene, Next Scene, Loop Playback, thời gian hiện tại và tổng thời lượng.

Cho phép lựa chọn xem trước visual đang chọn, scene đang chọn, một vùng timeline hoặc toàn bộ project.

5. Right Panel — Inspector
Panel bên phải có chiều rộng mặc định khoảng 300–360px.

Nội dung thay đổi tùy thuộc đối tượng đang được chọn.

Nếu không chọn visual, hiển thị thuộc tính project hoặc scene hiện tại.

Nếu chọn visual, hiển thị các tab sau.
5.1. Transform
Các thuộc tính chung áp dụng cho tất cả visual.
Thuộc tính	Điều chỉnh
Position X/Y	Tọa độ
Width / Height	Kích thước
Scale X/Y	Tỷ lệ
Rotation	Góc xoay
Anchor Point	Tâm biến đổi
Opacity	Độ trong suốt
Z-index	Thứ tự hiển thị
Visibility	Ẩn hoặc hiện
Lock	Khóa chỉnh sửa

Mỗi thuộc tính hỗ trợ keyframe nếu phù hợp.
5.2. Timing
Quản lý thời gian hoạt động của visual.
TIMING

Start Time       00:03.00
Duration         00:08.00
End Time         00:11.00

Trim Start       00:00.00
Trim End         00:08.00

Playback Rate    1.0x
Loop             Off


Visual được phép bắt đầu ở scene này và kết thúc ở scene khác.

Không tự động giới hạn duration theo ranh giới scene.
5.3. Style
Điều chỉnh các thuộc tính hình ảnh mà visual hỗ trợ, chẳng hạn màu sắc, font chữ, border, stroke, background, shadow, glow, blur và gradient.

Các thuộc tính riêng phụ thuộc vào parameter schema của visual.

Với Manim đã render, thay đổi màu sắc bên trong visual có thể yêu cầu render lại.
5.4. Parameters
Hiển thị các tham số riêng được khai báo bởi visual.

Ví dụ Binary Tree:
PARAMETERS

Node Count       7
Node Radius      24
Target Value     60

Node Color       #63DDC1
Highlight Color  #F5BC62

Animation Speed  1.2
Show Labels      Yes
Show Edges       Yes


Visual khác nhau có parameter schema khác nhau. Editor tự sinh form từ schema thay vì hardcode form cho từng loại visual.
5.5. Animation
Quản lý External Animation của visual.

Hỗ trợ thêm, sửa, xóa keyframe tại vị trí playhead.

Các thuộc tính hỗ trợ keyframe bao gồm Position, Scale, Rotation, Opacity và các thuộc tính tương thích khác.

Cho phép chọn interpolation và easing:
ANIMATION

Property: Position X

Time             Value       Easing
00:03.00         100         Linear
00:05.00         400         Ease In Out
00:08.00         700         Ease Out

[+ Add Keyframe]


Internal Animation được chỉnh sửa thông qua Parameters hoặc Source Code.
5.6. Source Code
Hiển thị source code của visual.

Tùy thuộc engine, có thể sử dụng Python, HTML, CSS, JavaScript, TypeScript hoặc SVG.

Hỗ trợ syntax highlighting, chỉnh sửa trực tiếp, format code, kiểm tra lỗi và chạy thử.

HTML/SVG có thể cập nhật preview trực tiếp. Manim cần chạy render lại khi source code thay đổi.

Source Code Editor nên có chế độ mở rộng thành một panel lớn hoặc modal để thuận tiện chỉnh sửa code dài.
5.7. AI Assistant
AI Assistant hoạt động theo đối tượng đang được chọn.
AI ASSISTANT

Context:
Scene 02 — Table Scan
Selected Visual: Binary Tree
Engine: Manim

References:
[Binary Tree] [+ Add Reference]

Describe changes:
┌─────────────────────────────┐
│ Giữ nguyên thiết kế nhưng   │
│ thay đổi chuyển động tìm    │
│ kiếm và highlight node 60.  │
└─────────────────────────────┘

[Generate Changes]


AI có thể sửa source code, parameters, transform, internal animation, external animation và timing.

Phạm vi chỉnh sửa có thể là visual đang chọn, nhiều visual được chọn, scene hiện tại hoặc toàn bộ project.

AI cần hiển thị thay đổi để người dùng có thể chấp nhận, hủy bỏ hoặc undo.

6. Bottom Panel — Global Timeline
Đây là khu vực quan trọng nhất của Editor, chiếm khoảng 30–40% chiều cao màn hình theo mặc định.

Timeline sử dụng thời gian tuyệt đối của project.
                         GLOBAL TIMELINE

             0s       5s       10s      15s      20s
              │        │         │        │        │
Scenes        [Scene 01][Scene 02][Scene 03        ]

Visual 01     [Background─────────────────────────]
Visual 02        [HTML Title─────]
Visual 03          [Manim Tree─────────────]
Visual 04               [SVG Data Flow────────────]
Visual 05                         [Code Block─────]

Voiceover     [Narration──────────────────────────]
Music         [Background Music───────────────────]
Sound FX           [FX]       [FX]         [FX]


6.1. Timeline Toolbar
Bao gồm các chức năng Add Track, Add Visual, Add Audio, Split, Delete, Duplicate, Snap, Zoom Timeline, Fit Timeline, Ripple Editing và Loop Region.
6.2. Scene Track
Scene Track nằm ở trên cùng Timeline.

Hiển thị các phân đoạn nội dung của script dưới dạng marker hoặc range.

Scene Track phục vụ điều hướng, quản lý nội dung và cung cấp context cho AI.

Scene Track không phải visual layer và không trực tiếp tạo ra hình ảnh khi render.
6.3. Visual Tracks
Visual Track chứa các visual clip.

Không phân chia track cố định theo engine. Một track có thể chứa Manim, HTML, SVG hoặc media ở các thời điểm khác nhau.

Mỗi visual clip hiển thị tên, thumbnail, engine, thời lượng, render status và keyframe indicator.

Hỗ trợ kéo thả, thay đổi thời điểm xuất hiện, resize, trim, split, duplicate, di chuyển giữa các track và kéo dài xuyên qua nhiều scene.
6.4. Track Controls
Phần đầu mỗi track có các chức năng:
- Đổi tên track.
- Hide/Show.
- Lock/Unlock.
- Solo.
- Collapse/Expand.
- Thay đổi thứ tự.
- Xóa track.
Thứ tự track quyết định thứ tự tổng hợp hình ảnh mặc định.
6.5. Audio Tracks
Audio Track tách biệt với Visual Track.
VOICEOVER    ──▁▃▅▂▆▃▁▅▃▇▂▁────────
MUSIC        ──▂▂▃▂▃▂▃▂▃▂▃▂────────
SOUND FX           [Click]       [Whoosh]


Hiển thị waveform và hỗ trợ trim, split, volume, fade in/out, mute, solo, playback rate và audio mixing.
6.6. Keyframe Track
Khi mở rộng một visual clip, hiển thị các animation property bên dưới.
Binary Tree     [──────────────────────────]

  Position X       ◆────────◆────────◆
  Position Y       ◆─────────────────◆
  Scale            ◆────◆
  Rotation                   ◆───────◆
  Opacity       ◆──◆─────────────────◆


Người dùng có thể di chuyển keyframe trực tiếp trên timeline hoặc thay đổi giá trị trong Inspector.
6.7. Playhead
Playhead là vị trí thời gian hiện tại của toàn bộ project.

Khi kéo playhead:
- Canvas cập nhật các visual đang hoạt động.
- Manim hiển thị frame tương ứng.
- HTML/SVG cập nhật trạng thái animation.
- Inspector cập nhật giá trị nội suy.
- Audio seek tới thời điểm tương ứng.
- Scene hiện tại được xác định tự động.

7. Luồng làm việc của người dùng
Trường hợp 1: Tạo visual thủ công
Người dùng chọn scene, kéo visual từ Gallery vào Canvas, thay đổi vị trí và kích thước, điều chỉnh timing trên Timeline, sửa parameters và thêm keyframe nếu cần.
Trường hợp 2: Tạo visual bằng AI
Người dùng chọn scene, chọn Generate Visuals, tùy chọn thêm reference từ Gallery và nhập yêu cầu.

AI phân tích script, các visual đang tồn tại và Global Theme. Sau đó AI tạo một hoặc nhiều visual, đặt chúng vào Canvas và Timeline với timing phù hợp.
Trường hợp 3: Tái sử dụng visual giữa các scene
Người dùng chọn visual đã xuất hiện ở scene trước, kéo dài clip sang scene tiếp theo hoặc tạo instance mới nếu cần thay đổi độc lập.

Nếu kéo dài clip hiện tại, internal animation tiếp tục theo thời gian của visual, không bị reset khi chuyển scene.
Trường hợp 4: Chỉnh sửa visual bằng AI
Người dùng chọn visual trên Canvas hoặc Timeline, mở AI Assistant, nhập yêu cầu thay đổi và xem preview kết quả.

AI chỉ sửa các thành phần nằm trong phạm vi được yêu cầu.
Trường hợp 5: Lưu visual để tái sử dụng
Người dùng chọn visual đã hoàn thiện, chọn Save to Gallery, nhập tên, category, tags và các parameters muốn công khai.

Visual được lưu thành template mới cùng source code, preview và animation.

8. Nguyên tắc bắt buộc khi triển khai
Nguyên tắc	Yêu cầu
Global Timeline First	Timeline là nguồn thời gian duy nhất
Scene Independent	Scene không giới hạn visual
Multi-layer	Nhiều visual cùng xuất hiện trong một frame
Multi-engine	Không phụ thuộc duy nhất vào Manim
Hybrid Rendering	Kết hợp live layer và pre-rendered layer
Two-level Animation	Internal và External Animation
Non-destructive Editing	Giữ nguyên source code và asset gốc
Reusable Visuals	Tích lũy visual qua Gallery
AI Native	AI có thể thực hiện các thao tác chỉnh sửa
Selective Rendering	Chỉ render lại thành phần cần thiết
Deterministic Rendering	Cùng một thời điểm phải cho kết quả nhất quán
Extensible Architecture	Có thể bổ sung engine mới

9. Những điểm cần đặc biệt lưu ý
Có một số quyết định kiến trúc tôi đề xuất để tránh phát sinh lỗi về sau:

Scene Track không được điều khiển vòng đời của visual. Scene chỉ quản lý nội dung và khoảng thời gian diễn giải.

Canvas và Timeline phải sử dụng chung một Editor State. Khi thay đổi vị trí hoặc timing ở một nơi, các khu vực khác phải cập nhật tương ứng.

AI và người dùng phải sử dụng chung Editor Action API, để thao tác của AI cũng hỗ trợ validation, undo/redo và lưu project.

Source code là dữ liệu gốc, video đã render chỉ là cache. Không được mất khả năng chỉnh sửa sau khi render.

Preview và Export phải sử dụng chung logic tính toán frame, tránh trường hợp xem trước một kiểu nhưng xuất video lại khác.

Không thực thi trực tiếp Python hoặc JavaScript do AI tạo với toàn quyền truy cập hệ thống. Cần môi trường thực thi cách ly.

Đây là bản đặc tả Editor theo kiến trúc mới nhất mà chúng ta đã trao đổi. Các kích thước panel, cách bố trí tab và thứ tự công cụ là đề xuất của tôi, chưa đối chiếu với giao diện và source code bạn đang triển khai. Khi giao cho Codex, có thể sử dụng tài liệu này làm yêu cầu chức năng, đồng thời yêu cầu tận dụng các implementation phù hợp từ HyperFrames thay vì viết lại toàn bộ.