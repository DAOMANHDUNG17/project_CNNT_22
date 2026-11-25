// Local documentation helper only; excluded from deployment/commit selection.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const write = (name, text) => fs.writeFileSync(path.join(root, 'docs', name), text.trim() + '\n', 'utf8');
const manifest = fs.readFileSync(path.join(root, 'docs/DEMO_COMMIT_FILES.txt'), 'utf8').trim().split(/\r?\n/);
const added = [
  'backend/src/app.module.ts', 'backend/src/users/users.module.ts', 'backend/src/users/supabase-admin.service.ts',
  'backend/src/account/account.controller.ts', 'backend/src/account/account.module.ts',
  'backend/src/account/password.dto.ts', 'backend/src/account/password-attempts.service.ts',
  'backend/src/account/password-management.service.ts', 'backend/src/account/password-attempts.service.spec.ts',
  'backend/src/account/password-auth.service.spec.ts', 'backend/test/account-password.e2e-spec.ts', 'backend/test/app.e2e-spec.ts',
  'frontend/src/App.tsx', 'frontend/src/auth/AuthProvider.tsx', 'frontend/src/layout/AppLayout.tsx', 'frontend/src/pages/UsersPage.tsx',
  'frontend/src/pages/SettingsPage.tsx', 'frontend/src/components/AdminPasswordModal.tsx', 'frontend/src/lib/account-api.ts',
  'frontend/tests/unit/account-api.test.ts', 'frontend/tests/e2e/account-password.spec.ts',
  'docs/ACCOUNT_PASSWORD_MANAGEMENT_REPORT.md',
];
const files = [...new Set([...manifest, ...added])];
write('DEMO_COMMIT_FILES.txt', files.join('\n'));
write('DEMO_COMMIT_MESSAGE.md', `feat: add account settings and guarded password management for demo

Add protected account settings for ADMIN, STAFF and VIEWER, server-side
current-password reauthentication, and an ADMIN-only password reset modal/API.
Use official Supabase Auth HTTP endpoints, bounded per-actor attempt limits,
credential-free audit events, and supported logout with explicit JWT limits.

Include isolated HTTP/browser tests and updated live Swagger contracts.
Preserve KT1-KT3, existing JWT/RBAC, profiles, assignments and database schema.

Configure Render host/port, strict production CORS, public frontend environment
validation and Vercel SPA routing. Exclude unused development mocks from build.
Document user-confirmed Data API Off, controlled access and residual runtime risk.

No database migration, real account password mutation, commit/push or deployment.
`);
write('DEMO_COMMIT_PLAN.md', `# Phạm vi commit demo và quản lý mật khẩu

25/11/2026. Danh sách mới gồm **${files.length} file** tại [DEMO_COMMIT_FILES.txt](DEMO_COMMIT_FILES.txt), thay thế allowlist 20 file trước đây. Đây là phần thay đổi so với HEAD; source đã tracked ở baseline vẫn được triển khai đầy đủ.

- Giữ cấu hình cloud và tài liệu demo đã chọn.
- Thêm AccountModule, DTO, dịch vụ mật khẩu/giới hạn tần suất, API Auth chính thức; UsersModule chỉ export transport có sẵn. Không sửa UsersService, UsersController, JWT/RolesGuard hoặc nghiệp vụ kho.
- Thêm Settings, modal ADMIN, account dropdown, API client và xử lý đăng xuất sau đổi mật khẩu. Không tiếp tục refactor Auth đã hoãn.
- Thêm unit/HTTP/browser tests; cập nhật kiểm tra Swagger từ 20 thành 23 operations vì có ba API mới. Không sửa kỳ vọng nghiệp vụ KT1–KT3.
- Không thay dependency hoặc lockfile.

## Loại khỏi commit

Không chọn docs/security-hardening/**, docs/security-qa/**, docs/demo-readiness/** hoặc báo cáo MASTER/Audit cũ ngoài manifest. Giữ nguyên các tệp này để tra cứu. Không chọn SQL, migration, QA helper, dữ liệu backup, .env thật, key/cert/passfile, log, test-results, dist/cache hoặc node_modules. Không dùng git add . hay git add -A.

Index phải rỗng trong nhiệm vụ này. Audit chỉ đọc đối chiếu mọi tracked diff với manifest, quét secret đã cấu hình trong bộ nhớ, kiểm build không mang mock hoặc private-schema migration và đối chiếu KT1–KT3/JWT/RBAC với HEAD. Bằng chứng mới nằm ngoài project tại D:\\SmartWarehouse-Demo-Readiness-2026-11-25\\final-gate-commit-audit.json.

Khi người dùng cho phép commit ở nhiệm vụ riêng, review từng file/checksum, chỉ stage đường dẫn trong manifest, kiểm git diff --cached --name-only và --check, dùng [message đã chuẩn bị](DEMO_COMMIT_MESSAGE.md). Không tự stage/commit/push/deploy từ hướng dẫn này.
`);
for (const name of ['DEPLOYMENT_GUIDE.md', 'DEMO_DEPLOYMENT_GUIDE.md']) {
  const file = path.join(root, 'docs', name);
  let text = fs.readFileSync(file, 'utf8');
  text = text.replace('Dùng business/Auth source ổn định `992845e` cùng các thay đổi cấu hình cloud D1.3/D1.4.', 'Dùng nghiệp vụ ổn định `992845e`, cấu hình cloud D1.3/D1.4 và tính năng Account Settings/Password Management đã kiểm thử cô lập. JWT/RBAC và nghiệp vụ kho giữ nguyên.');
  text = text.replace('- Ưu tiên tắt Data API sau khi xác nhận không có tích hợp ngoài source đang cần REST/GraphQL. Kiểm lại Supabase Auth và backend sau cấu hình. Không sửa grants/RLS bằng script chưa được duyệt.', '- Người dùng xác nhận Data API đã Off và website vẫn hoạt động trong yêu cầu Account Settings ngày 25/11/2026. Giữ Off; không chạy SQL hardening đang hoãn. Đây là xác nhận của người dùng, không phải thay đổi Dashboard do agent thực hiện.');
  if (!text.includes('## Kiểm thử mật khẩu trước cloud')) text += `

## Kiểm thử mật khẩu trước cloud

Xem [ACCOUNT_PASSWORD_MANAGEMENT_REPORT.md](ACCOUNT_PASSWORD_MANAGEMENT_REPORT.md). Route /settings dùng SPA fallback hiện tại, không thêm rewrite trùng. Swagger sống ở /api/docs và /api/docs-json có ba API mới; docs/openapi.json là hợp đồng lịch sử, không phải schema runtime hiện tại.

Backend dùng SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY chỉ ở server. Vercel không nhận key quản trị. Giữ Render một instance vì giới hạn 5 lần/15 phút theo actor đang dùng bộ nhớ, reset khi process restart. Không bật request-body logging/APM payload capture trên các route mật khẩu hoặc Auth; chỉ audit actor/target/time/result. Chỉ dùng HTTPS và FRONTEND_URL chính xác.

Trước deploy, người dùng thử thủ công bằng tài khoản thử nghiệm riêng đã được phép: đổi mật khẩu với mật khẩu cũ sai/đúng, đăng nhập lại, ADMIN reset người khác và STAFF/VIEWER bị chặn. Kiểm các chính sách mạnh hơn/MFA nếu tài khoản có bật. Không dùng tài khoản đang phục vụ demo để thử tự động. Sau đổi mật khẩu, JWT cũ có thể hợp lệ đến expiry; không tuyên bố thu hồi tức thì mọi phiên. Báo cáo hiện chỉ nghiệm thu tự động bằng doubles.
`;
  fs.writeFileSync(file, text, 'utf8');
}
console.log(JSON.stringify({ commitFiles: files.length, documentsUpdated: 5 }));
write('DEMO_SECURITY_GATE.md', `# Demo Security Gate · BTL Đề tài 22

25/11/2026. **BLOCKED cho deploy phiên bản có tính năng mật khẩu mới: còn kiểm thử Auth thật thủ công trên tài khoản thử được cho phép. Phần source/build và kiểm thử cô lập đã PASS.**

## Data API và kiến trúc

Người dùng xác nhận trong yêu cầu Account Settings rằng đã tắt Supabase Data API và website vẫn hoạt động bình thường. Xác nhận này thay thế ảnh công tắc On và trạng thái chờ Dashboard trong báo cáo trước. Agent không thao tác Dashboard, không bật/tắt dịch vụ hoặc đổi grants/RLS.

Frontend sử dụng Supabase Auth (đăng nhập, đọc session, đăng xuất). Toàn bộ nghiệp vụ và đổi mật khẩu mới đi qua NestJS. Backend truy vấn PostgreSQL trực tiếp, quản lý mật khẩu qua HTTPS Auth /auth/v1/user, /token, /logout và /admin/users/:uuid. Không dùng .from(), .rpc() hay REST bảng nghiệp vụ. Giữ Data API Off, không áp dụng migration hoãn.

## Tính năng mới và giới hạn phiên

/settings được bảo vệ cho ADMIN/STAFF/VIEWER, nằm ở dropdown tài khoản. Backend xác thực lại mật khẩu cũ bằng password grant và ràng buộc UUID trước khi cập nhật chính mình. ADMIN reset dùng ID BIGINT nghiệp vụ, ánh xạ Auth UUID từ database; kiểm ADMIN active lại dưới account lock. Không ghi public.users, role hoặc điểm quét trong luồng mật khẩu.

Hai API mật khẩu chia sẻ giới hạn 5 lần/15 phút theo actor được xác thực, chặn đồng thời trong một process. Audit chỉ có actor, target, time và result. Không ghi request body, provider response, password hay token. Giới hạn này chỉ phù hợp demo một instance; restart làm mất bộ đếm.

Sau đổi mật khẩu cá nhân, backend yêu cầu global logout và frontend dùng SDK signOut local để xóa session trên thiết bị, yêu cầu đăng nhập lại. Trường refresh_sessions_revoked là ACK từ Auth logout, không chứng minh mọi JWT đã vô hiệu. JWT cũ có thể còn hợp lệ đến expiry vì backend xác minh JWT offline. ADMIN reset không hứa hẹn thu hồi tức thì mọi phiên. Nếu tài khoản bị chiếm, quản trị viên cần vô hiệu hóa business profile qua chức năng hiện có; AuthGuard sẽ kiểm active lại ở request tiếp theo.

## Kiểm soát truy cập demo

- Frontend: cấu hình Vercel Authentication cho All Deployments và kiểm cửa sổ ẩn danh trên mọi domain. Chỉ người được duyệt có quyền xem, hoặc trình chiếu từ phiên của chủ dự án. Không chia sẻ bypass token. Xác minh tính năng thực tế của plan/project trước chia sẻ. [Vercel production protection](https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan)
- Backend: JWT ký hợp lệ + public.users liên kết, active và role server. Quản trị viên rà danh sách, chỉ giữ profile demo được duyệt active và giữ ít nhất một ADMIN; agent không tự sửa roster.
- Render endpoint vẫn public ở mức mạng; health và Swagger còn public. Vercel protection không phủ Render. Nếu yêu cầu ẩn toàn bộ endpoint ở lớp mạng, cấu hình hiện tại chưa đáp ứng. [Render inbound rules](https://render.com/docs/inbound-ip-rules)
- CORS, noindex, URL khó đoán và trang login không thay cho kiểm soát quyền. Không chia sẻ ADMIN cho người xem demo.

## Source, cấu hình và commit

Manifest mới có **${files.length} file**: [DEMO_COMMIT_FILES.txt](DEMO_COMMIT_FILES.txt). Thay thế allowlist 20 file. Bao gồm tính năng mật khẩu, tests và cấu hình cloud đã nghiệm thu; loại SQL, hardening/QA helpers, backup, .env thật và build artifacts. Index giữ rỗng. [Commit plan](DEMO_COMMIT_PLAN.md), [commit message](DEMO_COMMIT_MESSAGE.md).

UsersService/UsersController, backend JWT/RBAC, database, stock/inventory và nghiệp vụ KT1–KT3 vẫn khớp HEAD. Chỉ mở rộng transport Supabase Admin và thêm AccountModule; không tiếp tục Auth refactor/private schema/runtime role đang hoãn. Không đổi dependency hoặc lockfile.

| Cấu hình | Render | Vercel |
| --- | --- | --- |
| Root | backend | . |
| Node | NODE_VERSION=24.15.0 | 24.x |
| Install/build | npm ci --include=dev && npm run build | npm ci --include=dev; npm run build |
| Start/output | npm run start:prod; dist/main.js | frontend/dist |
| Health | /api/health | Deep-link /settings |
| Pre-Deploy Command | Để trống | Không migration |

Render: NODE_ENV=production, HOST=0.0.0.0, PORT do nền tảng cấp, FRONTEND_URL là đúng origin HTTPS. DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY chỉ ở server. Vercel chỉ nhận VITE_API_URL, VITE_SUPABASE_URL và public publishable/anon key. /settings đã nằm trong SPA rewrite hiện có, unit test và reload browser đã kiểm. Swagger sống có 23 operations, bao gồm ba API mới. [Deployment guide](DEPLOYMENT_GUIDE.md)

Build frontend trong nghiệm thu dùng origin/key fixture, không upload dist này làm release. Build lại từ source với biến public thật khi được cho phép deploy. Các log/APM cloud không được capture password request bodies. Giữ một backend instance cho giới hạn tần suất hiện tại.

## Bằng chứng kiểm tra

- Backend build và 61 unit tests PASS.
- HTTP isolated doubles: 332 ca. Lần hồi quy có 331 PASS, một expectation Swagger đếm API cũ thất bại; cập nhật đúng 23 operations và chạy lại toàn bộ suite app 138/138 PASS. Bảy suite còn lại 194/194 đã PASS, source nghiệp vụ không đổi.
- Frontend build/typecheck PASS; 36 unit liên quan PASS; 11 browser ca mới PASS, 8 browser ca Users hồi quy PASS. Đã sửa selector icon trang trí và đường dẫn mock có query string, không sửa nghiệp vụ để qua test.
- Xem [báo cáo nghiệm thu](ACCOUNT_PASSWORD_MANAGEMENT_REPORT.md) và audit checksum/secret ngoài project tại D:\\SmartWarehouse-Demo-Readiness-2026-11-25\\final-gate-commit-audit.json.
- Chỉ kiểm Auth bằng doubles; không đổi mật khẩu hay dữ liệu Supabase thật. Health đọc thật trả database connected; backend Local đã nạp build mới, Swagger mới có mặt.

## Rủi ro còn lại và bước tối thiểu

postgres owner/BYPASSRLS vẫn là rủi ro High: chiếm backend hoặc lộ DATABASE_URL có thể tác động rộng. Tắt Data API không giảm quyền connection này. Giữ credential trong server settings, parameterized SQL, DTO và guard; chỉ dùng account demo được duyệt, giới hạn ADMIN/thời gian mở, có backup ngoài project, không đưa dữ liệu nhạy cảm vào demo. Không chuyển warehouse_app hoặc chạy migration trong nhiệm vụ này.

Service Role Key có khả năng quản trị Auth; không đưa vào frontend/log. Leaked Password Protection Disabled và grants/default privileges rộng từ audit cũ chưa được thay đổi. Không tuyên bố đạt mức vận hành công khai. Nếu có dấu hiệu lộ credential hoặc account bị chiếm, dừng demo và xử lý qua kênh quản trị; không chỉ đổi password rồi coi JWT cũ đã bị thu hồi.

Để mở gate deploy: người dùng thực hiện checklist Auth thật bằng tài khoản thử nghiệm riêng đã cấp phép trong báo cáo mới, xác nhận chính sách mật khẩu/logout/ADMIN reset. Sau đó review ${files.length} file và cho phép bước commit/push/deploy riêng. Khi deploy, cấu hình Vercel protection và roster trước chia sẻ, rồi smoke HTTPS/CORS/ba role/deep link. Không cần xây Supabase QA mới hay Docker.

**Hiện tại: triển khai source và kiểm thử cô lập PASS; nghiệm thu toàn luồng PARTIAL; deploy tính năng mới chờ kiểm thử thủ công. Không commit, push hoặc deploy trong nhiệm vụ này.**
`);
const { spawnSync } = require('node:child_process');
const diff = spawnSync('git', ['diff', '--stat'], { cwd: root, windowsHide: true, encoding: 'utf8' });
if (diff.status !== 0) throw new Error('Cannot collect diff stat');
write('ACCOUNT_PASSWORD_MANAGEMENT_REPORT.md', `# Account Settings & Admin Password Management

25/11/2026 · Nhánh deploy/cloud-readiness · HEAD 992845e8d72600041ff63eb819f1a7d32316e133.

**Kết luận PARTIAL cho nghiệm thu Auth thực tế; triển khai và kiểm thử tự động cô lập PASS. Sẵn sàng để người dùng kiểm thử thủ công trước cloud.** Không đổi mật khẩu tài khoản thật, .env, schema, Supabase production, KT1–KT3; không commit/push/deploy.

## Chức năng đã triển khai

Dropdown tài khoản theo thứ tự Thông tin tài khoản → Cài đặt (Settings icon) → Đăng xuất. /settings yêu cầu đăng nhập, không thêm sidebar; breadcrumb, desktop/mobile và reload đã kiểm. Hiển thị họ tên, username, email chính mình, role và điểm quét từ provider phân công hiện có. Email lấy từ Supabase Auth /user được backend ràng buộc đúng Auth UUID, không công khai metadata hay token.

Form cá nhân có mật khẩu hiện tại/mới/xác nhận, hiện-ẩn, loading và chống double submit qua useMutation. Cả backend và frontend kiểm 8–128 ký tự, xác nhận khớp, khác mật khẩu cũ. Backend xác thực mật khẩu cũ với Auth password grant, kiểm UUID trả về, dùng Auth PUT /user kèm current_password. Supabase áp chính sách mạnh hơn của project. Session xác thực tạm chỉ tồn tại trong bộ nhớ, được yêu cầu logout local khi update thất bại, global sau thành công. Không tự hash hoặc lưu password trong database.

Sau thành công xóa form, SDK đăng xuất local và chuyển /login. Nếu logout chưa được ACK, vẫn báo mật khẩu đã đổi, kèm cảnh báo phiên chưa được xác nhận thu hồi đầy đủ. Không retry tự động khi update timeout/kết quả không rõ. Access JWT đã cấp có thể còn hợp lệ đến expiry; backend JWT/RBAC giữ nguyên.

Trang Users thêm nút ADMIN Đặt lại mật khẩu, modal Ant Design có username/email, hai ô mật khẩu hiện-ẩn, Hủy/Xác nhận và checkbox cảnh báo bắt buộc. Tự chọn chính ADMIN sẽ chuyển /settings. Backend không nhận Auth UUID từ client: dùng ID BIGINT dương, kiểm range, lấy binding từ database. Trong transaction account lock chỉ SELECT: kiểm lại ADMIN active, target tồn tại, UUID hợp lệ, rồi gọi Auth Admin PUT chỉ trường password. Không sửa business profile, role, trạng thái hay điểm quét.

Giới hạn server 5 attempts/15 phút theo actor cho cả hai mutation, gồm failure; từ chối concurrent request. Bộ đếm có TTL và giới hạn 1000 actor, chỉ cho demo một instance; không thay dependency. Audit chỉ actor/target/time/result, không raw exception/provider response. Lỗi dịch vụ trả thông báo an toàn tiếng Việt; DTO error không phản chiếu giá trị password.

## API và phân quyền

| Route | ADMIN | STAFF | VIEWER | Không JWT |
| --- | --- | --- | --- | --- |
| GET /api/account | Chính mình | Chính mình | Chính mình | 401 |
| PATCH /api/account/password | Chính mình + mật khẩu cũ | Chính mình + mật khẩu cũ | Chính mình + mật khẩu cũ | 401 |
| PATCH /api/users/:id/password | Người khác, active actor | 403 | 403 | 401 |
| Frontend /settings | Có | Có | Có | Chuyển login |

Password DTO dùng new_password, confirm_password; self thêm current_password. Không nhận role, email, auth_user_id hoặc user_id trong body. Admin route id là chuỗi PostgreSQL BIGINT, không phải Auth UUID. Kết quả mutation chỉ changed/requires_relogin/refresh_sessions_revoked; không có credential. refresh_sessions_revoked là ACK logout Auth, không cam kết mọi JWT đã vô hiệu; Admin reset trả false, không tự giả định thu hồi phiên.

Swagger runtime /api/docs và /api/docs-json tự sinh từ decorators: ba route mới, writeOnly password schemas, bearer guard, 400/401/403/404/429/503 và giới hạn phiên được mô tả. Contract test xác nhận tổng 23 operations trong bảy nhóm. Không thay docs/openapi.json lịch sử bằng một schema giả. Vercel rewrite hiện có đã bao phủ /settings; thêm test và xác nhận reload, không thêm rewrite trùng.

## File và phạm vi thay đổi

Các file bổ sung/chỉnh sửa cho tính năng này:

${added.map(name => '- ' + name).join('\n')}

Ngoài ra backend-api.ts thêm xử lý lỗi hai route mới, production-config.test.ts thêm /settings; DEPLOYMENT_GUIDE, DEMO_DEPLOYMENT_GUIDE, DEMO_SECURITY_GATE, manifest/message/plan được cập nhật. Tổng allowlist deploy gồm ${files.length} file, cả cấu hình D1.3/D1.4 có từ trước: [DEMO_COMMIT_FILES.txt](DEMO_COMMIT_FILES.txt). Không chọn local helpers hoặc SQL đang hoãn. Index rỗng.

## Build và kiểm thử thực tế

| Kiểm tra | Kết quả |
| --- | --- |
| npm.cmd run build (backend) | PASS, exit 0; dist/main.js có |
| Backend npm.cmd test -- --runInBand | 9 suites, 61/61 PASS, exit 0 |
| HTTP password e2e mới | 31/31 PASS, DB/JWT/Auth doubles |
| HTTP hồi quy 8 suites | 331/332 PASS lượt đầu; một expectation Swagger cũ chưa tính ba API mới |
| Chạy lại suite app sau cập nhật contract | 138/138 PASS, exit 0; 7 suite còn lại 194/194 PASS từ lượt hồi quy, không chạy lại vô ích |
| Frontend build + typecheck | PASS, exit 0; env fixture HTTPS, không sửa .env |
| Frontend unit liên quan | 3 files, 36/36 PASS |
| Browser Account Settings/Password | 11/11 PASS trên Edge headless, Auth/API intercepted toàn bộ |
| Browser Users hồi quy | 8/8 PASS; lỗi fixture self-target ở suite mới đã sửa và chạy lại 11/11 |
| Desktop/mobile | Quan sát ảnh 1440×1000 và 390px, bố cục đúng, không tràn ngang |
| /settings direct/reload | HTTP Local 200 và browser ba role PASS; Vercel rewrite unit PASS |
| Swagger đang chạy | 23 operations và ba route mới hiện diện |
| Supabase Health thật | API Local database connected, chỉ đọc |
| .env/lockfile, secret, scope | Đối chiếu bằng audit cuối ngoài project, không in secret |

Các ca đã kiểm: sai mật khẩu cũ, password yếu/không khớp/giống cũ, provider policy lỗi, UUID mismatch, thành công, logout thất bại nhưng update thành công, temporary session cleanup, Admin đúng target BIGINT/Auth UUID, thiếu JWT, STAFF/VIEWER/inactive/demoted actor, target thiếu/binding sai, DTO field injection, 429/concurrent/TTL, response và audit không chứa password/token, không có SQL ghi profile/role/điểm quét. Browser kiểm menu, login protection, show-hide, form validation, double submit chỉ một request, clearing session/reload login và Admin self redirect.

Không chạy lại QA PostgreSQL/Supabase write suites hoặc tự động đổi password thật. Không tạo QA/Docker mới. Các lỗi trong bước test đầu là selector icon, mock query-string và contract Swagger đếm cũ; đã sửa đúng nguyên nhân. Không đổi test nghiệp vụ KT1–KT3 để đạt PASS.

### Git diff --stat (tracked, chưa tính các tệp mới)

${diff.stdout.trim().split('\n').map(line => '    ' + line).join('\n')}

## Runtime Local và cách thử thủ công

Backend đã restart đúng process Local từ dist mới, HOST=127.0.0.1, PORT=3000, NODE_ENV=development. Frontend dev sẵn ở http://localhost:5173/settings. Backend dùng cấu hình thật hiện có; **thao tác thành công trên UI sẽ đổi mật khẩu thật**. Chỉ thử bằng tài khoản thử nghiệm riêng do người dùng cho phép, không dùng tài khoản demo đang cần giữ ổn định. Agent không tự thực hiện các bước mutation dưới đây.

1. Đăng nhập tài khoản thử nghiệm ADMIN/STAFF/VIEWER đã được cấp, kiểm dropdown → Cài đặt, tên/email/role/điểm quét và reload. Không gửi credential vào chat.
2. Nhập sai mật khẩu cũ, mật khẩu ngắn, cùng mật khẩu cũ, xác nhận khác; phải có lỗi tiếng Việt và không thay mật khẩu. Backend phải từ chối old-password sai.
3. Đổi mật khẩu hợp lệ đáp ứng chính sách project, kiểm chuyển về login, reload vẫn yêu cầu login; thử đăng nhập mới thành công. Kiểm login cũ thất bại trong một cửa sổ riêng. Không ghi/chụp password hoặc token.
4. ADMIN chọn người dùng thử khác, kiểm cảnh báo và checkbox, Hủy không thay đổi, xác nhận reset thành công; dùng mật khẩu mới đăng nhập đúng target. Profile/role/phân công không đổi. ADMIN tự chọn chính mình đi /settings.
5. STAFF/VIEWER không thấy chức năng quản trị, trực tiếp API reset phải 403. Thiếu JWT 401. Không dán token hoặc password vào chat/log/screenshot; chỉ ghi status và kết quả.
6. Kiểm Auth policy thực tế nếu mạnh hơn minimum (độ mạnh, password đã rò rỉ nếu có tính năng), rate limiting, email-password Auth và MFA/SSO nếu tài khoản dùng. MFA/SSO cần bước xác thực bổ sung; code từ chối an toàn, không hạ chính sách.
7. Ghi nhận logout/session thực tế ở tab cũ, không coi JWT cũ hết hiệu lực tức thì. Sau kiểm thử bằng tài khoản riêng, xác nhận để mở gate deploy ở nhiệm vụ sau. Không tạo giao dịch kho.

## Rủi ro và việc chưa xác minh

- Auth thật chưa thử: project policy, password grant, Admin update, global logout, MFA/SSO và phiên cũ trên Supabase Cloud chưa nghiệm thu bằng tài khoản thử được cấp phép. Vì vậy kết luận tổng thể PARTIAL, không gán live Auth PASS từ mocks.
- JWT offline có hiệu lực đến expiry. Admin reset không thay status/role hoặc hứa mọi session đã bị thu hồi. Nếu account bị chiếm, dùng quản lý profile active để chặn request nghiệp vụ sau đó theo quyết định quản trị.
- Timeout/DB commit acknowledgement mất sau Auth update có thể trả 503 dù password đã đổi; không retry tự động, kiểm đăng nhập trước khi thử lại. Không rollback password bằng giá trị cũ.
- Rate limit in-memory reset khi restart và không chia sẻ nhiều instance; chỉ dùng một instance demo. Không bật body capture trong proxy/APM/log cloud.
- postgres runtime owner/BYPASSRLS và Service Role Key vẫn có phạm vi cao. Giữ secrets server-only, account demo được duyệt, ADMIN hạn chế, Vercel deployment protection và backup ngoài project. Data API đã Off theo xác nhận người dùng, chưa đổi grants/RLS/default privileges.
- Build frontend còn cảnh báo chunk lớn hơn 500 kB, không ảnh hưởng exit code; không mở rộng sang refactor bundle.
- HTTPS production, Vercel protection và roster phải kiểm trên môi trường deploy sau khi được phép; Local dev không chứng minh production đã nghiệm thu.

## Bảo toàn, audit và rollback source

Backup source trước sửa: D:\\SmartWarehouse-Demo-Readiness-2026-11-25\\account-password-before (14 file, không copy .env). Bản baseline/Git bundle và backup business cũ vẫn giữ ngoài project. Audit cuối: D:\\SmartWarehouse-Demo-Readiness-2026-11-25\\final-gate-commit-audit.json; checksum các .env thật và ba lockfile đối chiếu preservation-before.json.

Rollback source nếu cần: dừng backend Local, khôi phục đúng 14 file từ backup sau review, khôi phục backend/test/app.e2e-spec.ts và frontend/tests/unit/production-config.test.ts về nội dung trước tính năng (HEAD cho contract app; giữ test cấu hình cloud đã có), cất các file mới của Account/password ngoài source. Build lại, khởi động đúng một backend. Không git reset --hard/clean, không restore database hoặc .env. Rollback code không hoàn tác mật khẩu đã đổi ở Auth khi người dùng thử thủ công.

Nguồn chính thức: [Supabase updateUser](https://supabase.com/docs/reference/javascript/auth-updateuser), [Admin updateUserById](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid), [password policy](https://supabase.com/docs/guides/auth/password-security), [signout/JWT limits](https://supabase.com/docs/guides/auth/signout). Transport HTTP khớp pattern Admin có sẵn; password update và policy đối chiếu [Auth user implementation](https://github.com/supabase/auth/blob/master/internal/api/user.go), [Auth Admin implementation](https://github.com/supabase/auth/blob/master/internal/api/admin.go). Không lấy thay đổi thư viện/dependency để thực hiện tính năng.

**Dừng ở trạng thái sẵn sàng kiểm thử thủ công. Chưa commit, push hoặc deploy.**
`);
