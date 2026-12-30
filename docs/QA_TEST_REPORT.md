# StockPilot 360 — QA Test Report

## সারাংশ

পরীক্ষা: 2026-12-29। পরীক্ষা ছিল source-code trace, automated checks, route/API mapping ও security configuration review। Live app/browser এবং আলাদা disposable test database/account দিয়ে workflow চালানো হয়নি। `client/.env.local` ও `server/.env` আছে, কিন্তু কোনো value পড়া/প্রকাশ করা হয়নি; database-এ user/org create, suspend বা অন্য mutation করা নিরাপদে সম্ভব কি না নিশ্চিত ছিল না। তাই যেসব ক্ষেত্রে বাস্তব data দরকার সেখানে Pass দাবি করা হয়নি।

| ফল | সংখ্যা |
|---|---:|
| Pass (source/code-trace) | 28 |
| Fail | 12 |
| Blocked | 7 |
| Not Executed | 0 |
| মোট test case | 47 |
| Open defect | 11 |

**আগের audit re-check:** আগের সংখ্যাগুলো পুনরায় মেলেনি। সঠিক package directory-তে server test 13/13 pass (আগের 8/8 নয়), server TypeScript 0 diagnostic, client TypeScript 0 diagnostic (আগের 2 error নয়), client lint 0 error/0 warning (আগের 3 error + 1 warning নয়)।

## Build ও automated test

| Command (নিজ নিজ package directory-তে) | ফল | Exact terminal output |
|---|---|---|
| `server: npm test` | Pass | নিচের TAP output |
| `server: npx tsc --noEmit` | Pass, exit 0 | কোনো stdout/stderr নেই |
| `client: npx tsc --noEmit` | Pass, exit 0 | কোনো stdout/stderr নেই |
| `client: npm run lint` | Pass, exit 0 | `> client@0.1.0 lint`<br>`> eslint` |

```text
> server@1.0.0 test
> tsx --test src/lib/rbac.test.ts src/lib/costing.test.ts

TAP version 13
# Subtest: costing & reorder engine
    # Subtest: matches hand calculation: 100 @ ৳100 + 100 @ ৳120, sell 150 -> FIFO ৳16,000, WAC ৳16,500
    ok 1 - matches hand calculation: 100 @ ৳100 + 100 @ ৳120, sell 150 -> FIFO ৳16,000, WAC ৳16,500
      ---
      duration_ms: 2.1205
      type: 'test'
      ...
    # Subtest: skips expired or blocked cost layers during FIFO consumption
    ok 2 - skips expired or blocked cost layers during FIFO consumption
      ---
      duration_ms: 0.4023
      type: 'test'
      ...
    # Subtest: computes reorder suggestion as max(0, Max - Available - Pending PO)
    ok 3 - computes reorder suggestion as max(0, Max - Available - Pending PO)
      ---
      duration_ms: 0.3612
      type: 'test'
      ...
    # Subtest: computes gross profit rounded to 2 decimal places
    ok 4 - computes gross profit rounded to 2 decimal places
      ---
      duration_ms: 0.7586
      type: 'test'
      ...
    1..4
ok 1 - costing & reorder engine
  ---
  duration_ms: 7.1912
  type: 'suite'
  ...
# Subtest: role permissions
    # Subtest: defines the nine documented system roles
    ok 1 - defines the nine documented system roles
      ---
      duration_ms: 5.1631
      type: 'test'
      ...
    # Subtest: separates high-impact module permissions by job role
    ok 2 - separates high-impact module permissions by job role
      ---
      duration_ms: 0.8732
      type: 'test'
      ...
    # Subtest: keeps platform permissions exclusive to Super Admin
    ok 3 - keeps platform permissions exclusive to Super Admin
      ---
      duration_ms: 0.4598
      type: 'test'
      ...
    # Subtest: gives Viewer read-only permissions
    ok 4 - gives Viewer read-only permissions
      ---
      duration_ms: 0.502
      type: 'test'
      ...
    # Subtest: blocks privilege escalation and custom platform grants
    ok 5 - blocks privilege escalation and custom platform grants
      ---
      duration_ms: 0.6368
      type: 'test'
      ...
    # Subtest: uses the same complete permission catalog for both application tiers
    ok 6 - uses the same complete permission catalog for both application tiers
      ---
      duration_ms: 0.6378
      type: 'test'
      ...
    # Subtest: matches the role-wise data scope from the spec
    ok 7 - matches the role-wise data scope from the spec
      ---
      duration_ms: 0.7672
      type: 'test'
      ...
    # Subtest: enforces the role assignment rules from section 8
    ok 8 - enforces the role assignment rules from section 8
      ---
      duration_ms: 0.9326
      type: 'test'
      ...
    # Subtest: limits high-impact actions to the specified tenant roles
    ok 9 - limits high-impact actions to the specified tenant roles
      ---
      duration_ms: 14.5205
      type: 'test'
      ...
    1..9
ok 2 - role permissions
  ---
  duration_ms: 28.7582
  type: 'suite'
  ...
1..2
# tests 13
# suites 2
# pass 13
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1289.4369
```

## API route ও contract review

Backend-এ মোট 62টি route declaration source-এ পাওয়া গেছে। নিচের তালিকায় প্রতিটি endpoint-এর method/path ও auth/permission আছে। Frontend-এর API wrapper-এর URL/method-এর সঙ্গে তুলনায় কোনো path/method mismatch পাওয়া যায়নি। Live status code যাচাই DB/app ছাড়া করা হয়নি; response success status controllerভেদে 200/201/204, তাই runtime API status assertions **Blocked**।

| Endpoint | Auth / Permission |
|---|---|
| `GET /api/me` | Auth |
| `GET /api/audit` | Auth + tenant + `audit:read` |
| `GET /api/roles`, `POST /api/roles`, `PATCH /api/roles/:roleId`, `PATCH /api/roles/:roleId/deactivate`, `DELETE /api/roles/:roleId` | Auth + tenant + `role:manage` |
| `GET /api/users` | Auth + tenant + `user:read` |
| `POST /api/users`, `POST /api/users/invite` | Auth + tenant + `user:create` |
| `PATCH /api/users/:userId/role` | Auth + tenant + `role:manage` |
| `PATCH /api/users/:userId/status` | Auth + tenant + `user:disable` |
| `POST /api/organizations` | Auth |
| `GET /api/admin/organizations` | Auth + `platform:organisation_read` |
| `GET /api/admin/audit` | Auth + `platform:audit_read` |
| `PATCH /api/admin/organizations/:organizationId/status` | Auth + `platform:suspend` |
| `PATCH /api/admin/organizations/:organizationId/plan` | Auth + `platform:plan_manage` |
| `GET /api/products/categories`, `GET /api/products`, `GET /api/products/:productId` | Auth + tenant + `product:read` |
| `POST /api/products/categories` | Auth + tenant + `product:create` |
| `PATCH/DELETE /api/products/categories/:categoryId` | Auth + tenant + `product:update` / `product:delete` |
| `POST /api/products` | Auth + tenant + `product:create` |
| `PATCH/DELETE /api/products/:productId` | Auth + tenant + `product:update` / `product:delete` |
| `GET /api/warehouses`, `GET /api/warehouses/:warehouseId/bins` | Auth + tenant + `warehouse:read` |
| `POST /api/warehouses`, `PATCH/DELETE /api/warehouses/:warehouseId`, `POST /api/warehouses/:warehouseId/bins`, `DELETE /api/warehouses/bins/:binId` | Auth + tenant + `warehouse:manage` |
| `GET /api/warehouses/stock-balances`, `GET /api/warehouses/stock-ledger` | Auth + tenant + `stock:read` |
| `GET /api/procurement/suppliers`, `GET /api/procurement/payments` | Auth + tenant + `supplier:read` |
| `POST /api/procurement/suppliers`, `PATCH/DELETE /api/procurement/suppliers/:supplierId` | Auth + tenant + `supplier:manage` |
| `GET /api/procurement/purchase-orders`, `GET /api/procurement/grns` | Auth + tenant + `purchase_order:read` |
| `POST /api/procurement/purchase-orders` | Auth + tenant + `purchase_order:create` |
| `POST /api/procurement/purchase-orders/:poId/approve` | Auth + tenant + `purchase_order:approve` |
| `POST /api/procurement/grns` | Auth + tenant + `grn:create` |
| `POST /api/procurement/payments` | Auth + tenant + `supplier_payment:create` |
| `GET /api/sales` | Auth + tenant + `sales_order:read` |
| `POST /api/sales` | Auth + tenant + `sales_order:create` |
| `POST /api/sales/:orderId/reserve` | Auth + tenant + `reservation:manage` |
| `POST /api/sales/:orderId/dispatch` | Auth + tenant + `dispatch:create` |
| `POST /api/sales/:orderId/cancel` | Auth + tenant + `sales_order:update` |
| `GET /api/transfers` | Auth + tenant + `transfer:read` |
| `POST /api/transfers` | Auth + tenant + `transfer:create` |
| `POST /api/transfers/:transferId/approve` | Auth + tenant + `transfer:approve` |
| `POST /api/transfers/:transferId/dispatch` | Auth + tenant + `transfer:dispatch` |
| `POST /api/transfers/:transferId/receive` | Auth + tenant + `transfer:receive` |
| `GET /api/intelligence/summary` | Auth + tenant + `intelligence:read` |
| `GET /api/finance/summary` | Auth + tenant + `finance:read` |
| `GET /api/dashboard/summary` | Auth + tenant |
| `GET /api/subscription` | Auth |
| `GET /api/invites/:token`, `POST /api/invites/:token/accept` | Invite token; public |

**Error contract:** 401/403, controller-level 404/409 এবং generic 500-এর JSON responses source-এ আছে। তবে অচেনা URL/method-এর জন্য Express default 404 handler আছে; custom JSON 404 handler নেই। ফলে API 404 JSON shape-এর সঙ্গে consistent নয় (BUG-009)।

## Security, UI ও feature summary

- **SQL injection (static):** controller query-তে PostgreSQL `$1`-ধরনের parameter binding দেখা গেছে; dynamic filters-এ user value parameter array-তে যাচ্ছে। এই review-এ unsafe user-value SQL interpolation পাওয়া যায়নি। কোনো live payload চালানো হয়নি।
- **Rate limit:** server Express app-এ কোনো API limiter/throttle configuration নেই। Better Auth-এর implicit default limit runtime-এ যাচাই করা হয়নি। API-wide brute-force/abuse limit না থাকায় BUG-010।
- **Session revoke:** disabled user-এর session row delete করা হয়; static code-trace Pass।
- **Cookie/CORS:** API `credentials: true` এবং configured `CLIENT_ORIGINS` allowlist ব্যবহার করে। Better Auth-এ cross-subdomain/cookie domain configuration নেই; production domain ও browser দিয়ে যাচাই Blocked।
- **Secret tracking:** Git-এ শুধু `client/.env.example` tracked দেখা গেছে; `.env` বা `server/env` tracked নয়। কোনো secret value print/read করা হয়নি।
- **UI:** mobile drawer, bell link, permission-denied component ও logo route code-এ আছে; browser run হয়নি। Users component-এর initial `loading=false` থাকায় request resolve হওয়ার আগে empty message render হওয়ার defect আছে।
- **Feature status:** Products, Warehouses, Transfers, Procurement, Sales, Finance, Intelligence, Audit Viewer—workspace/API-backed code আছে. **Reports** page shared empty-state placeholder, Reports API/client module পাওয়া যায়নি; incomplete defect.
- **Dashboard:** `client/src/lib/dashboard.ts`-এ static demo arrays আছে, কিন্তু app-wide search-এ consumer পাওয়া যায়নি। Dashboard UI `/api/dashboard/summary`-এর real DB-backed controller data নেয়; static file legacy/unused.

## Defect report

### BUG-001
- **Severity:** Medium | **Priority:** P2 | **Module:** Auth | **Test Case ID:** TC-002 | **Status:** Open
- **Steps to Reproduce:** 1. ভুল password দিয়ে login request দিন। 2. audit log দেখুন।
- **Expected Result:** Login fail হবে এবং denied login audit log থাকবে।
- **Actual Result:** Better Auth configuration-এ failed-login audit hook নেই; `recordDenied` integration middleware/permission denial-এ আছে, invalid credential path-এ নেই।
- **Evidence:** `client/src/lib/auth.ts:12-40`; `server/src/services/audit.ts:1-20`; `server/src/middleware/auth.ts:102-115`।

### BUG-002
- **Severity:** Medium | **Priority:** P2 | **Module:** Auth | **Test Case ID:** TC-003 | **Status:** Open
- **Steps to Reproduce:** 1. Disabled account-এর valid credentials দিন। 2. Login response/UI message দেখুন।
- **Expected Result:** Login আটকে `ACCOUNT_DISABLED` দেখাবে।
- **Actual Result:** Better Auth email/password sign-in enabled; পরের API check disabled user-কে 401 `UNAUTHORIZED` দেয় (audit details-এ `ACCOUNT_DISABLED`)। Login page সেই code map করে, কিন্তু middleware response-এ code নেই; login flow fallback routing করতে পারে। ফলে expected reason/message দেখানো নিশ্চিত নয়।
- **Evidence:** `client/src/lib/auth.ts:12-15`; `client/src/app/(auth)/login/page.tsx:10-13,44-77`; `server/src/middleware/auth.ts:102-115`।

### BUG-003
- **Severity:** Medium | **Priority:** P2 | **Module:** Auth / UI | **Test Case ID:** TC-006, TC-030 | **Status:** Open
- **Steps to Reproduce:** 1. Login page খুলুন। 2. Forgot Password option খুঁজুন; reset route সরাসরি খুলুন।
- **Expected Result:** Link থেকে কার্যকর reset email flow শুরু হবে।
- **Actual Result:** Login page-এ Forgot Password link নেই। Reset page কেবল “Password reset will be available once the authentication provider is configured.” দেখায়; email reset flow implement করা নেই।
- **Evidence:** `client/src/app/(auth)/login/page.tsx:80-190`; `client/src/app/(auth)/forgot-password/page.tsx:5-16`; `client/src/lib/auth.ts:12-15`।

### BUG-004
- **Severity:** Medium | **Priority:** P2 | **Module:** Onboarding | **Test Case ID:** TC-009 | **Status:** Open
- **Steps to Reproduce:** 1. Organization Name-এ “StockPilot Company” টাইপ করুন। 2. Slug field দেখুন।
- **Expected Result:** Name-এর প্রতিটি পরিবর্তনে slug পুরো নাম অনুযায়ী আপডেট হবে, যতক্ষণ user slug নিজে edit করেনি।
- **Actual Result:** `!form.slug` guard প্রথম character-এ slug ভরার পর false হয়; বাকি name input-এ slug আর আপডেট হয় না।
- **Evidence:** `client/src/features/onboarding/OrganizationForm.tsx:31-44`।

### BUG-005
- **Severity:** Medium | **Priority:** P2 | **Module:** Onboarding | **Test Case ID:** TC-010 | **Status:** Open
- **Steps to Reproduce:** 1. Organization-যুক্ত active user দিয়ে login করুন। 2. `/onboarding` খুলুন।
- **Expected Result:** User-কে `/dashboard`-এ redirect করবে।
- **Actual Result:** Tenant layout session/status/org active পরীক্ষা করে, কিন্তু existing `organizationId` থাকলে onboarding route redirect করে না; page `OnboardingForm` দেখায়। Submit করলে পরে API 409 `ORGANIZATION_EXISTS` হবে।
- **Evidence:** `client/src/app/(tenant)/layout.tsx:11-47`; `client/src/app/(tenant)/onboarding/page.tsx:4-15`; `server/src/controllers/organization.controller.ts:57-69`।

### BUG-006
- **Severity:** Medium | **Priority:** P2 | **Module:** Roles | **Test Case ID:** TC-019 | **Status:** Open
- **Steps to Reproduce:** 1. Assigned member আছে এমন custom role নির্বাচন করুন। 2. Role name/permissions edit করে PATCH করুন।
- **Expected Result:** In-use role edit request reject হবে, অথবা approved behavior স্পষ্টভাবে defined হবে।
- **Actual Result:** Delete/deactivate in-use role-এ 409 `ROLE_IN_USE` দেয়, কিন্তু update endpoint assigned users check না করেই role update করে। Permissions actor-এর সীমার মধ্যে থাকলেও in-use consistency requirement এক নয়।
- **Evidence:** `server/src/controllers/user.controller.ts:423-500`; in-use guard কেবল deactivate/delete-এ `:359-399,518-580`।

### BUG-007
- **Severity:** Low | **Priority:** P3 | **Module:** Admin | **Test Case ID:** TC-020 | **Status:** Open
- **Steps to Reproduce:** 1. SUPER_ADMIN দিয়ে login করুন। 2. landing URL দেখুন।
- **Expected Result:** `/admin`।
- **Actual Result:** Login `/platform/dashboard`-এ পাঠায়। `/admin` alias একই platform dashboard-এ redirect করে, তাই screen-এ পৌঁছায় কিন্তু specified URL মেলে না।
- **Evidence:** `client/src/app/(auth)/login/page.tsx:60-78`; `client/src/app/admin/page.tsx:1-5`; `client/src/app/platform/dashboard/page.tsx:5-11`।

### BUG-008
- **Severity:** Low | **Priority:** P3 | **Module:** UI / Users | **Test Case ID:** TC-032 | **Status:** Open
- **Steps to Reproduce:** 1. Users page প্রথমবার খুলুন, network response pending রাখুন। 2. Member list observe করুন।
- **Expected Result:** Loading state দেখাবে; request complete হলে empty state বা members দেখাবে।
- **Actual Result:** `loading` initial value `false`; initial `useEffect` fetch-এর আগে `setLoading(true)` করে না। ফলে empty users array-এ “No organization members found.” message request শেষ হওয়ার আগেই render হয়।
- **Evidence:** `client/src/features/auth/OrganizationAccessSettings.tsx:26-45,89-107,326-328`।

### BUG-009
- **Severity:** Low | **Priority:** P2 | **Module:** API | **Test Case ID:** TC-027 | **Status:** Open
- **Steps to Reproduce:** 1. কোনো অচেনা API path বা unsupported method-এ request দিন। 2. response content type/body দেখুন।
- **Expected Result:** API standard JSON error body (404)।
- **Actual Result:** Custom 404 middleware নেই; Express default HTML 404 পাঠায়। ফলে 401/403/409/500 JSON error contract-এর সঙ্গে format mismatch।
- **Evidence:** `server/src/app.ts:45-96` (route mounts ও 500 handler আছে, 404 handler নেই); `client/src/lib/api/client.ts:29-48`।

### BUG-010
- **Severity:** High | **Priority:** P1 | **Module:** API / Security | **Test Case ID:** TC-035 | **Status:** Open
- **Steps to Reproduce:** 1. Login ও API endpoint configuration review করুন। 2. Repeated request protection খুঁজুন।
- **Expected Result:** Login brute-force protection, API rate limit, 429 response enforcement.
- **Actual Result:** Express app/API route chain-এ limiter/throttle middleware/configuration নেই. Better Auth implicit default runtime behavior verify হয়নি; explicit API-wide protection evidence পাওয়া যায়নি।
- **Evidence:** `server/src/app.ts:1-57`; `client/src/lib/auth.ts:1-41`; `server/src/routes/*.ts`।

### BUG-011
- **Severity:** Medium | **Priority:** P2 | **Module:** Reports | **Test Case ID:** TC-045 | **Status:** Open
- **Steps to Reproduce:** 1. Reports page খুলুন। 2. Report তৈরি/দেখার কার্যকর flow খুঁজুন।
- **Expected Result:** Report workspace ও API-তে বাস্তব report data/operation থাকবে।
- **Actual Result:** Page `TenantPagePlaceholder` দেখায়; reports API/client call পাওয়া যায়নি। Feature implemented নয়।
- **Evidence:** `client/src/app/(tenant)/reports/page.tsx:1-5`; `client/src/components/layout/TenantPagePlaceholder.tsx:1-21`; `server/src/routes/`-এ Reports route নেই।

## QA Verdict

**Release-ready: No.** Automated checks pass হলেও 11টি open defect আছে এবং live workflow/production configuration test হয়নি।

**Top 5 release-blocking / আগে সমাধানযোগ্য বিষয়:**
1. **BUG-010** — API-wide rate limiting নেই।
2. **BUG-003** — password reset placeholder; account recovery নেই।
3. **BUG-005** — existing tenant user onboarding page-এ আটকে যায়।
4. **BUG-006** — in-use custom role update-এর behavior delete/deactivate guard-এর সঙ্গে অসঙ্গত।
5. **BUG-011** — Reports feature বাস্তবায়িত নয়।
