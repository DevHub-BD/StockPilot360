# StockPilot 360 — Role-Wise Authentication, Dashboard and Work Requirements

| Item | Detail |
| :--- | :--- |
| Project | StockPilot 360 — Multi-Tenant SaaS Inventory System |
| Document | Role-Wise Authentication, Dashboard and Work Requirements |
| Version | 1.0 |
| Date | 24 December 2026 |
| Language | Simple English |

---

## 1. Main Goal

Your requirement is simple:

> **User will login with his role. The system will check the role. The system will show only that role's dashboard. The user will do only that role's work.**

No user will see another role's dashboard. No user will see another company's data.

---

## 2. Simple Login Flow

```text
Login Page
    |
    v
User enters Email + Password
    |
    v
System checks: Is the user real? Is the password correct?
    |
    v
System checks: Is the user active? Is the company not suspended?
    |
    v
System reads: User Role + Company (org_id) from the session
    |
    v
System sends user to HIS/HER role dashboard
    |
    v
Dashboard shows only his/her menu, numbers and buttons
    |
    v
User does his/her role work
    |
    v
Server checks permission again on every work. Record in Audit Log.
```

### Two words you must know

| Word | Meaning in Simple English |
| :--- | :--- |
| **Authentication** | Proving who you are. Login with email and password. |
| **Authorization** | What you can do after login. Checking role and permission. |

**Login = Authentication. Role check = Authorization. Both are needed.**

---

## 3. Authentication Requirements

### 3.1 Login

| ID | Requirement | Type |
| :--- | :--- | :--- |
| AUTH-01 | User can login with email and password. | Must |
| AUTH-02 | Password is saved hashed (bcrypt). Plain password is never saved. | Must |
| AUTH-03 | Wrong email or password shows a clear error. It does not say which one is wrong. | Must |
| AUTH-04 | After successful login, the system saves user ID, role and org_id in a secure session/token. | Must |
| AUTH-05 | The server checks the session/token on every request. Without login, no page and no API can be opened. | Must |
| AUTH-06 | Session will expire after a fixed time. Expired session sends the user back to the login page. | Must |
| AUTH-07 | Logout button ends the session. After logout, the Back button cannot open the dashboard. | Must |
| AUTH-08 | Repeated wrong login tries are recorded in the audit log. | Should |

### 3.2 Account Block Rules

| ID | Requirement | Type |
| :--- | :--- | :--- |
| AUTH-09 | Disabled/inactive user cannot login. Show: "Your account is disabled. Contact your admin." | Must |
| AUTH-10 | If SA suspends a company, all users of that company cannot login. Show: "Your company account is suspended." | Must |
| AUTH-11 | If trial/subscription is expired, business work is blocked. Only Owner can see subscription/upgrade. | Must |
| AUTH-12 | Disabled or suspended user data is not deleted. It stays in the system for records. | Must |

### 3.3 New Company Registration (First Login)

| ID | Requirement | Type |
| :--- | :--- | :--- |
| AUTH-13 | A new company can register with company name, owner name, email and password. | Must |
| AUTH-14 | On registration, the system creates the organization and a trial plan. | Must |
| AUTH-15 | The first registered user becomes the **Owner (OW)** automatically. | Must |
| AUTH-16 | After registration, the Owner goes directly to the Owner dashboard. | Must |

### 3.4 Invite New User

| ID | Requirement | Type |
| :--- | :--- | :--- |
| AUTH-16B | Owner or Org Admin can invite a new user by email and role. | Must |
| AUTH-16C | Invited user sets his/her password and becomes active. | Must |
| AUTH-16D | In MVP, one user has one main role. | Must |

### 3.5 Super Admin Login (Special)

| ID | Requirement | Type |
| :--- | :--- | :--- |
| AUTH-17 | Super Admin (SA) account is created by the system (seed account). | Must |
| AUTH-18 | SA has no company (org_id). SA login goes to the Platform Dashboard only. | Must |
| AUTH-19 | SA can never open any company's products, stock, orders or profit. | Must |

---

## 4. Authorization Requirements (Role and Permission Check)

| ID | Requirement | Type |
| :--- | :--- | :--- |
| AUTHZ-01 | Every API checks permission on the server. Hiding a button is not security. | Must |
| AUTHZ-02 | No permission means HTTP 403 error and an audit log entry. | Must |
| AUTHZ-03 | Every company query filters by org_id taken from the session. Frontend org_id is never trusted. | Must |
| AUTHZ-04 | One company can never see another company's data, even by changing the ID in the link/API. | Must |
| AUTHZ-05 | Profit/COGS is visible only to Owner (OW) and Finance Officer (FO). | Must |
| AUTHZ-06 | A custom role cannot get more permission than the user who created it. | Must |
| AUTHZ-07 | SA permission can never be given to any company user. | Must |
| AUTHZ-08 | Every company must keep at least one Owner. The last Owner cannot be removed or demoted. | Must |
| AUTHZ-09 | All important work is saved in the audit log: who, when, what. | Must |

---

## 5. Dashboard Requirements (Common for All Roles)

| ID | Requirement | Type |
| :--- | :--- | :--- |
| DASH-01 | After login, the user goes to his/her own role dashboard automatically. | Must |
| DASH-02 | Sidebar menu shows only the menus of that user's role/permission. | Must |
| DASH-03 | KPI cards (numbers) show only the numbers of that role. | Must |
| DASH-04 | Buttons show only for work that role can do. Forbidden data is not shown at all — not even hidden. | Must |
| DASH-05 | Topbar shows company name, user name, role badge, notifications and logout. SA topbar shows platform name, no company. | Must |
| DASH-06 | Every page has loading, empty and error states. | Must |
| DASH-07 | Dangerous work (suspend, disable, delete, adjustment) needs a confirmation popup. | Must |
| DASH-08 | Dashboard works on mobile and desktop. Light and dark mode both work. | Must |
| DASH-09 | Money shows in BDT (৳). Reserved stock shows separately from available stock. | Must |
| DASH-10 | If a user types a forbidden page link directly, the system blocks it. Backend API also returns 403. | Must |

### Dashboard Route by Role

| Role | After Login Goes To | Dashboard Name |
| :--- | :--- | :--- |
| SA — Super Admin | `/platform/dashboard` | Platform Dashboard |
| OW — Owner | `/dashboard` | Owner Dashboard |
| OA — Org Admin | `/dashboard` | Org Admin Dashboard |
| IM — Inventory Manager | `/dashboard` | Inventory Dashboard |
| WM — Warehouse Manager | `/dashboard` | Warehouse Dashboard |
| PO — Procurement Officer | `/dashboard` | Purchase Dashboard |
| SM — Sales Manager | `/dashboard` | Sales Dashboard |
| FO — Finance Officer | `/dashboard` | Finance Dashboard |
| VW — Viewer / Auditor | `/dashboard` | Viewer Dashboard (read-only) |

---

## 6. Role-Wise Dashboard and Work — Summary Table

| Role | Dashboard Will Show | Main Work User Can Do | Buttons User Will See |
| :--- | :--- | :--- | :--- |
| **SA** Super Admin | Total companies, trial companies, active/suspended, plan and usage limit | Manage companies and plans, suspend/reactivate company | Suspend, Reactivate |
| **OW** Owner | Stock value, low stock, expiry, sales, profit, payable, pending approvals | Everything of own company | Approve, Invite User, All menu buttons |
| **OA** Org Admin | Total users, active users, plan usage, trial days left | Settings, users, roles, subscription view | Invite User, Disable User, Save Settings |
| **IM** Inventory Manager | Total products, low stock, expiring batches, damaged stock | Products, stock adjustment proposal, stock count | Add Product, Propose Adjustment, Start Count |
| **WM** Warehouse Manager | Stock by warehouse, pending transfers, pending dispatch/receiving | Transfer, GRN receive, picking, dispatch, return inspect | Dispatch, Receive, Pick |
| **PO** Procurement Officer | Open POs, partially received POs, payable, late deliveries | Suppliers, purchase order, GRN entry | Create PO, Create GRN |
| **SM** Sales Manager | Today's orders, pending orders, reserved stock, backorders | Sales order, reservation, backorder follow, return request | Create Sales Order |
| **FO** Finance Officer | Stock value, COGS, profit, payable, payments | FIFO/WAC report, profit, record payment, export | Record Payment, Export |
| **VW** Viewer | Product/stock summary, approved reports, audit history | Only view and check | No create/edit/delete button |

---

## 7. Role-Wise Details

### 7.1 SA — Super Admin

- **Login:** System seed account. No company (org_id).
- **Dashboard shows:** Platform Dashboard — organizations, plans, usage, trial ending soon.
- **Work can do:** See all companies list, manage plans, suspend/reactivate a company, see platform audit log.
- **Work cannot do:** Create/edit any company product, adjust stock, create PO, create sales order, dispatch, see company profit.
- **Data scope:** Company list and plan/usage information only. No business data of any company.
- **Main permissions:** `platform:orgs_read`, `platform:orgs_suspend`, `platform:orgs_reactivate`, `platform:plans_manage`, `platform:usage_read`, `platform:audit_read`

### 7.2 OW — Owner

- **Login:** First user of a new company. Created at company registration.
- **Dashboard shows:** Stock value, low-stock and expiry warnings, this month sales and profit, outstanding payable, pending approvals.
- **Work can do:** Manage products, stock, warehouses, suppliers, purchase (create + approve), sales, users/roles, settings, branding, subscription, all reports and export.
- **Work cannot do:** See or change another company's data. Suspend another company. Give permission he does not have.
- **Data scope:** Own company — everything.
- **Main permissions:** All tenant permissions of own company, including approvals.

### 7.3 OA — Org Admin

- **Login:** Invited by Owner. Given by Owner or Org Admin.
- **Dashboard shows:** Total/active/disabled users, plan usage limit, trial days left, recent user activity.
- **Work can do:** Change company settings and branding, create/edit/disable users, create roles and set permissions, view subscription and audit log.
- **Work cannot do:** Create/edit products, adjust stock, create PO, create sales order, see profit, upgrade plan.
- **Data scope:** Own company — users, settings and subscription only.
- **Main permissions:** `settings:manage`, `user:create`, `user:update`, `user:disable`, `role:create`, `role:update`, `subscription:read`, `audit:read`

### 7.4 IM — Inventory Manager

- **Login:** Invited by Owner or Org Admin.
- **Dashboard shows:** Total products, available stock, low-stock list, expiring batches, slow-moving stock, damaged/quarantine stock.
- **Work can do:** Create/edit/delete products, import/export CSV, propose stock adjustment with reason, start stock count, see expiry and slow-moving reports.
- **Work cannot do:** Approve adjustment, create PO, create sales order, dispatch, see profit.
- **Data scope:** Own company — products and stock only.
- **Main permissions:** `product:create`, `product:read`, `product:update`, `stock:read`, `stock:adjust_propose`, `stockcount:create`, `report:stock_read`, `report:export`

### 7.5 WM — Warehouse Manager

- **Login:** Invited by Owner or Org Admin.
- **Dashboard shows:** Stock by warehouse, pending transfers, pending picking/dispatch, goods waiting to receive, damaged stock.
- **Work can do:** Manage warehouses and bins, create/approve/dispatch/receive transfers, receive GRN, picking/packing/dispatch, receive and inspect returns.
- **Work cannot do:** Create PO, create sales order, adjust stock, see profit, create users.
- **Data scope:** Own company — warehouse operations only.
- **Main permissions:** `warehouse:read`, `warehouse:update`, `transfer:create`, `transfer:dispatch`, `transfer:receive`, `grn:receive`, `dispatch:create`, `return:receive`, `return:inspect`

### 7.6 PO — Procurement Officer

- **Login:** Invited by Owner or Org Admin.
- **Dashboard shows:** Open POs, partially received POs, outstanding payable, supplier performance, late deliveries.
- **Work can do:** Create/edit suppliers, create purchase orders, create GRN entry (partial quantity allowed), view payable.
- **Work cannot do:** Approve PO, record supplier payment, create sales order, dispatch, see profit.
- **Data scope:** Own company — suppliers and purchase only.
- **Main permissions:** `supplier:create`, `supplier:read`, `supplier:update`, `po:create`, `po:read`, `grn:create`, `grn:read`, `payable:read`

### 7.7 SM — Sales Manager

- **Login:** Invited by Owner or Org Admin.
- **Dashboard shows:** Today's orders, pending orders, reserved stock, backorder quantity, dispatched this month.
- **Work can do:** Create sales orders, reserve stock, see backorders, create return requests, see available stock.
- **Work cannot do:** Adjust stock, dispatch products, see profit/COGS, create/edit products, pay suppliers.
- **Data scope:** Own company — sales only. Profit is hidden.
- **Main permissions:** `sales:create`, `sales:read`, `sales:update`, `stock:reserve`, `backorder:read`, `return:create`, `stock:read_available`

### 7.8 FO — Finance Officer

- **Login:** Invited by Owner or Org Admin.
- **Dashboard shows:** Stock value, COGS, gross profit and margin, outstanding payable, payments this month.
- **Work can do:** See FIFO and WAC valuation, COGS and profit, view payable, record supplier payments, export finance reports.
- **Work cannot do:** Create/edit products, adjust stock, create PO, create sales order, dispatch.
- **Data scope:** Own company — finance only.
- **Main permissions:** `finance:read`, `fifo:read`, `wac:read`, `profit:read`, `payable:read`, `payment:record`, `report:finance_read`, `report:export`

### 7.9 VW — Viewer / Auditor

- **Login:** Invited by Owner or Org Admin for checking/audit.
- **Dashboard shows:** Read-only product/stock summary, approved reports, audit history, recent activity.
- **Work can do:** View permitted information, search/filter, export only if permitted, see audit history.
- **Work cannot do:** Create, edit or delete anything. Adjust stock. Record payment. Approve anything.
- **Data scope:** Own company — read-only. Finance/profit hidden by default; only a report shared by the Owner can be seen.
- **Main permissions:** `product:read`, `stock:read`, `sales:read`, `report:read`, `audit:read` — and no create/update/delete permission anywhere.

---

## 8. Who Can Create Which User

| New User Role | Who Can Create / Invite | Notes |
| :--- | :--- | :--- |
| OW — Owner | Company registration (first user) | At least one Owner must always exist |
| OA — Org Admin | Owner | Can also help manage users after creation |
| IM — Inventory Manager | Owner or Org Admin | — |
| WM — Warehouse Manager | Owner or Org Admin | — |
| PO — Procurement Officer | Owner or Org Admin | — |
| SM — Sales Manager | Owner or Org Admin | — |
| FO — Finance Officer | Owner or Org Admin | Only OW and FO can see profit |
| VW — Viewer / Auditor | Owner or Org Admin | Read-only |
| SA — Super Admin | System seed only | No company user can ever get SA |

---

## 9. Demo Users for Testing

| Email | Role | Company |
| :--- | :--- | :--- |
| sa@stockpilot360.demo | SA | None (platform) |
| owner@demotraders.demo | OW | Demo Traders Ltd |
| admin@demotraders.demo | OA | Demo Traders Ltd |
| inventory@demotraders.demo | IM | Demo Traders Ltd |
| warehouse@demotraders.demo | WM | Demo Traders Ltd |
| procurement@demotraders.demo | PO | Demo Traders Ltd |
| sales@demotraders.demo | SM | Demo Traders Ltd |
| finance@demotraders.demo | FO | Demo Traders Ltd |
| viewer@demotraders.demo | VW | Demo Traders Ltd |

Demo password must come from an environment variable. Never put a real password in code.

---

## 10. Failure Cases — What the User Will See

| Case | System Behaviour |
| :--- | :--- |
| Wrong password | Clear error message. No dashboard open. Attempt in audit log. |
| Disabled user tries login | "Your account is disabled. Contact your admin." |
| Suspended company user tries login | "Your company account is suspended." |
| Trial/subscription expired | Business work blocked. Owner sees subscription/upgrade. |
| User opens a forbidden page link directly | Access denied / redirect. API returns 403. |
| User calls forbidden API by token | HTTP 403 + audit log entry. |
| User tries another company's data | 403 or 404. Never another company's real data. |
| Viewer tries any change | No button exists. API returns 403 if called directly. |
| Try to remove the last Owner | Blocked with a clear message. |

---

## 11. Acceptance Checklist

Test with the 9 demo users:

- [ ] SA login → Platform Dashboard only. No company business menu/data.
- [ ] OW login → Full Owner Dashboard with profit and approvals.
- [ ] OA login → Users/settings only. No profit, products, PO, sales.
- [ ] IM login → Products/stock/count only. No profit, PO, sales, dispatch.
- [ ] WM login → Warehouse/transfer/dispatch only. No PO/sales create.
- [ ] PO login → Supplier/PO/GRN only. No approve, no payment.
- [ ] SM login → Sales/reserve/backorder only. No dispatch, no profit.
- [ ] FO login → FIFO/WAC/profit/payment only. No product edit/dispatch.
- [ ] VW login → Read-only only. No create/edit/delete button anywhere.
- [ ] Forbidden API call returns 403 and appears in audit log.
- [ ] Cross-company data test is blocked.
- [ ] Suspended company user cannot login. Reactivate restores access.
- [ ] Disabled user cannot login.
- [ ] Mobile view and dark mode work correctly.

---

## 12. Out of Scope (Future)

These are not required for the first version:

- Social login (Google/Facebook login)
- Multi-factor authentication (MFA/OTP)
- Login from multiple roles in one user account
- Single sign-on (SSO) for big companies

---

## 13. Requirement Summary

| Area | IDs | Total |
| :--- | :--- | :--- |
| Authentication (login, account block, registration, invite) | AUTH-01 to AUTH-19 | 19 |
| Authorization (server permission security) | AUTHZ-01 to AUTHZ-09 | 9 |
| Dashboard (role-wise show) | DASH-01 to DASH-10 | 10 |
| Role-wise work (9 roles) | Section 7 (SA, OW, OA, IM, WM, PO, SM, FO, VW) | 9 roles |

**Final rule:**

> **Login proves who you are. Role decides what you see. Server decides what you can actually do.**

---

*StockPilot 360 — Role-Wise Authentication, Dashboard and Work Requirements (Simple English)*
*Related files: StockPilot_Role_Wise_Work_Guide_English.md · StockPilot_User_Roles_Requirements.md · StockPilot360_RBAC_Simple_English.docx · StockPilot_Role_Dashboard_Implementation_Prompt.md*
