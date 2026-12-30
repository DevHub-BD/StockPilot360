StockPilot 360 — AI Agent Brief for User Flow Design
Document type: UI/UX User Flow Specification
Product: StockPilot 360
Purpose: Give an AI design/diagram agent clear, source-grounded instructions to create accurate user-flow diagrams without inventing features, permissions, approval rules, or business behavior.
1. Instructions to the AI Agent
Create a complete, professional User Flow documentation package for StockPilot 360 based on this brief.
Non-negotiable rules
1. Treat the project brief in this document as the source of truth.
2. Do not invent business rules, role permissions, approval requirements, status names, subscription behavior, or calculations that are not specified.
3. Where the brief does not define a detail, label it “Decision required” or “Assumption — needs confirmation”. Do not silently decide.
4. Separate:
   - confirmed requirements from the project brief;
   - reasonable UX suggestions;
   - unresolved product decisions.
5. Show the happy path, alternate paths, validation failures, permission denials, and important exception paths where the source supports them.
6. Do not imply that frontend menu visibility is security. Backend authorization and tenant-aware data access must be checked independently.
7. Do not assume a user has only one role globally. A user’s access must be evaluated in the context of the selected organization and its membership. The project brief proposes roles but does not fully specify multi-role membership behavior; mark this as a decision if needed.
8. Do not make every role a child of another role. The nine roles are access roles, not necessarily a reporting hierarchy.
9. Use clear labels for User action, System action, Decision, Error/exception, and End state.
10. Use consistent terminology: Organization, Tenant, Super Admin, Organization Owner, Organization Admin, Inventory Manager, Warehouse Manager, Procurement Officer, Sales Manager, Finance Officer, Viewer/Auditor, Purchase Order (PO), Goods Received Note (GRN), Stock Reservation, Backorder, FIFO, WAC, COGS and Audit Log.
11. Use Mermaid flowcharts for diagrams. Ensure the Mermaid syntax is valid and diagrams are readable. Avoid giant diagrams; split complex workflows into separate diagrams.
12. Do not design screens or visual UI mockups as a substitute for user flows. The output should describe navigation and task completion, not final visual styling.
13. Do not claim a feature is implemented. The brief distinguishes required workflows/design from what can realistically be implemented in the five-day MVP.
14. For each flow, include a short explanation, actors, preconditions, main steps, alternate/error paths, postconditions, and unresolved decisions.
15. Do not invent exact page URLs, button labels, database fields, API endpoints, or notification channels unless clearly marked as proposed UX detail.
2. Product Context
StockPilot 360 is a proposed multi-tenant SaaS inventory management platform for retailers, distributors, wholesalers and businesses operating multiple warehouses.

The platform brings together:
- Organization and subscription management
- Authentication, users, roles and permissions
- Product catalog and inventory
- Warehouses and stock transfers
- Suppliers and procurement
- Sales orders and fulfillment
- Inventory intelligence
- Financial management
- Reports, analytics and dashboards
- Audit trails
The product vision is to help organizations reduce stock-related losses, improve fulfillment, and make better purchasing and financial decisions.

This is not a simple CRUD application. Important quality concerns include:
- Correct business rules and data integrity
- Tenant isolation
- Financial correctness
- Usability
- Testing and evidence
- Clear project delivery
3. User Roles — Use These Exact Nine Roles
The project brief suggests the following roles. Explain their likely scope in the flow, but do not invent a detailed permission matrix. Exact permissions and approval authority must be confirmed by the product team.
1. Super Admin — platform-level role. The brief explicitly gives this role a platform-wide dashboard for organization, subscription and usage analytics, and organization suspension/reactivation capability.
2. Organization Owner — organization-level owner. The brief requires an organization owner as part of onboarding but does not fully define every owner permission.
3. Organization Admin — organization-level administration. Exact permissions are not fully specified.
4. Inventory Manager — inventory and product operations are the natural workflow context; exact permissions must be confirmed.
5. Warehouse Manager — warehouse, receiving, dispatch and transfer workflow context; exact permissions must be confirmed.
6. Procurement Officer — supplier, purchase requisition, quotation and purchase-order workflow context; exact permissions must be confirmed.
7. Sales Manager — customer order, reservation and fulfillment workflow context; exact permissions must be confirmed.
8. Finance Officer — costing, valuation, COGS, gross profit and supplier payment tracking workflow context; exact permissions must be confirmed.
9. Viewer/Auditor — read/review workflow context. The brief names this role but does not define its exact read scope; mark it for confirmation.
Role and authorization rules
- Super Admin is platform-scoped.
- Organization users must be scoped to an organization/tenant.
- A user must be authenticated and have valid organization membership before accessing tenant data.
- Backend authorization must be enforced independently of frontend visibility.
- Tenant context must be validated and applied to every tenant-scoped query.
- A request from Tenant A for Tenant B’s resource must be denied without disclosing data.
- Role-based access control (RBAC), permission checks and custom role support where practical are required.
- Do not assume Owner/Admin approval is required for every Purchase Order, transfer, adjustment or other action. The brief mentions approval workflows in some places but does not define a universal approval policy.
4. Required User Flow Deliverables
Create these separate diagrams and supporting descriptions.
UF-01 — Overall Application Entry and Access Flow
Include:
- Visit StockPilot 360
- Sign up / login
- Email verification for first-time onboarding
- Password reset and logout as authentication paths
- Authentication success/failure
- Determine whether the user is Super Admin or an organization user
- For organization users, validate organization membership and account status
- Load role and permissions
- Enforce tenant context and backend authorization
- Open only permitted modules/actions
- Deny unauthorized access without exposing protected data
Important: The project brief requires authentication, email verification, password reset, session management, account status control, failed-login monitoring and user activity history. Include these in the authentication flow, but do not invent exact lockout thresholds or session durations.
UF-02 — Organization Onboarding Flow
Include:
- Organization onboarding wizard
- Organization name
- Owner
- Business type
- Initial organization settings
- Currency
- Timezone
- Date format
- Tax settings
- Default units
- Optional organization branding: logo, organization name and brand color
- Initial warehouse setup where applicable
- User/team invitation and role assignment as a proposed onboarding step only if clearly labelled as a UX suggestion; the brief does not explicitly require this exact sequence
- First product and opening stock setup as a proposed guided step only if clearly labelled
- Completion and entry to the organization dashboard
Do not make every suggested onboarding step mandatory if the brief does not say so.
UF-03 — Super Admin Platform Flow
Include:
- Platform-wide dashboard
- View organizations
- View subscription and usage analytics
- Manage subscription plans
- Organization suspension/reactivation
- View relevant audit history
The brief explicitly mentions platform-wide organization, subscription and usage analytics, plan comparison, trial lifecycle, usage limits, upgrade/downgrade and organization suspension/reactivation. Show these as separate paths where useful.
UF-04 — Organization User and Role Access Flow
Include:
- Organization user login
- Select/resolve organization context
- Validate membership and account status
- Load assigned role and permissions
- Display permitted navigation items
- User requests an action
- Backend checks permission and tenant scope
- Allow or deny
- Record critical administrative/user activity in audit history as required
Do not assign detailed module permissions to each role unless provided by the product owner.
UF-05 — Product and Inventory Management Flow
Include:
- View/search/filter/sort product catalog
- Create/edit product
- Category/subcategory
- SKU
- Product image/variants where applicable
- Barcode/QR identifier support
- Units of measure and conversion
- Product cost and selling price
- Batch/serial/expiry details where applicable
- Stock balance by warehouse
- Stock movement ledger
- Stock adjustment
- Distinguish stock states:
  - Available
  - Reserved
  - Damaged
  - Quarantined
  - In-transit
  - Expired
- CSV import/export where applicable
- Empty, loading, validation-error and confirmation states
Do not imply that all product fields are mandatory for every product type.
UF-06 — Purchase to Inventory Flow (Mandatory End-to-End Workflow)
Required source outcome: Purchase Order → partial/full GRN → stock and cost layer update.

Include:
- Purchase requisition
- Supplier selection/profile
- RFQ/quotation comparison where applicable
- Purchase Order creation
- Approval step only where configured/required; mark approval policy as a decision if undefined
- Send/issue PO to supplier
- Receive goods
- Record received quantities
- Create Goods Received Note (GRN)
- Partial receiving path
- Remaining quantity stays pending/open as appropriate; exact statuses need confirmation
- Update stock only for quantity actually received
- Update purchase/receipt cost layers
- Update FIFO/WAC valuation as applicable
- Supplier payment tracking / outstanding payable as a finance path
- Audit trail
Critical rule: Never add the full ordered quantity to stock when only part has been received.
UF-07 — Sales to Fulfillment Flow (Mandatory End-to-End Workflow)
Required source outcome: Sales Order → reservation → picking/dispatch → stock deduction.

Include:
- Create sales order
- Select customer
- Add products and quantities
- Check eligible available stock
- Reserve stock
- Prevent overselling and duplicate reservation
- If insufficient stock: show controlled outcome (backorder or rejection) according to documented policy; mark exact policy as a decision if undefined
- Picking/packing where feasible
- Dispatch
- Partial fulfillment path
- Remaining quantity/backorder handling
- Deduct stock according to the defined dispatch/fulfillment rule; exact timing must be confirmed if not specified
- Calculate COGS and gross profit
- Audit trail
Do not deduct the entire order quantity at order creation if the product policy says stock is reserved first and deducted at dispatch. If exact deduction timing is not settled, flag it as a decision.
UF-08 — Inter-Warehouse Transfer Flow (Mandatory End-to-End Workflow)
Required source outcome: Request → approval → dispatch → receipt and discrepancy handling.

Include:
- Create transfer request
- Select source and destination warehouses
- Select product and quantity
- Validate eligible source stock
- Approval step
- Dispatch
- Mark dispatched quantity as in-transit
- Destination receipt
- Partial receipt where applicable
- Compare dispatched and received quantities
- Record discrepancy
- Resolve discrepancy according to an approved process
- Update source/destination/in-transit balances consistently
- Audit trail
Do not assume the same user can approve their own transfer unless this is an explicit product decision.
UF-09 — Product Return Flow
Required source outcome: Return request → inspection → restock, quarantine or damage disposition.

Include:
- Return request
- Identify original sale/purchase where applicable
- Record returned product and quantity
- Inspect returned goods
- Decision:
  - Restock as available
  - Quarantine
  - Mark damaged
- Update stock state and financial impact as applicable
- Audit trail
Do not assume all returned items can be restocked.
UF-10 — Stock Reconciliation / Cycle Count Flow
Required source outcome: Physical count → variance → approval/adjustment → audit entry.

Include:
- Start physical count/cycle count
- Record counted quantity
- Compare with system quantity
- Calculate variance
- Review discrepancy
- Approval/adjustment according to policy
- Update stock balance
- Record reason and audit entry
Mark who can approve the adjustment as a decision if the permission matrix has not been finalized.
UF-11 — Smart Replenishment / Low-Stock Flow
Required source outcome: Low-stock signal → reorder suggestion → purchase action.

Include:
- Configure minimum/maximum stock thresholds per product/warehouse
- Monitor stock and demand signals
- Identify low-stock risk
- Generate reorder suggestion
- Show calculation inputs/assumptions
- Review suggestion
- Convert to purchase requisition or purchase order where permitted
Illustrative source formula:
Suggested Reorder Quantity = max(0, Maximum Stock − Available Stock)

A stronger implementation may consider reserved stock, pending purchase orders, lead time, average demand and safety stock. If these are used, state the assumptions. Do not label a simple threshold calculation as advanced demand forecasting.
UF-12 — Financial Reporting Flow
Include:
- Purchase receipts and cost layers
- FIFO valuation
- WAC calculation/recalculation after receipts
- Inventory issue / sale
- COGS calculation
- Gross profit calculation
- Inventory valuation
- Product-wise and warehouse-wise reports
- Supplier payable/payment history
- Purchase and sales return impact
- Report filters/date range
- Export CSV/PDF where feasible
- Report timestamp and filters
Use the project brief’s illustrative examples accurately:
- FIFO: receive 100 units at ৳100, then 100 units at ৳120. Issue 150 units. FIFO COGS = (100 × ৳100) + (50 × ৳120) = ৳16,000.
- WAC for the same receipts = (৳10,000 + ৳12,000) / 200 = ৳110 per unit.
Do not invent return, adjustment or rounding rules. Mark these for product/finance confirmation.
UF-13 — Subscription Lifecycle Flow
Include:
- Compare subscription plans
- Start trial
- Trial expiry reminders
- Trial-to-paid transition
- Upgrade/downgrade
- Effective date and limit handling
- Enforce plan limits for users, warehouses, products and other controlled resources
- Show clear limit message and upgrade path
- Do not invent payment gateway integration; it is out of scope unless time permits
UF-14 — Organization Lifecycle Flow
Include:
- Organization onboarding
- Active organization
- Suspension
- Access restrictions during suspension
- Reactivation
- Audit history for suspension/reactivation
UF-15 — Shared UX States and Error Paths
Show applicable states across major flows:
- Loading / skeleton
- Empty state with useful next action
- Validation error with field guidance
- Permission denied
- Tenant mismatch / resource not found without data leakage
- Confirmation before critical deletion, suspension or irreversible adjustment
- Success confirmation
- Network/server failure and recovery path where appropriate
- Search with no results
- Pagination/filter/sort behavior where relevant
5. Role-to-Workflow Mapping (Do Not Treat as a Final Permission Matrix)
Use this as a workflow participation guide, not as proof of exact permissions.
Role	Main workflow context	Important caution
Super Admin	Platform, organizations, subscriptions, usage analytics, suspension/reactivation	Platform-scoped; not the day-to-day operator of tenant stock
Organization Owner	Organization ownership, onboarding and organization-level oversight	Exact permissions and approval authority need confirmation
Organization Admin	Organization administration and user/role administration	Exact permissions need confirmation
Inventory Manager	Product catalog, stock balances, movements, stock alerts and reconciliation context	Adjustment/approval rights need confirmation
Warehouse Manager	Warehouse operations, receiving, dispatch, transfer and physical counts	Transfer/adjustment approval rights need confirmation
Procurement Officer	Suppliers, requisitions, RFQs, purchase orders, receiving coordination	PO approval and payment rights need confirmation
Sales Manager	Customer orders, stock reservation, fulfillment and returns coordination	Discount, cancellation and override rights need confirmation
Finance Officer	Costing, FIFO/WAC, COGS, gross profit, payables and financial reports	Payment execution and financial edit rights need confirmation
Viewer/Auditor	Read/review reports, transaction history and audit evidence	Exact visibility and export permissions need confirmation
A single business workflow can involve multiple roles. Do not force every workflow into a single-role journey.
6. Business Rules That Must Be Visible in the Flows
1. Tenant isolation: Organization users must not access another tenant’s data. Backend enforcement is mandatory.
2. Authorization: Check permissions on the backend for every protected action.
3. Stock integrity: Track available, reserved, damaged, quarantined, in-transit and expired quantities separately.
4. Partial purchase receiving: Only received quantity is added to stock.
5. Stock reservation: Prevent overselling and duplicate reservation, including concurrent requests.
6. Partial fulfillment: Track fulfilled and remaining quantities; support backorder management.
7. Expiry: Restrict dispatch of expired batches according to policy.
8. Transfer: Track dispatch, in-transit, receipt and discrepancies.
9. Financial correctness: FIFO and WAC must be explainable and testable.
10. Auditability: Critical inventory and administrative actions must create audit evidence.
11. Plan limits: Enforce relevant subscription limits.
12. Critical confirmations: Confirm before deletion, suspension or irreversible adjustment.
7. Required Output Structure
Produce the final user-flow package in this structure:
03_UI_UX/
└── 01_User_Flow/
    ├── README.md
    ├── 01_overall_application_flow.md
    ├── 02_authentication_and_access_flow.md
    ├── 03_organization_onboarding_flow.md
    ├── 04_super_admin_platform_flow.md
    ├── 05_role_based_access_flow.md
    ├── 06_product_inventory_flow.md
    ├── 07_purchase_to_inventory_flow.md
    ├── 08_sales_to_fulfillment_flow.md
    ├── 09_warehouse_transfer_flow.md
    ├── 10_product_return_flow.md
    ├── 11_stock_reconciliation_flow.md
    ├── 12_smart_replenishment_flow.md
    ├── 13_financial_reporting_flow.md
    ├── 14_subscription_lifecycle_flow.md
    ├── 15_organization_lifecycle_flow.md
    └── 16_open_questions_and_assumptions.md
Each individual flow document must contain:
# Flow ID — Flow Name
## Purpose
## Actors / Roles
## Preconditions
## Main Flow
## Alternate and Exception Flows
## Business Rules
## Postconditions
## Related Modules
## Open Questions / Decisions Required
## Mermaid Diagram
The README should contain:
- Scope of the flow package
- Diagram index
- Legend for node types
- Explanation of confirmed vs proposed vs unresolved details
- Link/reference to the project brief
8. Mermaid Diagram Conventions
Use:
- Rounded nodes for Start/End
- Rectangles for user/system actions
- Diamonds for decisions
- Clearly labelled Yes/No branches
- Separate subgraphs only when they improve readability
- Consistent role labels
Example style:
```mermaid
flowchart TD
    A([Start]) --> B[User submits a purchase order]
    B --> C[System validates organization and permission]
    C --> D{Authorized?}
    D -->|No| E[Show access denied]
    D -->|Yes| F[Validate purchase order]
    F --> G{Valid?}
    G -->|No| H[Show validation errors]
    G -->|Yes| I[Save purchase order]
    I --> J[Write audit event]
    J --> K([End])
```
This is a syntax example only. Do not copy its invented purchase-order policy as a confirmed requirement.
9. Open Decisions the Agent Must Surface
At minimum, list these questions in 16_open_questions_and_assumptions.md:
1. Can one user belong to multiple organizations?
2. Can one user have multiple roles within the same organization?
3. Who can invite, deactivate and reactivate organization users?
4. What exact permissions belong to Owner and Organization Admin?
5. Which purchase orders require approval, and who approves them?
6. Who approves stock adjustments and cycle-count variances?
7. Who approves inter-warehouse transfers?
8. Can the requester approve their own transfer or adjustment?
9. At what exact point is stock deducted: dispatch, delivery confirmation, or another event?
10. What is the policy when stock is insufficient: backorder, partial order, rejection, or configurable choice?
11. How are reservation expiry and cancellation handled?
12. What are the exact status names and allowed status transitions for PO, GRN, sales order and transfer?
13. Which role can record supplier payments, and which role can approve them?
14. What can Viewer/Auditor view and export?
15. What are the return inspection and financial reversal rules?
16. How are FIFO/WAC returns, adjustments and rounding handled?
17. What data remains visible when an organization is suspended?
18. What happens to existing resources when a plan is downgraded below current usage?
19. Are subscription payments manual or integrated? Payment gateway is out of scope unless time permits.
20. What audit fields and retention period are required?
10. Quality Checklist Before Finalizing
The AI agent must check all items before presenting the output:
- [ ] All nine suggested roles are represented accurately.
- [ ] Super Admin is clearly separated from organization-level users.
- [ ] No unsupported parent-child hierarchy is imposed on roles.
- [ ] Organization membership and tenant context are checked before tenant data access.
- [ ] Backend permission checks are included.
- [ ] All ten mandatory end-to-end workflows from the project brief are represented:
  1. Purchase to inventory
  2. Sales to fulfillment
  3. Inter-warehouse transfer
  4. Product return
  5. Stock reconciliation
  6. Smart replenishment
  7. Financial reporting
  8. User approval
  9. Subscription lifecycle
  10. Organization lifecycle
- [ ] Partial receiving and partial fulfillment are shown.
- [ ] Stock states are not incorrectly merged.
- [ ] FIFO and WAC are shown as separate costing methods.
- [ ] Critical actions create audit history.
- [ ] Error, empty, loading and confirmation states are addressed.
- [ ] Unspecified policies are listed as open decisions, not invented.
- [ ] Mermaid diagrams are syntactically valid.
- [ ] MVP-critical flows are distinguished from planned/prototype-only capabilities.
- [ ] The output is consistent with the five-day delivery scope.
11. Final Instruction
Create a coherent, reviewable and source-grounded user-flow package. Prioritize correctness over diagram quantity or visual complexity. If a requirement is unclear, expose the question instead of guessing. The result must be suitable for product-owner review, UI/UX design, development planning and QA test-case creation.