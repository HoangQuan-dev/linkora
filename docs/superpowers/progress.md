# Tiến độ Linkora

Cập nhật 01/01/2027. Phase 1 đến 5 đã xong trên nhánh `linkora-phase-5`.

## Trạng thái

| Phần | Trạng thái |
|---|---|
| Phase 1: lưu, xuất bản, thống kê, giao diện mới | Xong, đã review độc lập |
| Phase 2: 7 loại block, kéo thả, mẫu trang, tải ảnh | Xong, đã review độc lập |
| Phase 3: Hỏi AI | Xong, đã review độc lập. **Chưa chạy với Gemini thật** |
| Phase 4: khách để lại yêu cầu | Xong, đã review độc lập. **Chưa chạy với Gemini thật, chưa gửi email thật** |
| Phase 5: tạo block bằng câu lệnh | Xong, đã review độc lập. **Chưa chạy với Gemini thật** |
| Phase 6: phát hành thử, kèm trang admin | Có plan, chờ Quan duyệt; chưa viết code |

Chưa push, chưa mở PR, chưa deploy. Nhánh: `linkora-phase-1` → `linkora-phase-2` → `linkora-phase-3` → `linkora-phase-4` → `linkora-phase-5`; `main` chưa đổi.

## Kết quả kiểm tra

| Kiểm tra | Kết quả |
|---|---|
| Unit test web | 141/141 |
| Database (pgTAP) | 98/98 |
| Service AI (pytest) | 280/280, dùng model giả |
| Trình duyệt (Playwright) | 50/50, dùng model giả |
| Lint, typecheck, build | Qua |

Chất lượng câu trả lời chưa được đo. Cách đo: `ai/evals/README.md`. Chưa thử trên Safari và điện thoại thật.

## Việc tiếp theo

1. Quan xem phần "Tạo bằng AI" ở local (tab Nội dung), và phần khách để lại yêu cầu nếu chưa xem.
2. Quan điền khóa Gemini, chạy `make eval`, chấm cột `person_check`, ghi kết quả vào `ai/evals/README.md`.
3. Sửa khóa SSH rồi push và mở PR.
4. Quan duyệt plan Phase 6 (phát hành thử, kèm trang admin): `docs/superpowers/plans/2027-01-01-linkora-phase-6.md`. Duyệt xong thì tạo nhánh `linkora-phase-6` từ `linkora-phase-5` và làm từ Task 1. Phần B (đưa lên mạng) cần Quan đồng ý từng bước.

## Cần Quan làm

- **Khóa Gemini:** lấy tại https://aistudio.google.com/apikey, tự điền `GEMINI_API_KEY` vào `ai/.env` và đổi `AI_FAKE_MODELS=false`. Chưa có khóa thì AI chạy ở chế độ thử và tự ghi rõ điều đó trong câu trả lời.
- **Khóa SSH:** GitHub đang từ chối `id_ed25519_myproject`, nên chưa push được.
- **Email thật (khi đưa lên mạng):** điền `SMTP_URL`, `EMAIL_FROM`, `SITE_URL` trong `ai/.env`. Ở local, email vào Mailpit: http://localhost:54324.

## Chạy lại

```bash
make db     # nếu Docker đã tắt
make seed   # dữ liệu demo, trang /u/lan-pham
make ai     # cửa sổ thứ nhất
make web    # cửa sổ thứ hai, http://localhost:3000
```

`make test-e2e` cần cả web và service AI đang chạy với `AI_FAKE_MODELS=true`.

## Quyết định đã tự chọn

Phase 1:
- Bỏ xem trước kiểu tablet/desktop, dark mode riêng cho từng trang, bảng "giá trị theme hiện tại", và 3 thư viện framer-motion, react-colorful, react-qr-code.
- Tên trang mới lấy từ phần đầu email. Chữ khó đọc trên nền tự đổi sang đen hoặc trắng.
- Các lỗi review của Phase 1 được sửa trên nhánh Phase 2, vì vậy riêng nhánh Phase 1 chưa nên merge.

Phase 2:
- Ảnh đại diện chỉ còn tải lên, bỏ ô nhập URL.

Phase 3 (phần đầu có trong plan):
- Service AI tự đếm giới hạn lượt; hội thoại lưu ở bảng `messages`, chưa dùng checkpointer của LangGraph.
- "Mục tiêu" của block Hỏi AI để sang Phase 4 cùng phần thu lead. Hiện khách muốn mua thì nhận nút liên hệ.
- Gọi embedding trực tiếp bằng thư viện Google, vì LangChain gửi kèm `task_type` mà `gemini-embedding-2` không nhận.
- Câu trả lời cố định chỉ có tiếng Việt và tiếng Anh; ngôn ngữ khác nhận bản tiếng Anh.
- Giới hạn ngày tính theo giờ Việt Nam. Tin nhắn bị lỗi vẫn tính vào giới hạn.
- Khi nghi ngờ, bộ kiểm giá từ chối câu trả lời, nên đôi khi câu đúng cũng thành "không chắc".
- Xuất bản bản mới thì khách không thấy lại các câu trả lời cũ, vì chúng có thể chứa giá cũ.
- Đang sửa dở một mục thì chưa xuất bản được; phải bấm Lưu hoặc Hủy trước.

Phase 4 (phần đầu có trong plan):
- Bản tóm tắt chỉ dùng chữ khách đã gõ. Email báo không chứa thông tin khách. Liên hệ chỉ nhận số điện thoại hoặc email. Câu hỏi hiện nguyên văn chủ trang viết.
- Mỗi cuộc trò chuyện chỉ xử lý một việc một lúc, đánh dấu bằng `conversations.busy_until`. Không giữ kết nối database trong lúc AI trả lời.
- AI lỗi hoặc quá giờ thì yêu cầu đang chờ giữ nguyên như trước tin nhắn đó. Khách đóng trang thì câu trả lời vẫn chạy cho xong.
- Chủ trang chỉ đọc được phần trò chuyện khách còn thấy lúc đồng ý (từ lần xuất bản gần nhất).
- Yêu cầu đang chờ vẫn gửi được khi AI tắt. Lời đồng ý ghi "Chủ trang" thay vì tên.
- Nút "Để lại yêu cầu" vẫn hiện khi đang hỏi dở; bấm lại thì nhắc câu đang hỏi.
- Hộp thư tải lại theo từng 20 yêu cầu, tối đa khoảng 900.
- Mẫu câu hỏi dùng tên của mẫu trang: Nhà sáng tạo, Bán hàng, Làm nghề tự do.

Phase 5 (phần đầu có trong plan):
- Địa chỉ và số điện thoại trong bản nháp giữ đúng cách viết của chủ trang.
- Một câu lệnh có thể vừa cho bản nháp vừa báo phần AI không làm được, ví dụ xin cả liên kết lẫn ảnh.
- Khi AI viết điều không có trong câu lệnh, chỗ đó để trống và bản nháp ghi rõ, để thấy cả khi code lọc nhầm.
- Con số được coi là "đã nói" nếu có trong câu lệnh, kể cả với nghĩa khác ("500k" và "500 khách").
- Số viết bằng chữ chỉ được kiểm khi đi với đơn vị đếm ("hai ngày", "mười năm"). "Một ngày" không bị kiểm.
- Nút Dừng tách khỏi nút Hủy. Dừng vẫn tính một lượt vì AI đã chạy.
- Câu trả lời trong mục hỏi đáp luôn mở sẵn ở bản nháp.
- Đăng nhập sang tài khoản khác thì trợ lý yêu cầu đăng nhập lại, giống khi lưu trang.

## Lỗi nhỏ đã biết, chưa sửa

- Tạo bằng AI: vài cách viết lại đúng vẫn bị để trống ("8:00" khi chủ trang ghi "8h", "2.500.000đ" khi ghi "2 triệu 5", "freeship", giá viết bằng chữ).
- Tạo bằng AI: nếu AI bỏ sót một địa chỉ, nút có thể nhận địa chỉ của nút kế bên.
- Tạo bằng AI: lưu, bỏ hoặc thêm bản nháp xong thì con trỏ bàn phím mất chỗ.
- Lượt xem và click có thể bị gửi khống bằng khóa công khai, chưa giới hạn tần suất.
- `legacy_profile_id` nhận mọi UUID.
- Bản nháp đã lưu mà không còn hợp lệ với schema sẽ làm trang không mở được trong editor.
- Đăng nhập lại giữa lúc xuất bản thì phải bấm Xuất bản lần nữa.
- Ảnh đã tải lên nhưng không dùng không bị xóa. File PDF tải lên nhưng thêm vào trang thất bại cũng vậy.
- Test database chưa kiểm việc đọc chéo giữa hai chủ trang cho blocks, page_versions, events.
- Bộ kiểm giá không biết giá thuộc dịch vụ nào: hai dịch vụ cùng được trích nguồn mà bị đổi giá cho nhau thì không phát hiện được.
- Giới hạn 20 câu dựa vào cookie; người cố ý phá có thể dùng hết 200 câu mỗi ngày của một trang. Cần chặn theo IP trước khi mở công khai.
- Kéo thả đúng lúc đang lưu chưa có test riêng.
- Xóa một yêu cầu cũng xóa cả cuộc trò chuyện, nên yêu cầu khác khách đó đang viết dở sẽ hết hạn. Lời cảnh báo chưa nói điều này.
- Hộp thư tải lại thất bại khi quay lại cửa sổ thì danh sách đang có bị thay bằng thông báo lỗi.
- Khi tồn nhiều email chưa gửi, chủ trang có thể nhận trùng email.
- Email gửi lỗi chỉ được thử lại khi có yêu cầu khác, tối đa 5 lần. Chưa tắt được email theo từng trang.
- Khi AI tắt, trình đọc màn hình không được báo kết quả gửi và con trỏ bàn phím bị mất chỗ.
- Trang được xuất bản lại đúng lúc AI đang trả lời thì câu trả lời của khách có thể bị ghi vào câu hỏi kế tiếp; khách vẫn thấy trong bản tóm tắt.
- Đổi trạng thái khi đang lọc làm yêu cầu biến khỏi danh sách, con trỏ bàn phím không quay về chỗ cũ.
- Số viết kiểu `+84 (0)901…` được nhận nhưng link gọi có thể sai.
