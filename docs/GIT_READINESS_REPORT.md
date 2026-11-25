# Báo cáo kiểm tra cấu trúc Git Smart Warehouse

**Nhiệm vụ D1.1 · Ngày kiểm tra 25/11/2026 · Kết luận PASS**

## 1. Nguyên nhân thực tế

- `backend/.git` là metadata của một repo được khởi tạo riêng. `HEAD` trỏ tới `refs/heads/master`, nhưng chưa có commit, ref, reflog, object Git hay mục nào trong index. Repo này có worktree chính tại `backend` và không có remote.
- `git -C backend status --short --branch --untracked-files=all` trả về `## No commits yet on master` và đúng **93** dòng `??`. Đối chiếu theo đường dẫn cho thấy cả 93 tệp đã được index của repo gốc theo dõi. VS Code nhận diện hai repo nên hiển thị `main` ở root và `master*` khi làm việc trong backend.
- Hai mục trong `skills` là junction NTFS. `skills/supabase` trỏ tới `D:\Project_CNNT\.agents\skills\supabase` và `skills/supabase-postgres-best-practices` trỏ tới `D:\Project_CNNT\.agents\skills\supabase-postgres-best-practices`. Cả hai đích đều vắng mặt. Git phát cảnh báo khi quét các đường dẫn này. Repo gốc theo dõi `skills-lock.json`. Kiểm tra source và cấu hình dự án không tìm thấy tham chiếu chạy hoặc build tới hai junction.

## 2. Cấu trúc trước khi sửa

| Phạm vi | Kết quả |
| --- | --- |
| Root | `D:/Project_CNNT`, nhánh `main`, commit `992845e`, một worktree |
| Backend | Repo riêng tại `D:/Project_CNNT/backend`, `master` chưa có commit, 93 tệp untracked trong repo này |
| Frontend | Git trả về root `D:/Project_CNNT`; không có `frontend/.git` |
| Submodule và worktree liên kết | Không thấy `.gitmodules`, entry mode `160000` hay worktree liên kết |
| Index của root | 93 tệp trong `backend/`, 133 tệp trong `frontend/`. Cả hai thư mục là tree mode `040000` trong `HEAD` |
| So với `origin/main` | `git rev-list --left-right --count HEAD...refs/remotes/origin/main` trả về `0  0`. `git ls-remote --exit-code origin refs/heads/main` xác nhận GitHub cũng trả về `992845e8d72600041ff63eb819f1a7d32316e133` |

`.gitignore` ở root bỏ qua dependency, tệp môi trường cục bộ, thư mục chứng chỉ, khóa, log, coverage và các đường dẫn cấu hình riêng tư. Hai file `.gitignore` của backend và frontend còn áp dụng các quy tắc cho build output, cache và kết quả kiểm thử. Các mẫu `.env.example` được theo dõi theo các ngoại lệ phù hợp. Kiểm tra index cho thấy không có tệp `.env` thực tế được theo dõi.

## 3. Các thao tác đã thực hiện

1. Đối chiếu danh sách 93 tệp untracked của backend với index root và kiểm tra ref, reflog, worktree, object và kết quả `git fsck` của repo lồng. Repo lồng không có lịch sử commit để hợp nhất.
2. Sao lưu và xác minh metadata Git, source, tệp untracked và ignored trước khi di chuyển. Xác minh quyền NTFS của thư mục sao lưu ngoài workspace.
3. Di chuyển nguyên bản `backend/.git` và hai junction hỏng ra bản sao lưu. Giữ thư mục `skills` và `skills-lock.json`. Hai junction chưa có đích để duy trì và không tham gia quy trình build của dự án.
4. Sau khi di chuyển, xác minh SHA-256 của 226 tệp Git theo dõi trong backend và frontend cùng 3 tệp môi trường cục bộ khớp bản sao trước sửa. `git diff` xác nhận source khớp cả `HEAD` và `origin/main`.

## 4. Bản sao lưu

Đường dẫn `D:\SmartWarehouse-Git-D1.1-2026-11-25-e6ca34b7`.

| Mục | Nội dung |
| --- | --- |
| `root-git\` | Bản sao metadata root, gồm refs, reflog, index và object Git |
| `backend-git\` | Bản sao metadata repo backend trước khi di chuyển |
| `workspace\` | 48.867 tệp làm việc, gồm source, tệp untracked và ignored. Nội dung từng tệp được đối chiếu SHA-256 |
| `reparse-points.json` | Vị trí và đường dẫn đích của ba junction gặp khi quét workspace. Junction do npm tạo vẫn ở vị trí làm việc |
| `backup-verification.json` | Kết quả kiểm tra tính toàn vẹn của bản sao |
| `original\backend\.git` | Metadata backend nguyên bản đã di chuyển |
| `original\skills\supabase` và `original\skills\supabase-postgres-best-practices` | Hai junction NTFS nguyên bản đã di chuyển |
| `backend-git-original-acl.txt` | Quyền NTFS cũ để phục hồi cùng metadata backend |

Bản sao nằm ngoài dự án, với ACL riêng tư giới hạn cho tài khoản Windows thực hiện sao lưu và SYSTEM. Quyền trên cả 3 bản sao tệp môi trường đã được kiểm tra trực tiếp. Báo cáo chỉ ghi số lượng và kết quả kiểm tra tệp môi trường.

## 5. Cấu trúc sau khi sửa

```text
D:/Project_CNNT   main @ 992845e
├── .git        metadata repo chính
├── backend/    93 tệp do repo chính theo dõi
├── frontend/   133 tệp do repo chính theo dõi
├── skills/     thư mục giữ lại
└── docs/GIT_READINESS_REPORT.md
```

Quét lại các thư mục thực cho thấy chỉ còn một `.git` tại root. Root, backend và frontend đều trả về cùng top-level và cùng nhánh `main`. Các package manifest, lockfile, entry point của backend và frontend, cấu hình NestJS, TypeScript và Vite đều có trong index root.

## 6. Kết quả các lệnh xác minh

| Lệnh | Kết quả thực tế |
| --- | --- |
| `git status` | Nhánh `main` đồng bộ với `origin/main`. Chỉ có báo cáo này ở trạng thái untracked |
| `git status --short` | `?? docs/GIT_READINESS_REPORT.md` |
| `git branch --show-current` | `main` |
| `git log -1 --oneline` | `992845e Update hệ thống fix bug lỗi` |
| `git rev-parse --show-toplevel` | `D:/Project_CNNT` |
| `git -C backend rev-parse --show-toplevel` | `D:/Project_CNNT` |
| `git -C frontend rev-parse --show-toplevel` | `D:/Project_CNNT` |
| `git ls-tree HEAD backend` | `040000 tree b8cd93bc054486564feb3fa717ea0b0b3066cfb5  backend` |
| `git ls-tree HEAD frontend` | `040000 tree 0d67f6953d01d7cdd02a7cb3d01b03c0eb137e67  frontend` |
| `git ls-files -- backend/src/main.ts` | `backend/src/main.ts` |
| `git ls-files -- backend/package.json` | `backend/package.json` |
| `git ls-files -- frontend/package.json` | `frontend/package.json` |
| `git diff --stat` | Rỗng |
| `git diff --cached --stat` | Rỗng |

`git status` và `git status --short` đều chạy thành công và stderr rỗng. Ngay sau khi di chuyển, trước khi tạo báo cáo, `git status --porcelain=v1 --untracked-files=all` rỗng. `git fsck --full --no-progress` trả về mã `0` cho cả repo gốc và bản sao metadata. Cả 13 ref trong bản sao trỏ tới đúng object trong repo hiện tại. `git submodule status --recursive` không có mục nào và `git worktree list --porcelain` chỉ liệt kê root.

## 7. Vấn đề còn tồn tại

Báo cáo đang ở trạng thái untracked để người dùng quyết định có đưa vào lịch sử Git hay không. Các thư mục đích cũ của hai skill hiện vẫn vắng mặt, và hai junction đã được lưu bên ngoài dự án. Giao diện VS Code chưa được kiểm tra lại trực tiếp. Trạng thái repo được xác minh bằng Git tại cả ba vị trí.

## 8. Rollback nếu cần

Chạy trong PowerShell với cùng tài khoản có quyền với bản sao lưu. Dừng nếu một đường dẫn trong workspace đã có mục mới để tránh ghi đè. Lệnh dưới đây di chuyển lại ba mục gốc và phục hồi ACL của metadata backend.

```powershell
$env:SMART_WAREHOUSE_D11_BACKUP = 'D:\SmartWarehouse-Git-D1.1-2026-11-25-e6ca34b7'
Set-Location -LiteralPath 'D:\Project_CNNT'
@'
const fs = require('node:fs');
const path = require('node:path');
const backup = process.env.SMART_WAREHOUSE_D11_BACKUP;
const project = process.cwd();
const paths = ['backend/.git', 'skills/supabase', 'skills/supabase-postgres-best-practices'];
const moves = paths.map(relative => ({
  from: path.join(backup, 'original', relative),
  to: path.join(project, relative),
}));
for (const { from, to } of moves) {
  fs.lstatSync(from);
  if (fs.lstatSync(to, { throwIfNoEntry: false })) throw new Error('Đường dẫn đã có dữ liệu: ' + to);
}
const completed = [];
try {
  for (const move of moves) {
    fs.renameSync(move.from, move.to);
    completed.push(move);
  }
} catch (error) {
  for (const move of completed.reverse()) fs.renameSync(move.to, move.from);
  throw error;
}
'@ | node -
if ($LASTEXITCODE -ne 0) { throw 'Dừng rollback và kiểm tra các đường dẫn.' }
icacls.exe 'D:\Project_CNNT\backend' /restore "${env:SMART_WAREHOUSE_D11_BACKUP}\backend-git-original-acl.txt" /Q
if ($LASTEXITCODE -ne 0) { throw 'Cần kiểm tra lại ACL của metadata backend.' }
```

Rollback này tái lập repo backend trên `master` chưa có commit. Nếu đích hai junction vẫn vắng mặt, cảnh báo Git sẽ xuất hiện lại. Bản sao root Git dành cho phục hồi khẩn cấp. Kiểm tra bản sao ở vị trí riêng bằng `git --git-dir <backup-root-git> fsck --full` trước khi cân nhắc phục hồi metadata. Khi cần lấy tệp làm việc, lấy vào một thư mục phục hồi riêng rồi đối chiếu tệp trước khi chép lại.

## 9. Kết luận

**PASS.** Một repo Git chính quản lý đầy đủ source và các tệp cần triển khai của backend và frontend. Hai cảnh báo `skills` đã được xử lý. `HEAD`, lịch sử Git và nội dung source được giữ nguyên. Các kiểm tra byte và diff xác nhận không thay đổi logic KT1–KT3 hoặc nội dung các tệp `.env`. Nhiệm vụ dừng ở xác minh Git. Cấu hình production, database Supabase, Render và Vercel giữ nguyên. Không có commit hay push được tạo.
