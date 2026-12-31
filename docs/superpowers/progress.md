# Tiến độ Linkora

Cập nhật 31/12/2026. Phase 1, 2 và 3 đã xong trên nhánh `linkora-phase-3`.

**Tạm dừng 31/12/2026, 10:18, theo yêu cầu của Quan.** Đang chờ Quan duyệt plan Phase 4; chưa viết dòng code nào của phase này.

## Làm tiếp từ đâu

1. Hỏi Quan chọn: duyệt và làm luôn (khuyên chọn: một phiên làm cả 7 phần, một reviewer độc lập ở cuối), review từng phần, hay đổi plan.
2. Bốn điểm Quan chưa xác nhận:
   - Bản tóm tắt chỉ dùng đúng chữ khách đã gõ, AI không viết lại.
   - Email báo không chứa tên hay liên hệ của khách, chỉ có số yêu cầu mới và link hộp thư.
   - Chỉ nhận số điện thoại hoặc email làm cách liên hệ.
   - Câu hỏi hiện nguyên văn chủ trang viết, không dịch cho khách nói ngôn ngữ khác.
3. Khi được duyệt: tạo nhánh `linkora-phase-4` từ `linkora-phase-3`, làm theo `docs/superpowers/plans/2026-12-31-linkora-phase-4.md` từ Task 1. Không reset database local.

## Trạng thái

| Phần | Trạng thái |
|---|---|
| Phase 1: lưu, xuất bản, thống kê, giao diện mới | Xong, đã review độc lập |
| Phase 2: 7 loại block, kéo thả, mẫu trang, tải ảnh | Xong, đã review độc lập |
| Phase 3: Hỏi AI | Xong, đã review độc lập. **Chưa chạy với Gemini thật** |
| Phase 4: khách để lại yêu cầu | Có plan, chờ Quan duyệt; chưa viết code |

Chưa push, chưa mở PR, chưa deploy. Nhánh: `linkora-phase-1` → `linkora-phase-2` → `linkora-phase-3`; `main` chưa đổi.

## Kết quả kiểm tra

| Kiểm tra | Kết quả |
|---|---|
| Unit test web | 120/120 |
| Database (pgTAP) | 60/60 |
| Service AI (pytest) | 120/120, dùng model giả |
| Trình duyệt (Playwright) | 28/28, dùng model giả |
| Lint, typecheck, build | Qua |

Chất lượng câu trả lời chưa được đo. Cách đo: `ai/evals/README.md`. Chưa thử trên Safari và điện thoại thật.

## Việc tiếp theo

1. Quan duyệt plan Phase 4: `docs/superpowers/plans/2026-12-31-linkora-phase-4.md`. UI/UX đã được Quan duyệt ngày 31/12/2026.
2. Quan điền khóa Gemini, chạy `make eval`, chấm cột `person_check`, ghi kết quả vào `ai/evals/README.md`.
3. Sửa khóa SSH rồi push và mở PR.

## Cần Quan làm

- **Khóa Gemini:** lấy tại https://aistudio.google.com/apikey, tự điền `GEMINI_API_KEY` vào `ai/.env` và đổi `AI_FAKE_MODELS=false`. Chưa có khóa thì AI chạy ở chế độ thử và tự ghi rõ điều đó trong câu trả lời.
- **Khóa SSH:** GitHub đang từ chối `id_ed25519_myproject`, nên chưa push được.

## Chạy lại

```bash
make db     # nếu Docker đã tắt
make seed   # dữ liệu demo, trang /u/lan-pham
make ai     # cửa sổ thứ nhất
make web    # cửa sổ thứ hai, http://localhost:3000
```

Server web và AI đã tắt khi tạm dừng. Supabase local vẫn chạy trong Docker.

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

## Lỗi nhỏ đã biết, chưa sửa

- Lượt xem và click có thể bị gửi khống bằng khóa công khai, chưa giới hạn tần suất.
- `legacy_profile_id` nhận mọi UUID.
- Bản nháp đã lưu mà không còn hợp lệ với schema sẽ làm trang không mở được trong editor.
- Đăng nhập lại giữa lúc xuất bản thì phải bấm Xuất bản lần nữa.
- Ảnh đã tải lên nhưng không dùng không bị xóa. File PDF tải lên nhưng thêm vào trang thất bại cũng vậy.
- Test database chưa kiểm việc đọc chéo giữa hai chủ trang cho blocks, page_versions, events.
- Bộ kiểm giá không biết giá thuộc dịch vụ nào: hai dịch vụ cùng được trích nguồn mà bị đổi giá cho nhau thì không phát hiện được.
- Giới hạn 20 câu dựa vào cookie; người cố ý phá có thể dùng hết 200 câu mỗi ngày của một trang. Cần chặn theo IP trước khi mở công khai.
- Kéo thả đúng lúc đang lưu chưa có test riêng.
