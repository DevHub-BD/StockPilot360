-- CreateEnum
DO $$
BEGIN
    CREATE TYPE "rbac_role_scope" AS ENUM ('PLATFORM', 'TENANT');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- CreateEnum
DO $$
BEGIN
    CREATE TYPE "rbac_role_type" AS ENUM ('SYSTEM', 'CUSTOM');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "rbac_role" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "organisation_id" TEXT,
    "name" TEXT NOT NULL,
    "type" "rbac_role_type" NOT NULL,
    "scope" "rbac_role_scope" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rbac_role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "permission" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "role_permission" (
    "role_id" TEXT NOT NULL,
    "role_scope" "rbac_role_scope" NOT NULL,
    "permission_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "user_role" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "role_scope" "rbac_role_scope" NOT NULL,
    "organisation_id" TEXT,
    "assigned_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_role_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "rbac_role_code_key" ON "rbac_role"("code");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "rbac_role_organisation_id_scope_idx" ON "rbac_role"("organisation_id", "scope");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "rbac_role_organisation_id_name_key" ON "rbac_role"("organisation_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "rbac_role_id_scope_key" ON "rbac_role"("id", "scope");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "permission_key_key" ON "permission"("key");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "permission_module_idx" ON "permission"("module");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "role_permission_permission_id_idx" ON "role_permission"("permission_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "user_role_organisation_id_role_id_idx" ON "user_role"("organisation_id", "role_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "user_role_assigned_by_user_id_idx" ON "user_role"("assigned_by_user_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "user_role_user_id_key" ON "user_role"("user_id");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rbac_role_organisation_id_fkey' AND conrelid = 'public.rbac_role'::regclass) THEN
        ALTER TABLE "rbac_role" ADD CONSTRAINT "rbac_role_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'role_permission_role_id_role_scope_fkey' AND conrelid = 'public.role_permission'::regclass) THEN
        ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_role_id_role_scope_fkey" FOREIGN KEY ("role_id", "role_scope") REFERENCES "rbac_role"("id", "scope") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'role_permission_permission_id_fkey' AND conrelid = 'public.role_permission'::regclass) THEN
        ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_role_user_id_fkey' AND conrelid = 'public.user_role'::regclass) THEN
        ALTER TABLE "user_role" ADD CONSTRAINT "user_role_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_role_role_id_role_scope_fkey' AND conrelid = 'public.user_role'::regclass) THEN
        ALTER TABLE "user_role" ADD CONSTRAINT "user_role_role_id_role_scope_fkey" FOREIGN KEY ("role_id", "role_scope") REFERENCES "rbac_role"("id", "scope") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_role_organisation_id_user_id_fkey' AND conrelid = 'public.user_role'::regclass) THEN
        ALTER TABLE "user_role" ADD CONSTRAINT "user_role_organisation_id_user_id_fkey" FOREIGN KEY ("organisation_id", "user_id") REFERENCES "organization_membership"("organizationId", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_role_assigned_by_user_id_fkey' AND conrelid = 'public.user_role'::regclass) THEN
        ALTER TABLE "user_role" ADD CONSTRAINT "user_role_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- Enforce role definition and assignment scope invariants in the database.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rbac_role_scope_type_check' AND conrelid = 'public.rbac_role'::regclass) THEN
        ALTER TABLE "rbac_role"
        ADD CONSTRAINT "rbac_role_scope_type_check"
        CHECK (
            ("type" = 'SYSTEM' AND "organisation_id" IS NULL)
            OR ("type" = 'CUSTOM' AND "scope" = 'TENANT' AND "organisation_id" IS NOT NULL)
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_role_organisation_scope_check' AND conrelid = 'public.user_role'::regclass) THEN
        ALTER TABLE "user_role"
        ADD CONSTRAINT "user_role_organisation_scope_check"
        CHECK (
            ("role_scope" = 'PLATFORM' AND "organisation_id" IS NULL)
            OR ("role_scope" = 'TENANT' AND "organisation_id" IS NOT NULL)
        );
    END IF;
END $$;

CREATE OR REPLACE FUNCTION "enforce_rbac_permission_scope"() RETURNS TRIGGER AS $$
DECLARE
    permission_key TEXT;
BEGIN
    SELECT "key" INTO permission_key
    FROM "permission"
    WHERE "id" = NEW."permission_id";

    IF NEW."role_scope" = 'TENANT'
       AND (permission_key = 'organisation:suspend' OR permission_key LIKE 'platform:%') THEN
        RAISE EXCEPTION 'Platform permission cannot be assigned to a tenant role';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "role_permission_scope_guard" ON "role_permission";
CREATE TRIGGER "role_permission_scope_guard"
BEFORE INSERT OR UPDATE ON "role_permission"
FOR EACH ROW EXECUTE FUNCTION "enforce_rbac_permission_scope"();

-- Fixed role definitions and permission catalog are specification data.
INSERT INTO "rbac_role" ("id", "code", "name", "type", "scope", "updated_at") VALUES
    ('system-role-SA', 'SA', 'Super Admin', 'SYSTEM', 'PLATFORM', CURRENT_TIMESTAMP),
    ('system-role-OW', 'OW', 'Owner', 'SYSTEM', 'TENANT', CURRENT_TIMESTAMP),
    ('system-role-OA', 'OA', 'Org Admin', 'SYSTEM', 'TENANT', CURRENT_TIMESTAMP),
    ('system-role-IM', 'IM', 'Inventory Manager', 'SYSTEM', 'TENANT', CURRENT_TIMESTAMP),
    ('system-role-WM', 'WM', 'Warehouse Manager', 'SYSTEM', 'TENANT', CURRENT_TIMESTAMP),
    ('system-role-PO', 'PO', 'Procurement Officer', 'SYSTEM', 'TENANT', CURRENT_TIMESTAMP),
    ('system-role-SM', 'SM', 'Sales Manager', 'SYSTEM', 'TENANT', CURRENT_TIMESTAMP),
    ('system-role-FO', 'FO', 'Finance Officer', 'SYSTEM', 'TENANT', CURRENT_TIMESTAMP),
    ('system-role-VW', 'VW', 'Viewer / Auditor', 'SYSTEM', 'TENANT', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "permission" ("id", "key", "module", "description") VALUES
    ('organisation:read', 'organisation:read', 'Organisation', 'organisation:read'),
    ('organisation:update', 'organisation:update', 'Organisation', 'organisation:update'),
    ('organisation:suspend', 'organisation:suspend', 'Organisation', 'organisation:suspend'),
    ('settings:update', 'settings:update', 'Settings & Plan', 'settings:update'),
    ('subscription:view', 'subscription:view', 'Settings & Plan', 'subscription:view'),
    ('subscription:manage', 'subscription:manage', 'Settings & Plan', 'subscription:manage'),
    ('user:read', 'user:read', 'Users & Roles', 'user:read'),
    ('user:create', 'user:create', 'Users & Roles', 'user:create'),
    ('user:update', 'user:update', 'Users & Roles', 'user:update'),
    ('user:disable', 'user:disable', 'Users & Roles', 'user:disable'),
    ('role:manage', 'role:manage', 'Users & Roles', 'role:manage'),
    ('product:read', 'product:read', 'Product', 'product:read'),
    ('product:create', 'product:create', 'Product', 'product:create'),
    ('product:update', 'product:update', 'Product', 'product:update'),
    ('product:delete', 'product:delete', 'Product', 'product:delete'),
    ('product:import', 'product:import', 'Product', 'product:import'),
    ('product:export', 'product:export', 'Product', 'product:export'),
    ('stock:read', 'stock:read', 'Stock', 'stock:read'),
    ('stock:adjust', 'stock:adjust', 'Stock', 'stock:adjust'),
    ('stock:count', 'stock:count', 'Stock', 'stock:count'),
    ('stock:approve_adjustment', 'stock:approve_adjustment', 'Stock', 'stock:approve_adjustment'),
    ('warehouse:read', 'warehouse:read', 'Godown & Transfer', 'warehouse:read'),
    ('warehouse:manage', 'warehouse:manage', 'Godown & Transfer', 'warehouse:manage'),
    ('transfer:create', 'transfer:create', 'Godown & Transfer', 'transfer:create'),
    ('transfer:approve', 'transfer:approve', 'Godown & Transfer', 'transfer:approve'),
    ('transfer:dispatch', 'transfer:dispatch', 'Godown & Transfer', 'transfer:dispatch'),
    ('transfer:receive', 'transfer:receive', 'Godown & Transfer', 'transfer:receive'),
    ('supplier:read', 'supplier:read', 'Purchase', 'supplier:read'),
    ('supplier:manage', 'supplier:manage', 'Purchase', 'supplier:manage'),
    ('purchase_order:create', 'purchase_order:create', 'Purchase', 'purchase_order:create'),
    ('purchase_order:approve', 'purchase_order:approve', 'Purchase', 'purchase_order:approve'),
    ('grn:create', 'grn:create', 'Purchase', 'grn:create'),
    ('supplier_payment:create', 'supplier_payment:create', 'Purchase', 'supplier_payment:create'),
    ('sales_order:read', 'sales_order:read', 'Sales', 'sales_order:read'),
    ('sales_order:create', 'sales_order:create', 'Sales', 'sales_order:create'),
    ('sales_order:update', 'sales_order:update', 'Sales', 'sales_order:update'),
    ('reservation:manage', 'reservation:manage', 'Sales', 'reservation:manage'),
    ('dispatch:create', 'dispatch:create', 'Sales', 'dispatch:create'),
    ('return:create', 'return:create', 'Return', 'return:create'),
    ('return:inspect', 'return:inspect', 'Return', 'return:inspect'),
    ('finance:read', 'finance:read', 'Finance', 'finance:read'),
    ('finance:export', 'finance:export', 'Finance', 'finance:export'),
    ('valuation:read', 'valuation:read', 'Finance', 'valuation:read'),
    ('payable:read', 'payable:read', 'Finance', 'payable:read'),
    ('report:read', 'report:read', 'Reports', 'report:read'),
    ('report:export', 'report:export', 'Reports', 'report:export'),
    ('audit:read', 'audit:read', 'Reports', 'audit:read'),
    ('platform:organisation_read', 'platform:organisation_read', 'Platform', 'platform:organisation_read'),
    ('platform:suspend', 'platform:suspend', 'Platform', 'platform:suspend'),
    ('platform:plan_manage', 'platform:plan_manage', 'Platform', 'platform:plan_manage'),
    ('platform:analytics_read', 'platform:analytics_read', 'Platform', 'platform:analytics_read')
ON CONFLICT ("id") DO NOTHING;

-- Chapter 7 gives OW every tenant permission; D-19 keeps transfer:dispatch unresolved.
INSERT INTO "role_permission" ("role_id", "role_scope", "permission_id")
SELECT 'system-role-OW', 'TENANT', "id"
FROM "permission"
WHERE "key" IN (
    'organisation:read',
    'organisation:update',
    'settings:update',
    'subscription:view',
    'subscription:manage',
    'user:read',
    'user:create',
    'user:update',
    'user:disable',
    'role:manage',
    'product:read',
    'product:create',
    'product:update',
    'product:delete',
    'product:import',
    'product:export',
    'stock:read',
    'stock:adjust',
    'stock:count',
    'stock:approve_adjustment',
    'warehouse:read',
    'warehouse:manage',
    'transfer:create',
    'transfer:approve',
    'transfer:receive',
    'supplier:read',
    'supplier:manage',
    'purchase_order:create',
    'purchase_order:approve',
    'grn:create',
    'supplier_payment:create',
    'sales_order:read',
    'sales_order:create',
    'sales_order:update',
    'reservation:manage',
    'dispatch:create',
    'return:create',
    'return:inspect',
    'finance:read',
    'finance:export',
    'valuation:read',
    'payable:read',
    'report:read',
    'report:export',
    'audit:read'
)
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

-- Chapter 9 explicitly maps the SA suspension endpoint to organisation:suspend.
INSERT INTO "role_permission" ("role_id", "role_scope", "permission_id")
VALUES ('system-role-SA', 'PLATFORM', 'organisation:suspend')
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
