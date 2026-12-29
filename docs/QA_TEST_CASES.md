# StockPilot 360 — QA Test Cases

## Execution note

এগুলো code-trace/static review-এর ফল। Live app/browser এবং disposable test DB/user setup চালানো হয়নি; তাই UI বা stateful DB-নির্ভর test-এ Pass দেওয়া হয়নি। Environment file আছে, কিন্তু কোনো secret value পড়া হয়নি। Status-এর কারণসহ প্রমাণ নিচে দেওয়া হলো।

## Functional flow

| ID | Test | Status | কারণ / Evidence |
|---|---|---|---|
| TC-001 | Valid email/password login করে role অনুযায়ী page routing | Blocked | Login routing code-এ tenant `/dashboard`, no-org `/onboarding`, SUPER_ADMIN `/platform/dashboard` mapping আছে; বাস্তব credentials/app দিয়ে যাচাই হয়নি. `client/src/app/(auth)/login/page.tsx:60-78` |
| TC-002 | Wrong password fail এবং audit log | Fail | Invalid credential audit hook নেই; BUG-001. `client/src/lib/auth.ts:12-40` |
| TC-003 | Disabled user login block ও `ACCOUNT_DISABLED` | Fail | API middleware 401 `UNAUTHORIZED` দেয়, যদিও audit details-এ `ACCOUNT_DISABLED`; sign-in আগে থেকেই Better Auth-এ enabled. BUG-002. `server/src/middleware/auth.ts:102-115` |
| TC-004 | SUSPENDED organization user block | Pass (code-trace) | API middleware `ORGANIZATION_SUSPENDED` 403 দেয়; tenant layout inactive org-এ `/login` redirect করে. `server/src/middleware/auth.ts:120-143`; `client/src/app/(tenant)/layout.tsx:29-39` |
| TC-005 | Register new user -> `/onboarding` | Pass (code-trace) | সফল sign-up-এর পর `/onboarding` push করে. `client/src/app/(auth)/register/page.tsx:40-60` |
| TC-006 | Forgot password email reset flow | Fail | Reset UI placeholder, কার্যকর flow নেই এবং login link নেই; BUG-003. `client/src/app/(auth)/forgot-password/page.tsx:5-16` |
| TC-007 | Organization create -> OWNER ও `/dashboard` | Pass (code-trace) | Transaction user role `OWNER` করে; onboarding submit success-এ dashboard push করে. `server/src/controllers/organization.controller.ts:77-107`; `client/src/features/onboarding/OnboardingForm.tsx:21-42` |
| TC-008 | Duplicate organization slug -> 409 `SLUG_EXISTS` | Pass (code-trace) | Unique violation handler 409 ও expected code দেয়. `server/src/controllers/organization.controller.ts:119-133` |
| TC-009 | Full company name থেকে slug পুরো update | Fail | Slug প্রথম input-এ fill হলে `!form.slug` guard পরে false; BUG-004. `client/src/features/onboarding/OrganizationForm.tsx:31-44` |
| TC-010 | Existing org user `/onboarding` গেলে `/dashboard` redirect | Fail | Layout existing org-এর জন্য redirect করে না; BUG-005. `client/src/app/(tenant)/layout.tsx:29-47` |
| TC-011 | Dashboard real API নাকি mock/static | Pass (code-trace) | UI `/api/dashboard/summary` fetch করে; server controller DB query করে। `client/src/features/dashboard/RoleDashboardHome.tsx:7-8,157-185`; `server/src/controllers/dashboard.controller.ts:52-89`। `client/src/lib/dashboard.ts` static arrays app search-এ consumed নয়. |
| TC-012 | Existing, unassigned user organization-এ add | Pass (code-trace) | Active account `organizationId IS NULL` ধরে lock/update করে. `server/src/controllers/user.controller.ts:207-230` |
| TC-013 | অন্য organization-এ থাকা user add reject | Pass (code-trace) | Query কেবল active, `organizationId IS NULL` account নেয়; না পেলে 404 `ACCOUNT_NOT_AVAILABLE`. `server/src/controllers/user.controller.ts:207-217` |
| TC-014 | Permission actor-এর সীমার মধ্যে role change | Pass (code-trace) | `canAssignRole` check এবং role permission check আছে. `server/src/controllers/user.controller.ts:638-673` |
| TC-015 | নিজের চেয়ে বেশি permission assign বন্ধ | Pass (code-trace) | `canAssignRole` reject করলে 403 এবং denied audit হয়; unit test privilege escalation block করে. `server/src/controllers/user.controller.ts:669-681`; `server/src/lib/rbac.test.ts:...` |
| TC-016 | Last active OWNER demote/disable reject | Pass (code-trace) | Role update/status update-এ active owner count check, 409 `LAST_OWNER`. `server/src/controllers/user.controller.ts:725-751,839-856` |
| TC-017 | নিজের account disable reject | Pass (code-trace) | Self-target disable-এ 409 `SELF_DISABLE` ও denied audit. `server/src/controllers/user.controller.ts:799-813` |
| TC-018 | নিজের অজানা permission নিয়ে custom role create reject | Pass (code-trace) | `isPermission` ও `canGrantPermissions` failure-এ 403. `server/src/controllers/user.controller.ts:264-286` |
| TC-019 | In-use custom role edit/delete/deactivate | Fail | Delete/deactivate 409 `ROLE_IN_USE`; update endpoint assigned-user check ছাড়াই mutation করে. BUG-006. `server/src/controllers/user.controller.ts:423-500,518-580` |
| TC-020 | SUPER_ADMIN login admin page-এ; tenant page access নেই | Fail | Tenant page access বাধা পায় এবং `/admin` alias platform dashboard-এ যায়; login destination সরাসরি `/platform/dashboard`, নির্দিষ্ট `/admin` URL নয়. BUG-007. `client/src/app/(auth)/login/page.tsx:60-78`; `client/src/app/admin/page.tsx:1-5` |
| TC-021 | SUPER_ADMIN organization suspend করলে user access সঙ্গে সঙ্গে block | Pass (code-trace) | Status update persist হওয়ার পর auth middleware প্রতিটি request-এ org status পড়ে এবং suspended হলে 403 দেয়. `server/src/controllers/admin.controller.ts:175-227`; `server/src/middleware/auth.ts:120-143` |
| TC-022 | Organization reactivate হলে access restore | Pass (code-trace) | Admin status endpoint `ACTIVE` গ্রহণ করে; middleware-এ suspended check আর block করে না. `server/src/controllers/admin.controller.ts:179-227`; `server/src/middleware/auth.ts:120-143` |
| TC-023 | অন্য org ID body/query/params দিয়ে tenant isolation | Pass (code-trace) | `requireTenantUser` mismatch হলে 403 `PERMISSION_DENIED`, denied audit record. `server/src/middleware/auth.ts:174-205` |
| TC-024 | Login ছাড়া `GET /api/me` | Pass (code-trace) | Session অনুপস্থিত হলে 401 JSON `UNAUTHORIZED`. `server/src/middleware/auth.ts:53-62` |
| TC-025 | Permission ছাড়া admin API | Pass (code-trace) | `requirePermission` 403 এবং `recordDenied` চালায়. `server/src/middleware/permissions.ts:6-35` |

## API, UI, security ও feature tests

| ID | Test | Status | কারণ / Evidence |
|---|---|---|---|
| TC-026 | সব backend route method/path/auth/permission; frontend URL/method match | Blocked | 62 route declaration source-এ inventory করা হয়েছে; inspected frontend API calls route/method-এর সঙ্গে মেলে। Live request ও প্রতিটি endpoint-এর exact status code DB/app ছাড়া যাচাই হয়নি. Routes: `server/src/routes/`; API wrappers: `client/src/lib/api/` |
| TC-027 | API error response JSON consistency: 401/403/404/409/500 | Fail | Auth/permission, controller error ও 500 JSON; unknown route-এর custom JSON 404 নেই, Express default HTML 404 পাঠায়. BUG-009. `server/src/app.ts:45-96` |
| TC-028 | Mobile sidebar drawer/toggle ও layout | Blocked | Browser/viewport test চালানো হয়নি। Code-এ mobile menu button, overlay, drawer আছে. `client/src/components/layout/AppShell.tsx:8-17`; `Topbar.tsx:30-39`; `Sidebar.tsx:119-150` |
| TC-029 | Logo click route | Blocked | Browser interaction test হয়নি। Sidebar logo tenant `/dashboard` বা platform `/platform/dashboard` link করে. `client/src/components/layout/Sidebar.tsx:157-164` |
| TC-030 | Login page Forgot Password link ও reset behavior | Fail | Link অনুপস্থিত; page placeholder. BUG-003. `client/src/app/(auth)/login/page.tsx`; `client/src/app/(auth)/forgot-password/page.tsx:5-16` |
| TC-031 | Topbar bell click behavior | Blocked | Browser test হয়নি। Bell permission থাকলে `/intelligence` link. `client/src/components/layout/Topbar.tsx:14-18,59-68` |
| TC-032 | Users first-load empty-state flash | Fail | Initial `loading=false`; effect fetch শুরুতে loading true করে না; empty text আগেই render হয়. BUG-008. `client/src/features/auth/OrganizationAccessSettings.tsx:44,89-107,326-328` |
| TC-033 | Permission-denied UI | Blocked | Browser rendering test হয়নি। Component `role="alert"` message ও dashboard link render করে. `client/src/components/layout/PermissionDenied.tsx:3-22` |
| TC-034 | Server SQL parameterization | Pass (static review) | Query data `$1` bindings/parameter arrays দিয়ে পাঠানো; dynamic filters placeholder number তৈরি করে। Live injection payload test হয়নি. Evidence: `server/src/middleware/auth.ts:70-84`; `server/src/controllers/product.controller.ts:368-406`; `warehouse.controller.ts:405-426` |
| TC-035 | Login/API brute-force rate limiting | Fail | Express API app-এ limiter/throttle নেই; Better Auth default runtime limit verify হয়নি. BUG-010. `server/src/app.ts:1-57`; `client/src/lib/auth.ts:1-41` |
| TC-036 | User disable করলে existing session revoke | Pass (code-trace) | Disable update-এর পর Better Auth `session` table থেকে user-এর session delete হয়. `server/src/controllers/user.controller.ts:859-868` |
| TC-037 | Production cross-domain cookie | Blocked | Production origins/browser/deployment test করা হয়নি; CORS credentials allowlist আছে, Better Auth cross-subdomain cookie/domain config নেই. `server/src/app.ts:25-41`; `client/src/lib/auth.ts:1-41` |
| TC-038 | `.env`/`server/env` tracked বা secret leak | Pass (repository index) | `git ls-files`-এ শুধু `client/.env.example`; environment values দেখা/print করা হয়নি. |
| TC-039 | Products feature/API | Pass (code-trace) | Workspace এবং products/category API routes/wrappers আছে. `client/src/features/products/ProductsWorkspace.tsx`; `server/src/routes/product.routes.ts` |
| TC-040 | Warehouses feature/API | Pass (code-trace) | Workspace, warehouse/bin/stock API আছে. `client/src/features/warehouses/WarehousesWorkspace.tsx`; `server/src/routes/warehouse.routes.ts` |
| TC-041 | Transfers feature/API | Pass (code-trace) | Workspace ও create/approve/dispatch/receive API আছে. `client/src/features/transfers/TransfersWorkspace.tsx`; `server/src/routes/transfer.routes.ts` |
| TC-042 | Procurement feature/API | Pass (code-trace) | Workspace ও suppliers/PO/GRN/payment API আছে. `client/src/features/procurement/ProcurementWorkspace.tsx`; `server/src/routes/procurement.routes.ts` |
| TC-043 | Sales feature/API | Pass (code-trace) | Workspace ও orders/reserve/dispatch/cancel API আছে. `client/src/features/sales/SalesWorkspace.tsx`; `server/src/routes/sales.routes.ts` |
| TC-044 | Finance feature/API | Pass (code-trace) | Workspace ও finance summary endpoint/client আছে. `client/src/features/finance/FinanceWorkspace.tsx`; `server/src/routes/finance.routes.ts` |
| TC-045 | Reports feature/API | Fail | `TenantPagePlaceholder`; reports route/API নেই. Feature not implemented; BUG-011. `client/src/app/(tenant)/reports/page.tsx:1-5` |
| TC-046 | Intelligence feature/API | Pass (code-trace) | Workspace ও summary endpoint/client আছে. `client/src/features/intelligence/IntelligenceWorkspace.tsx`; `server/src/routes/intelligence.routes.ts` |
| TC-047 | Audit Viewer feature/API | Pass (code-trace) | Audit workspace ও tenant/platform audit endpoints/client আছে. `client/src/features/audit/AuditWorkspace.tsx`; `server/src/routes/user.routes.ts:23-28`; `server/src/routes/admin.routes.ts:19-23` |
