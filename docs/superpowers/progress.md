# Tiến độ Linkora

Tạm dừng lúc 09:06 ngày 31/12/2026, theo yêu cầu của Quan. Nhánh đang làm: `linkora-phase-3`.

## Trạng thái

| Phần | Trạng thái |
|---|---|
| Phase 1: lưu, xuất bản, thống kê, giao diện mới | Xong, đã commit. Đã review độc lập và sửa hết lỗi nghiêm trọng, quan trọng |
| Phase 2: 7 loại block, kéo thả, mẫu trang, tải ảnh | Code xong, đã commit (`25398eb`). Chưa review độc lập |
| Phase 3, Task 1–4: database, service AI, kiểm tra giá, API | Code xong, đã commit (`869e5f5`, `ac08f6a`). Chưa review độc lập |
| Phase 3, Task 5: khung chat và phần tài liệu cho AI | Code xong, **chưa commit**, còn 1 test đỏ |
| Phase 3, Task 6: bộ 60 câu đánh giá AI | Chưa bắt đầu |
| Chạy local để Quan xem UI/UX | Chưa làm |

Chưa push, chưa mở PR, chưa deploy. Nhánh: `linkora-phase-1` → `linkora-phase-2` → `linkora-phase-3`; `main` chưa đổi.

## Kết quả kiểm tra gần nhất

| Kiểm tra | Kết quả |
|---|---|
| Unit test web | 120/120 |
| Database (pgTAP) | 60/60 |
| Service AI (pytest) | 76/76, dùng model giả |
| Trình duyệt (Playwright) | 24/25 |
| Lint, typecheck, build | Qua |

- **Test đỏ:** `e2e/ai.spec.ts`, "the AI reads a PDF…". Màn hình báo `terms.pdf` không mở được. Nghi do file PDF tự viết trong test thiếu bảng `xref`; PDF tạo bằng thư viện đọc được trong pytest. Chưa xác nhận.
- **Chưa kiểm với Gemini thật:** mới kiểm định dạng yêu cầu bằng máy chủ giả. Chất lượng câu trả lời chưa được đo.
- **Chưa xem bằng mắt:** khung chat và phần "AI trả lời từ đâu?" trên điện thoại và máy tính.

## Việc tiếp theo, theo thứ tự

1. Sửa hàm `pdf()` trong `e2e/ai.spec.ts` (thêm `xref`, `startxref`), chạy lại; nếu vẫn đỏ thì tìm lỗi ở `ai/linkora_ai/knowledge.py`.
2. Chụp và chỉnh giao diện chat ở 375px và desktop. Commit `feat: let visitors ask AI on a page`.
3. Thêm block Hỏi AI vào `scripts/seed-demo.mjs`; cập nhật README (cách chạy `make ai`, biến môi trường, giới hạn).
4. Làm Task 6: 60 câu trên 3 trang, test tìm kiếm trên tài liệu dài, `make eval`.
5. Review độc lập Phase 2 và Phase 3 (từ `af590ef`), sửa một lượt, rồi chạy skill `simplify`.
6. Chạy cả web và AI ở local với dữ liệu demo, để nguyên cho Quan xem.

## Cần Quan làm

- **Khóa Gemini:** lấy tại https://aistudio.google.com/apikey, tự điền `GEMINI_API_KEY` vào `ai/.env` và đổi `AI_FAKE_MODELS=false`. Chưa có khóa thì AI chạy ở chế độ thử và tự ghi rõ điều đó trong câu trả lời.
- **Khóa SSH:** GitHub đang từ chối `id_ed25519_myproject`, nên chưa push được.

## Chạy lại

Hai server web và AI đã tắt. Supabase local vẫn chạy trong Docker.

```bash
make db     # nếu Docker đã tắt
make seed   # dữ liệu demo, trang /u/lan-pham
make ai     # cửa sổ thứ nhất
make web    # cửa sổ thứ hai, http://localhost:3000
```

Script build và test trình duyệt: `.superpowers/sdd/2026-12-31-linkora-phase-1/e2e.sh` (cần service AI đang chạy).

## Quyết định đã tự chọn

Phase 1 (chi tiết trong `.superpowers/sdd/2026-12-31-linkora-phase-1/progress.md`):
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

## Lỗi nhỏ đã biết, chưa sửa

- Lượt xem và click có thể bị gửi khống bằng khóa công khai, chưa giới hạn tần suất.
- `legacy_profile_id` nhận mọi UUID.
- Bản nháp đã lưu mà không còn hợp lệ với schema sẽ làm trang không mở được trong editor.
- Đăng nhập lại giữa lúc xuất bản thì phải bấm Xuất bản lần nữa.
- Ảnh đã tải lên nhưng không dùng không bị xóa. File PDF tải lên nhưng thêm vào trang thất bại cũng vậy.
- Test database chưa kiểm việc đọc chéo giữa hai chủ trang cho blocks, page_versions, events.
