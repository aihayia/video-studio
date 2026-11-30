# Mở draft đã duyệt trong Scene Manager

- **Giai đoạn** [Stage A — Kết nối Script, Scene Manager & Editor Shell](../../../implementation-plan.md#giai-đoạn-a-p0--kết-nối-script-scene-manager--editor-shell)
- **Phê duyệt** Đã duyệt trong hội thoại.

Màn hình New video đã lưu kịch bản đã duyệt và scene breakdown. Thêm **Open Editor** để mở dữ liệu đó trong Scene Manager và tiếp tục chỉnh sửa một dự án đã lưu.

Luồng người dùng đi từ draft đã duyệt → Open Editor → chọn scene → xem canvas và thông tin → chỉnh sửa → Save → mở lại.

## 1. Mục tiêu và tiêu chí nghiệm thu

- Draft có kịch bản đã duyệt và scene breakdown có thể mở trong Editor. Draft chưa có scene dẫn người dùng đến bước **Generate scenes** hiện có.
- Lần mở đầu tạo đúng một dự án và giữ ID, thứ tự, lời thoại, mục tiêu và thời lượng dự kiến của các scene.
- Chọn scene cập nhật phần thông tin đang hiển thị. Người dùng có thể đổi tên scene, lưu và mở lại.
- Mở lại từ cùng một draft giữ các chỉnh sửa trong Editor. Hai yêu cầu mở đồng thời trả về cùng một dự án. Ghi từ revision cũ bị từ chối.

## 2. Giải pháp đề xuất và điểm tích hợp

Dùng ID của browser draft để tra dự án Editor đã tạo. Lần mở đầu đọc `approvedScript` và `scenes` từ bản lưu trong `scripts/video-draft.mjs`. Lưu ID và revision nguồn vào `editor_project.json` cùng các scene đã nhập. Dùng mẫu ghi nguyên tử và kiểm tra revision của `scripts/editor-project.mjs` cho store Scene Manager. Store pilot hiện xác thực riêng dự án Database Index.

Giữ draft và dự án Editor ở hai vị trí lưu trữ. Dự án Editor sở hữu các chỉnh sửa sau khi nhập. Lần mở lại không nhập lại dữ liệu nguồn. Phần canvas đa layer, quản lý audio và thao tác cấu trúc scene tiếp tục theo [lộ trình v1.5](../../../implementation-plan.md).

### Bố cục Editor

Editor có sáu vùng theo v1.5. Bảng sau mô tả đích đến của từng vùng và phần được thực hiện trong lát cắt đầu.

| Vùng | Hành vi khi hoàn thiện | Lát cắt đầu |
|---|---|---|
| Thanh công cụ trên cùng | Tên project, trạng thái lưu, Save, Undo/Redo, Preview, Export | Hiển thị tên project, trạng thái lưu và Save. Có đường dẫn quay về draft nguồn. |
| Scene strip | Thumbnail, tên, duration, chọn scene, thêm, duplicate, reorder, split và xóa | Danh sách scene theo thứ tự đã nhập; mỗi mục có tên, thời lượng và trạng thái. Chọn scene bằng chuột hoặc bàn phím. |
| Panel trái | Gallery tìm kiếm visual tái sử dụng và tab Layers của scene đang chọn | Hiển thị Layers của scene đang chọn; scene mới có danh sách rỗng và thông báo chưa thêm visual. |
| Canvas giữa | Hiển thị các visual đang hoạt động, chọn và biến đổi trực tiếp | Hiển thị canvas trống đúng tỷ lệ 9:16 cho scene mới. Dùng nền caro để nhận biết vùng trong suốt. |
| Inspector phải | Thuộc tính scene khi chưa chọn visual; transform, timing, parameters và source khi chọn visual | Hiển thị tên scene có thể sửa; narration, visual objective, duration và trạng thái ở dạng đọc. |
| Timeline dưới | Project Timeline và Scene Timeline dùng chung playhead, visual clips, keyframes và audio | Hiển thị các scene nối tiếp theo durationFrames; chọn đoạn scene cập nhật selection và Inspector. |

Trên màn hình hẹp, giữ canvas và scene strip trong luồng chính, đưa panel thông tin xuống dưới. Các vùng có nội dung dài được cuộn riêng để nút Save luôn có thể truy cập.

### Chọn scene và cập nhật giao diện

- Lần mở đầu chọn scene đầu tiên. Scene strip, Layers, canvas, Inspector và đoạn timeline cùng phản ánh một scene đang chọn.
- Chọn scene khác giữ tên đang sửa trong bộ nhớ project, kể cả khi chưa bấm Save. Quay lại scene cũ hiển thị tên đã sửa.
- Scene strip hiển thị duration theo giây từ durationFrames/FPS. Timeline tính điểm bắt đầu bằng tổng durationFrames của các scene đứng trước.
- Chọn scene chỉ cập nhật giao diện. AI chạy khi người dùng chủ động gọi một hành động tạo hoặc chỉnh sửa.
- Scene chưa có visual hiển thị trạng thái empty. Người dùng vẫn có thể chọn, sửa tên và lưu.

### Background và visual độc lập

Background của scene là tùy chọn. Khi tạo dự án Editor lần đầu, giữ phần hướng dẫn background trong dữ liệu scene và khởi tạo visualIds rỗng theo §10.10.2. Màu nền hay HTML có thể được thêm khi người dùng muốn tạo visual tương ứng. Mỗi visual có canvas trong suốt theo mặc định.

Các nguồn và preview đã tạo ở màn hình Draft tiếp tục được tham chiếu trong thông tin nguồn của dự án. Lát cắt này tạo cấu trúc Scene Manager với scene trống; việc chuyển các nguồn Draft thành VisualInstance cần hợp đồng template/instance ở Stage B. Giao diện cần nói rõ scene chưa được thêm visual khi mở lần đầu.

### Sửa tên và lưu project

- Tên scene được nhập từ title nếu có; khi draft hiện tại chưa có title, dùng tên Scene 1, Scene 2 theo thứ tự.
- Sửa tên làm project chuyển sang trạng thái có thay đổi chưa lưu. Nút Save lưu toàn bộ tên scene đã chỉnh trong phiên.
- Tên trống hoặc chỉ có khoảng trắng hiển thị lỗi tại trường và chặn Save. Giữ nguyên nội dung người dùng đang nhập để họ sửa.
- Trong khi lưu, hiển thị trạng thái đang lưu và chặn thao tác Save lặp lại. Khi thành công, cập nhật revision và trạng thái đã lưu.
- Khi lỗi mạng, giữ thay đổi cục bộ và cho phép thử lưu lại. Khi xung đột revision, hiển thị lựa chọn tải bản lưu mới; chỉ thay nội dung đang sửa sau khi người dùng xác nhận tải lại.
- Khi rời trang có thay đổi chưa lưu, trình duyệt hỏi xác nhận. URL chứa ID project để mở trực tiếp sau khi khởi động lại server.

### Dữ liệu nhập và quyền sở hữu

| Trường scene trong Editor | Nguồn khi nhập lần đầu |
|---|---|
| id | ID scene của draft |
| title | title nếu có, hoặc tên mặc định theo thứ tự |
| narration | Excerpt nguyên văn đã được duyệt |
| visualObjective | goal; giữ hướng dẫn background, Manim và web trong metadata nguồn |
| durationFrames | Làm tròn lên từ thời lượng scene theo FPS của project; bao phủ take đã có nếu dài hơn estimate |
| background | Chưa chọn background khi khởi tạo scene trống |
| transition | Cut |
| visualIds | Danh sách rỗng |
| state | empty khi chưa có visual |

Project giữ sourceDraftId và sourceDraftRevision để xác định dữ liệu đã nhập. Thao tác mở Editor ưu tiên project hiện có của draft đó. Lát cắt này dùng profile draft 360 × 640 @ 15 fps từ luồng hiện tại; Render Profiles nâng cao thuộc Stage E.

### Tham chiếu HyperFrames cho timeline

Đối chiếu EditorShell, PreviewPane, TimelinePane và timelineRulerGeometry tại commit ef916399c. Timeline của Video Studio có track header, clip theo tỷ lệ thời lượng, thước thời gian, playhead, scrub bằng chuột, phím trái/phải, Home/End, bước một frame và zoom cuộn ngang. Seek qua ranh giới scene cập nhật selection và Inspector; chọn scene đưa playhead đến frame đầu scene.

Hàm tính khoảng tick được chuyển từ HyperFrames sang JavaScript, có nguồn và giấy phép tại docs/reuse-registry.md. Các thao tác drag/trim/split clip tiếp tục thuộc các lát cắt Scene Manager sau.

### Các bước tiếp nối trong Stage A

Sau lát cắt mở và lưu, Stage A bổ sung Add Scene, Duplicate, Delete, reorder, đổi duration và Split at playhead. Mỗi bước cần mô tả dữ liệu và thao tác Undo/Redo trước khi triển khai. Split và thay duration phải xét visual/audio cùng cảnh báo nội dung bị ảnh hưởng như v1.5 yêu cầu.

## 3. Các bước thực hiện

1. Viết kiểm thử cho nhập, mở đồng thời, lưu, mở lại và ghi từ revision cũ.
2. Thêm API và store dự án Editor để nhập từ draft đã duyệt.
3. Thêm **Open Editor** và màn hình chọn scene, xem lời thoại và sửa tên.
4. Chạy kiểm thử trình duyệt cho luồng mở và lưu, cùng hồi quy New video và pilot.

## 4. File dự kiến thay đổi

| Khu vực | Thay đổi |
|---|---|
| `scripts/preview-editor.mjs` và store Scene Manager | Mở, đọc và cập nhật dự án theo revision. |
| `editor/new-video.jsx`, `editor/main.jsx` và màn hình Scene Manager | Đi từ draft sang Editor, chọn scene và lưu tên. |
| `tests/` | Kiểm tra việc nhập và giữ chỉnh sửa khi mở lại. |

## 5. Trường hợp ngoại lệ

| Tình huống | Hành vi |
|---|---|
| Draft chưa duyệt hoặc chưa có scene | Hiển thị điều kiện cần hoàn thành. |
| Mở lại sau khi nội dung nguồn thay đổi | Mở dự án đã lưu, giữ các chỉnh sửa trong Editor. |
| Hai tab cùng lưu | Tab thứ hai nhận lỗi revision và có thể tải lại dữ liệu. |

## 6. Kịch bản nghiệm thu

1. Mở một draft có hai scene và đối chiếu ID, thứ tự, lời thoại và mục tiêu.
2. Đổi tên scene thứ hai, mở lại từ draft và xác nhận rằng tên mới vẫn còn.
3. Gửi hai yêu cầu mở cùng lúc và xác nhận chúng trả về cùng một dự án.
4. Tải dự án trong hai tab, lưu từ tab đầu và xác nhận tab thứ hai được báo xung đột.
5. Chọn scene từ scene strip rồi từ timeline; xác nhận cả hai cập nhật cùng canvas, Layers và Inspector.
6. Đổi tên ở scene thứ nhất, chuyển sang scene thứ hai rồi quay lại. Save và reload phải giữ tên mới.
7. Mở scene empty; xác nhận canvas có tỷ lệ 9:16, nền caro và Layers rỗng. Đối chiếu metadata nguồn với các hướng dẫn và preview đã có trong Draft.
8. Nhập tên chỉ có khoảng trắng hoặc mô phỏng lưu lỗi mạng; xác nhận giao diện báo lỗi và giữ nội dung đang chỉnh.

## 7. Kết quả thực thi

Đã thêm Open Editor vào draft đã duyệt, store Scene Manager dùng revision và màn hình Editor có scene strip, Layers, canvas trong suốt, Inspector và timeline chọn scene. Người dùng có thể đổi tên nhiều scene và lưu cùng lúc. Dữ liệu nằm trong thư mục editor của draft, trong editor_project.json schemaVersion 2.

Kiểm thử API xác nhận hai yêu cầu mở đồng thời trả cùng project, giữ metadata nguồn và tên đã sửa khi mở lại, từ chối tên trống và revision cũ. Kiểm thử Chrome xác nhận selection giữa strip và timeline, giữ tên khi chuyển scene, lưu/reload và xử lý xung đột giữa hai tab. Canvas giữ tỷ lệ 9:16. Các visual đã tạo trong Draft được giữ dưới dạng tham chiếu nguồn.

Build thành công. Bộ kiểm thử Editor có 25 bài đạt, một bài Docker tùy chọn được bỏ qua. Kiểm thử riêng cho Scene Manager cũng xác nhận lỗi mạng giữ tên chưa lưu và cho phép thử lại.
