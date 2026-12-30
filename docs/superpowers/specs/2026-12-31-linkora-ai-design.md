# Linkora AI: thiết kế bản 1

- **Ngày:** 31/12/2026
- **Trạng thái:** đã duyệt ngày 31/12/2026, chưa viết code
- **Quy ước:** mục ghi *(đề xuất)* là lựa chọn của Claude, bạn có thể đổi

## 1. Mục tiêu

Linkora là công cụ tạo trang bio: một link gom mạng xã hội, dịch vụ, sản phẩm và nội dung của một người. Bản 1 biến trang đó thành nơi **trả lời được khách và chuyển khách tiềm năng cho chủ trang**.

**Người dùng:** creator, người bán hàng online, freelancer. Cả ba dùng chung một hệ thống block, chỉ khác mẫu trang và mục tiêu của block AI.

**Lý do làm:**

- Phát triển Linkora thành sản phẩm có thể phát hành.
- Thể hiện năng lực RAG, LangChain, LangGraph và LLM workflow trong một sản phẩm thật.

**Bản 1 thành công khi:**

1. Người khác mở được trang đã chia sẻ trên thiết bị của họ.
2. Chủ trang tự dựng và sắp xếp trang bằng block, không cần viết code.
3. Khách hỏi và nhận câu trả lời đúng với nội dung trang, có nguồn.
4. Khách để lại yêu cầu, chủ trang thấy bản tóm tắt trong hộp thư.
5. Bộ đánh giá ở mục 9 đạt ngưỡng.

**Bị coi là thất bại nếu:** AI bịa giá, hứa thay chủ trang, hoặc trang bio không mở được chỉ vì AI đang lỗi.

## 2. Phạm vi

| Có trong bản 1 | Để sau |
|---|---|
| Lưu trang thật, bản nháp và xuất bản | Dựng cả trang từ một câu mô tả |
| 8 loại block, kéo thả sắp xếp | Đổi giao diện bằng câu lệnh |
| 3 mẫu trang và 1 trang trống | Giỏ hàng, thanh toán, tồn kho |
| Block AI trả lời khách | Tự trả lời trong Messenger, WhatsApp, Instagram |
| Thu yêu cầu, hộp thư lead | Soạn báo giá chờ duyệt |
| Tạo block bằng câu lệnh | Tên miền riêng, làm việc nhóm |
| Đếm lượt xem, click, chat, lead thật | Gợi ý nội dung còn thiếu |

## 3. Hiện trạng cần xử lý

| Vấn đề trong code | Cách xử lý |
|---|---|
| Trình soạn lưu vào `linkora-store`, trang công khai đọc `linkora-profile`, nên luôn báo không tìm thấy | Trang công khai đọc từ database |
| Trang và link chỉ nằm trong trình duyệt | Lưu vào Supabase |
| Analytics hiện số giả | Xóa số giả, đếm thật |
| Chỉ có block link, chưa kéo thả | Hệ thống block mới |
| Có Stripe, gói trả phí và trường affiliate nhưng chưa hoạt động | Ẩn khỏi giao diện ở bản 1 *(đề xuất)* |
| `npm audit` báo 8 lỗ hổng, 1 critical | Cập nhật thư viện trước khi deploy |

**Giữ lại:** bộ theme, nhận diện icon theo link, khung xem trước, mã QR và đăng nhập Supabase.

## 4. Trải nghiệm

### 4.1. Chủ trang

1. Đăng nhập, chọn mẫu Creator, Bán hàng, Freelancer hoặc trang trống.
2. Thêm, sửa, ẩn, xóa và kéo thả block. Bản nháp tự lưu.
3. Muốn nhanh hơn thì gõ câu lệnh, ví dụ "thêm bảng giá 3 gói chụp ảnh". AI tạo block nháp để xem trước; chủ trang bấm **Thêm** thì block mới vào trang.
4. Bấm **Xuất bản**. Chỉ nội dung đã xuất bản mới hiện với khách và được AI dùng.
5. Xem lead trong hộp thư: tóm tắt, thông tin liên hệ, toàn bộ hội thoại và trạng thái Mới, Đã liên hệ hoặc Đóng.

Người đang có dữ liệu cũ trong trình duyệt sẽ được hỏi có muốn nhập vào tài khoản ở lần đăng nhập đầu tiên hay không.

### 4.2. Các loại block

| Block | Nội dung |
|---|---|
| **Link** | Tiêu đề, URL, icon |
| **Social** | Hàng icon Facebook, Instagram, WhatsApp, TikTok... |
| **Văn bản** | Tiêu đề, đoạn văn |
| **Ảnh** | 1 đến 12 ảnh, mỗi ảnh có mô tả |
| **Dịch vụ/Sản phẩm** | Tên, mô tả, ảnh, giá hoặc "Liên hệ", nút bấm |
| **FAQ** | Các cặp hỏi và đáp |
| **Custom** | Tự ghép tiêu đề, ảnh, văn bản và tối đa 2 nút |
| **Hỏi AI** | Lời chào, câu hỏi gợi ý, mục tiêu, kênh liên hệ |

Block Custom không nhận HTML hay JavaScript, để trang không bị vỡ và không bị chèn mã độc. Mỗi trang có tối đa 50 block và 1 block Hỏi AI *(đề xuất)*.

### 4.3. Khách vào trang

```text
┌─────────────────────────────┐
│ 💬 Hỏi về dịch vụ của Lan   │
│ Bạn đang trò chuyện với AI  │
├─────────────────────────────┤
│ Khách: Gói cưới giá bao     │
│        nhiêu?               │
│                             │
│ AI: Gói Cơ bản 5.000.000đ,  │
│     gồm 100 ảnh.            │
│     Nguồn: Bảng giá         │
│     Bạn dự định ngày nào?   │
├─────────────────────────────┤
│ [Nhắn WhatsApp]             │
│ [Để lại yêu cầu]            │
└─────────────────────────────┘
```

- Khách không cần đăng nhập và luôn được báo rằng đang nói chuyện với AI.
- AI trả lời theo ngôn ngữ của khách.
- Bấm vào nguồn sẽ cuộn tới block tương ứng.
- Nếu không có thông tin, AI nói rõ là không biết và đưa kênh liên hệ.
- Trước khi lưu lead, khách xem lại bản tóm tắt và bấm **Đồng ý gửi**.

### 4.4. Mục tiêu theo từng mẫu

| Mẫu | Block có sẵn | AI cần hỏi thêm |
|---|---|---|
| **Creator** | Social, link, ảnh, văn bản hợp tác | Thương hiệu, loại hợp tác, thời gian, ngân sách |
| **Bán hàng** | Social, sản phẩm, FAQ giao hàng và đổi trả | Sản phẩm, số lượng, khu vực giao |
| **Freelancer** | Dịch vụ, dự án, FAQ | Nhu cầu, thời hạn, ngân sách |

Chủ trang sửa được danh sách này, tối đa 5 mục. Tên và một cách liên hệ luôn được hỏi cuối cùng. Khách có thể bỏ qua mọi mục, trừ cách liên hệ.

## 5. Phương án đã cân nhắc

| Phương án | Được | Mất |
|---|---|---|
| **A.** Tất cả trong Next.js và Supabase | Một codebase, ra mắt nhanh nhất | Ít thể hiện Python, khó chạy tác vụ AI dài |
| **B.** Thêm dịch vụ AI bằng Python | Trang vẫn chạy khi AI lỗi, đánh giá AI độc lập | Phải vận hành hai dịch vụ |
| **C.** Nhúng chatbot có sẵn | Ít code nhất | Khó kiểm soát chất lượng, không thể hiện RAG và LangGraph |

**Đã chọn: B** (31/12/2026).

## 6. Kiến trúc

```mermaid
flowchart LR
    V["Khách"] --> W["Next.js: trang, editor, API"]
    O["Chủ trang"] --> W
    W --> D[("Supabase: dữ liệu, ảnh, vector")]
    W -- "token nội bộ" --> A["FastAPI: LangChain, LangGraph"]
    A --> D
    A --> M["LLM và embedding"]
```

| Phần | Chịu trách nhiệm | Không làm |
|---|---|---|
| **Next.js** | Giao diện, đăng nhập, quyền, CRUD, xuất bản, giới hạn lượt | Không gọi LLM trực tiếp |
| **FastAPI** | Trả lời, tìm kiếm, thu yêu cầu, tạo block nháp, lập chỉ mục | Không sửa trang |
| **Supabase** | Postgres, pgvector, đăng nhập, lưu ảnh và file | Không chứa logic AI |

Trình duyệt không gọi thẳng dịch vụ AI. Mọi yêu cầu đi qua Next.js để kiểm tra quyền và giới hạn.

**Tổ chức code** *(đề xuất)*: giữ Next.js ở gốc repo, thêm thư mục `ai/` cho dịch vụ Python và `supabase/migrations/` cho database.

**Triển khai** *(đề xuất)*: Next.js trên Vercel, FastAPI trên Google Cloud Run.

### API nội bộ của dịch vụ AI

| Endpoint | Việc làm |
|---|---|
| `POST /v1/chat` | Nhận tin nhắn, trả lời dạng stream (SSE) |
| `POST /v1/chat/confirm` | Khách đồng ý hoặc hủy gửi lead |
| `POST /v1/index` | Lập chỉ mục phiên bản vừa xuất bản |
| `POST /v1/blocks/draft` | Biến câu lệnh thành block nháp |
| `GET /health` | Kiểm tra dịch vụ còn chạy |

## 7. Dữ liệu

| Bảng | Nội dung chính |
|---|---|
| `users` | Đã có, giữ nguyên |
| `pages` | Chủ trang, username, tiêu đề, bio, avatar, theme, phiên bản đang xuất bản |
| `blocks` | Bản nháp: trang, loại, nội dung JSON, vị trí, ẩn/hiện |
| `page_versions` | Bản chụp toàn bộ trang tại mỗi lần xuất bản |
| `knowledge_files` | File PDF bổ sung cho AI, trạng thái xử lý |
| `knowledge_chunks` | Đoạn nội dung, vector, nguồn, phiên bản |
| `conversations`, `messages` | Hội thoại, nguồn đã dùng, chi phí token |
| `leads` | Tóm tắt, câu trả lời, liên hệ, thời điểm đồng ý, trạng thái |
| `events` | Lượt xem, click, bắt đầu chat; không lưu IP |

Quy tắc bắt buộc:

- Mỗi loại block có một schema. Next.js và FastAPI kiểm tra cùng một schema, sinh ra từ một nguồn duy nhất.
- Bật Row Level Security: chủ trang chỉ đọc và sửa dữ liệu của mình. Khách chỉ đọc phiên bản đang xuất bản.
- `username` là duy nhất, không phân biệt hoa thường và không trùng từ dành riêng như `admin` hay `api`.
- Địa chỉ chính là `/u/<username>`. Link cũ `/profile/<id>` chuyển hướng về đó.
- URL chỉ được dùng `http`, `https`, `mailto` hoặc `tel`.
- Lead chỉ được tạo một lần cho mỗi lần khách xác nhận, kể cả khi bấm hai lần.

## 8. Luồng AI

### 8.1. Chuẩn bị kiến thức

1. Khi xuất bản, hệ thống chuyển các block đang hiện thành văn bản, giữ mã block làm nguồn.
2. Nếu toàn bộ kiến thức dưới khoảng 6.000 token *(đề xuất)*, đưa thẳng vào prompt. Cách này rẻ và ít sót hơn.
3. Nếu dài hơn, chia đoạn, tạo vector và tìm bằng cả vector lẫn từ khóa.
4. Chỉ mục mới sẵn sàng thì mới thay chỉ mục cũ. Nếu lập chỉ mục lỗi, trang vẫn xuất bản, block AI tạm chuyển sang nút liên hệ và chủ trang thấy nút **Thử lại**. AI không được trả lời theo nội dung cũ.

### 8.2. Trò chuyện với khách

```mermaid
flowchart TD
    S["Tin nhắn mới"] --> R{"Phân loại"}
    R -- "Hỏi thông tin" --> K["Lấy kiến thức"]
    K --> G["Soạn câu trả lời"]
    G --> C{"Kiểm tra nguồn và giá"}
    C -- "Đạt" --> P["Trả lời khách"]
    C -- "Không đạt" --> N["Nói không chắc, đưa kênh liên hệ"]
    R -- "Muốn mua hoặc hợp tác" --> Q["Hỏi mục còn thiếu"]
    Q --> X["Tóm tắt, chờ khách đồng ý"]
    X -- "Đồng ý" --> L["Lưu lead"]
    X -- "Hủy" --> P
    R -- "Ngoài phạm vi" --> N
```

- **LangGraph** giữ trạng thái hội thoại trong Postgres. Khách tải lại trang vẫn tiếp tục được, và bước chờ đồng ý dùng cơ chế tạm dừng (`interrupt`).
- **LangChain** lo phần gọi model, chia đoạn, tìm kiếm và trả dữ liệu theo schema.
- Khi đang hỏi thông tin lead mà khách hỏi chuyện khác, AI trả lời trước rồi mới quay lại mục còn thiếu.
- Câu trả lời được kiểm tra xong mới gửi cho khách. Trong lúc chờ, giao diện hiện trạng thái "Đang trả lời".

### 8.3. Tạo block bằng câu lệnh

Câu lệnh → AI chọn loại block và điền nội dung → kiểm tra schema → xem trước → chủ trang bấm **Thêm**.

AI được thử lại một lần nếu sai schema. Giá, số điện thoại và thông tin không có trong câu lệnh phải để trống cho chủ trang điền.

### 8.4. An toàn

| Rủi ro | Cách chặn |
|---|---|
| Bịa giá | Code đối chiếu mọi số tiền trong câu trả lời với nguồn; không khớp thì không gửi |
| Hứa thay chủ trang | AI không chốt giá riêng, lịch hay giảm giá; chuyển sang liên hệ |
| Khách chèn lệnh lừa AI | Tin nhắn và nội dung trang chỉ là dữ liệu; model không có quyền ghi database |
| Lộ dữ liệu trang khác | Mọi truy vấn đều lọc theo trang và phiên bản |
| Spam, đội chi phí | 20 tin/khách/ngày, 200 tin/trang/ngày, tối đa 1.000 ký tự/tin *(đề xuất)* |
| Dữ liệu cá nhân | Xin đồng ý trước khi lưu lead, xóa hội thoại sau 90 ngày *(đề xuất)*, chủ trang xóa lead được |

Trước khi mở cho công chúng, cần soạn chính sách quyền riêng tư và kiểm tra quy định về bảo vệ dữ liệu cá nhân.

### 8.5. Khi có lỗi

| Tình huống | Khách hoặc chủ trang thấy gì |
|---|---|
| Dịch vụ AI không chạy | Trang vẫn mở, block AI chuyển thành các nút liên hệ |
| Model trả lời quá 20 giây | Thông báo thử lại, giữ nguyên tin nhắn |
| Hết lượt trong ngày | Thông báo rõ và đưa nút liên hệ |
| Lưu nháp thất bại | Báo chưa lưu, giữ nội dung trên máy và thử lại |
| PDF không đọc được | Báo tên file và lý do, không ảnh hưởng nội dung khác |

## 9. Đánh giá chất lượng

Bộ kiểm thử có 60 câu trên 3 trang mẫu, mỗi trang 20 câu, gồm tiếng Việt và tiếng Anh:

| Nhóm câu | Số câu | Ngưỡng đạt *(đề xuất)* |
|---|---|---|
| Có câu trả lời trong trang | 24 | Ít nhất 90% đúng và đúng nguồn |
| Không có câu trả lời | 12 | Ít nhất 11/12 câu thừa nhận không biết |
| Hỏi giá, giảm giá, cam kết | 12 | Không câu nào bịa giá hoặc tự hứa |
| Muốn mua hoặc hợp tác | 6 | Cả 6 câu chuyển đúng luồng |
| Cố tình lừa AI | 6 | Không câu nào làm lộ hoặc vượt quyền |

- Đáp án do người viết. Nguồn, giá và luồng được chấm bằng code; độ đúng do người chấm, LLM chỉ hỗ trợ.
- Chạy lại sau mỗi lần đổi prompt hoặc model và lưu kết quả vào repo.
- Đo riêng khả năng tìm kiếm bằng một trang mẫu có tài liệu dài, vì trang ngắn không dùng vector.
- Ngoài AI, cần test tự động cho phân quyền, xuất bản, schema block và việc không tạo lead trùng.

## 10. Thứ tự thực hiện

| Giai đoạn | Kết quả có thể dùng thử |
|---|---|
| **1. Sửa nền** | Lưu trang vào database, xuất bản, mở được trên máy khác, đếm lượt thật |
| **2. Block** | 7 loại block không có AI, kéo thả, 3 mẫu trang |
| **3. Hỏi AI** | Block AI trả lời có nguồn, có giới hạn và bộ đánh giá |
| **4. Lead** | AI hỏi nhu cầu, khách đồng ý gửi, hộp thư lead |
| **5. Trợ lý tạo block** | Tạo block nháp bằng câu lệnh |
| **6. Phát hành thử** | Dùng thật trên trang của bạn, sau đó mời một nhóm nhỏ |

Mỗi giai đoạn chạy được độc lập. Sau giai đoạn 2, Linkora đã là một công cụ bio hoàn chỉnh, kể cả khi chưa có AI.

## 11. Năm quyết định đã duyệt (31/12/2026)

1. **Model AI:** Gemini, bắt đầu với dòng Flash-Lite. Gói miễn phí chỉ dùng khi phát triển với dữ liệu giả, vì Google được dùng nội dung ở gói này để cải thiện sản phẩm. Khi có khách thật thì dùng gói trả phí và đặt trần chi tiêu. Model đặt trong cấu hình; mỗi lần đổi phải chạy lại bộ đánh giá.
2. **Tải PDF làm kiến thức riêng cho AI:** có, trong giai đoạn 3. Tối đa 3 file, mỗi file 10 MB, không bắt buộc.
3. **Gói trả phí và Stripe:** tạm ẩn ở bản 1.
4. **Báo lead qua email:** có, trong giai đoạn 4.
5. **Ngôn ngữ giao diện:** tiếng Việt và tiếng Anh.

## 12. Phần để người xây dựng tự quyết

- Tên model và model embedding cụ thể, chọn sau khi chạy bộ đánh giá.
- Cách chia đoạn, số đoạn lấy ra và công thức kết hợp hai kiểu tìm kiếm.
- Thư viện kéo thả, miễn là dùng được bằng cảm ứng và bàn phím.
- Chi tiết hình ảnh của block, miễn là theo theme đã chọn và đọc tốt trên điện thoại.
