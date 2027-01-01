# Đưa Linkora lên mạng

Làm theo thứ tự. Mỗi bước chờ chủ dự án đồng ý. "Bạn" là chủ dự án. Mọi mật khẩu và khóa do bạn tự nhập trên trang của nhà cung cấp hoặc trong terminal của bạn, không gửi qua chat và không lưu vào git.

Trước khi bắt đầu:

- Đọc `/privacy` và `/terms` trên bản chạy ở máy và sửa những gì chưa đúng.
- Chọn địa chỉ của Linkora (tên miền riêng, hoặc `<tên>.vercel.app` còn trống). Bước 3 và 4 cần nó. Nếu bước 5 cho ra địa chỉ khác, quay lại sửa Site URL, Redirect URLs và `SITE_URL`.

## 1. Code lên GitHub

1. **Bạn:** mở khóa SSH bằng `ssh-add --apple-use-keychain ~/.ssh/id_ed25519_myproject_new`. GitHub đã có khóa này. Kiểm tra bằng `ssh -T git@github-myproject`.
2. **Bạn:** push nhánh và mở pull request.

**Xong khi:** các nhánh có trên GitHub. **Hoàn tác:** xóa nhánh trên GitHub; code trên máy vẫn còn.

## 2. Đo chất lượng AI

1. **Bạn:** điền `GEMINI_API_KEY` và đặt `AI_FAKE_MODELS=false` trong `ai/.env`. Chỉ dùng dữ liệu giả với gói miễn phí.
2. **Claude:** chạy `make eval`. **Bạn:** điền cột `person_check` như `ai/evals/README.md` hướng dẫn.

**Xong khi:** đạt các ngưỡng ở mục 9 của spec và của phần bản nháp trong `ai/evals/README.md`. **Nếu không đạt:** vẫn phát hành được với AI tắt, bỏ qua bước 4.

## 3. Database (Supabase)

1. **Bạn:** tạo project ở vùng Singapore, lưu mật khẩu database vào trình quản lý mật khẩu.
2. Trong thư mục dự án:

   ```bash
   npx supabase login
   ```

   ```bash
   npx supabase link --project-ref <mã project>
   ```

   ```bash
   npx supabase db push --dry-run
   ```

   Danh sách phải có đủ các file trong `supabase/migrations`. Sau đó chạy lại không có `--dry-run`.
3. Trong dashboard, phần **Authentication**:
   - **URL Configuration:** Site URL là địa chỉ thật của Linkora; Redirect URLs thêm `<địa chỉ>/**`.
   - **Sign In / Providers → Email:** bật Confirm email.
   - **Hooks:** Before User Created → Postgres → `public.only_invited`. Thiếu bước này thì **ai cũng đăng ký được**.
   - **Email Templates:** dán `supabase/templates/confirm.html` vào Confirm signup và `supabase/templates/recovery.html` vào Reset password, cùng tiêu đề trong `supabase/config.jsonc`.
   - **SMTP Settings (bạn):** nhập máy chủ email. Email có sẵn của Supabase chỉ để thử.
4. Mời địa chỉ đầu tiên, trong **SQL Editor**: `insert into invites (email) values ('dia-chi-cua-ban@example.com');` (viết thường).

**Xong khi:** `db push` không báo lỗi và hook đã bật. Việc nhận email và từ chối người lạ được thử ở bước 5. **Hoàn tác:** khi chưa có người dùng, xóa project và làm lại.

## 4. Dịch vụ AI (Cloud Run)

1. **Bạn:** tạo project Google Cloud có thanh toán, tạo khóa Gemini trả phí, đặt mức trần mỗi tháng trong AI Studio.
2. **Bạn:** tạo 3 secret trong Secret Manager: `database-url`, `ai-service-token` (`openssl rand -hex 32`), `gemini-api-key`. Cho tài khoản dịch vụ của Cloud Run quyền Secret Manager Secret Accessor.
   `database-url` là địa chỉ **Session pooler** (cổng 5432) trong Supabase → Connect. Không dùng Transaction pooler (6543).
3. ```bash
   gcloud run deploy linkora-ai --source ai --region asia-southeast1 --allow-unauthenticated --max-instances 1 --memory 1Gi --timeout 300 --no-cpu-throttling --set-secrets DATABASE_URL=database-url:latest,AI_SERVICE_TOKEN=ai-service-token:latest,GEMINI_API_KEY=gemini-api-key:latest --set-env-vars SITE_URL=<địa chỉ Linkora>,AI_DAILY_TOKENS=2000000
   ```

   `--allow-unauthenticated` để Vercel gọi được; dịch vụ tự kiểm token ở mọi đường dẫn trừ `/health`. `--timeout 300` để đọc hết các file PDF dài. `--no-cpu-throttling` để câu trả lời được viết và lưu xong khi khách đã đóng trang; đổi lại Google tính tiền cả lúc máy chạy mà không có câu hỏi, cho tới khi nó tự tắt.

   Kiểm tra trước khi chạy: `gcloud meta list-files-for-upload ai` không được có `.env`.
4. Muốn có email báo yêu cầu mới: thêm secret `smtp-url` cho `SMTP_URL` và biến `EMAIL_FROM`.

**Xong khi:** `<địa chỉ dịch vụ>/health` trả 200, `<địa chỉ dịch vụ>/v1/ceiling` không có token trả 401. **Hoàn tác:** `gcloud run services delete linkora-ai --region asia-southeast1`.

## 5. Trang web (Vercel)

1. **Bạn:** tạo project từ kho GitHub. Thư mục gốc là gốc của kho.
2. **Bạn:** nhập biến môi trường cho Production:

   | Tên | Giá trị |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Connect |
   | `NEXT_PUBLIC_SITE_URL` | Địa chỉ thật, bắt đầu bằng `https://` |
   | `NEXT_PUBLIC_CONTACT_EMAIL` | Địa chỉ mọi người đọc được trên trang |
   | `AI_SERVICE_URL`, `AI_SERVICE_TOKEN` | Từ bước 4. Để trống cả hai thì AI tắt |

   Không nhập khóa `service_role` của Supabase; Linkora không dùng.
3. Functions → Region: Singapore. Deploy.
4. Firewall: một luật giới hạn 60 lượt gọi tới `/api/` mỗi phút từ một địa chỉ IP.

Đăng ký tài khoản của bạn, rồi tự thêm mình làm người vận hành (xem phần dưới) để mở được `/admin`.

**Xong khi** danh sách này qua trên iPhone (Safari) và một máy Android:

- [ ] Địa chỉ không được mời đọc thấy thông báo rõ ràng; địa chỉ được mời nhận email.
- [ ] Đăng ký trên máy tính, mở liên kết trong email bằng điện thoại: vào được.
- [ ] Quên mật khẩu: nhận email và đổi được.
- [ ] Tạo trang, tải ảnh, kéo thả, xuất bản. Mở `/u/...` trong cửa sổ ẩn danh: thấy bản vừa xuất bản.
- [ ] Hỏi AI một câu có trong trang và một câu không có.
- [ ] Để lại yêu cầu: chủ trang thấy trong mục Yêu cầu và nhận email.
- [ ] Báo cáo một trang, thấy trong `/admin`, ẩn rồi mở lại.
- [ ] `/admin` khi chưa đăng nhập là trang "không tìm thấy".
- [ ] `curl -I <địa chỉ>` có `x-frame-options: DENY`.

**Hoàn tác:** Vercel → Deployments → bản trước → Promote to Production.

## 6. và 7. Dùng thử, rồi mời người khác

Tự dùng một tuần trước. Sau đó mời 5 đến 10 người ở `/admin/invites` và tự gửi địa chỉ Linkora cho họ. Lúc vắng khách, dịch vụ AI tự tắt và người đầu tiên quay lại có thể chỉ thấy các nút liên hệ. Nếu điều đó gây phiền, thêm `--min-instances 1` ở bước 4 (tốn tiền cả ngày lẫn đêm). Trong thời gian thử, mỗi ngày xem `/admin` một lần, log lỗi trên Vercel và Cloud Run.

---

# Việc vận hành

Các câu SQL chạy trong Supabase → SQL Editor.

## Thêm hoặc bỏ người vận hành

Thêm:

```sql
insert into operators (user_id) select id from auth.users where email = 'ten@example.com';
```

Bỏ:

```sql
delete from operators where user_id = (select id from auth.users where email = 'ten@example.com');
```

Người được thêm tải lại trang thì menu tài khoản có thêm "Quản trị".

## Đóng một tài khoản

1. Kiểm tra yêu cầu đến từ đúng địa chỉ email của tài khoản.
2. Lấy mã người dùng: `select id from auth.users where email = 'ten@example.com';`
3. **Storage:** xóa thư mục mang mã đó trong `page-images` và `knowledge-files`. Làm trước bước 4, vì sau đó không còn biết thư mục nào của ai.
4. **Authentication → Users:** xóa người dùng. Trang, các bản xuất bản, thống kê, yêu cầu và trò chuyện bị xóa theo. **Không hoàn tác được.**
5. Xóa email khỏi lời mời và nhật ký đăng nhập, vì xóa người dùng không xóa hai chỗ này:

   ```sql
   delete from invites where email = 'ten@example.com';
   delete from auth.audit_log_entries where payload->>'actor_id' = '<mã người dùng>';
   ```

6. Bản sao lưu cũ vẫn còn dữ liệu của họ cho tới khi bạn xóa bản đó, chậm nhất sau 30 ngày. Nếu phải khôi phục từ bản cũ, đóng lại tài khoản này.

## Ảnh của một trang bị ẩn

Ai có địa chỉ đầy đủ của ảnh vẫn mở được. Nếu ảnh phải biến mất, xóa nó trong Storage → `page-images`. **Không hoàn tác được.**

## Tắt AI

- **Tạm thời, cho mọi người:** xóa giá trị `AI_SERVICE_URL` trên Vercel rồi Redeploy. Mục Hỏi AI chỉ còn các nút liên hệ. Yêu cầu khách đang chờ gửi cũng không gửi được.
- **Chỉ giảm chi phí:** đặt `AI_DAILY_TOKENS` thấp hơn trên Cloud Run.

## Sao lưu và khôi phục

Gói miễn phí của Supabase không có bản sao lưu để tải về. Mỗi tuần và trước mỗi lần chạy migration:

```bash
npx supabase db dump --remote --data-only --use-copy -s auth,public -f ~/linkora-backup.sql
```

File này chứa dữ liệu cá nhân: để trên ổ đĩa có mã hóa, không để trong thư mục dự án, xóa mỗi bản trong vòng 30 ngày. Nó **không có** ảnh và PDF, và không có các bản tóm tắt yêu cầu khách chưa đồng ý gửi.

Khôi phục, vào một project **mới, trống** đã chạy `npx supabase db push`:

```bash
psql "<địa chỉ Session pooler của project mới>" --single-transaction -v ON_ERROR_STOP=1 -f ~/linkora-backup.sql
```

Cách này đã thử ở máy ngày 01/01/2027: số tài khoản, trang, bản xuất bản, tin nhắn và lời mời khớp. Chưa thử trên project thật.

## Quay về bản trước

- **Web:** Vercel → Deployments → Promote to Production.
- **AI:** Cloud Run → Revisions → Manage traffic → 100% cho bản trước.
- **Database:** migration không tự lùi. Viết một migration mới sửa lại, hoặc khôi phục từ bản sao lưu.

## Mở cho mọi người đăng ký

Tắt hook Before User Created. Trước đó cần thêm cách chặn đăng ký hàng loạt.
