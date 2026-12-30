DO $$
BEGIN
    CREATE TYPE "organization_type" AS ENUM (
        'RETAIL',
        'WHOLESALE',
        'DISTRIBUTION',
        'MANUFACTURING',
        'OTHER'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "organization_type" NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "organization_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "organization_ownerId_fkey"
        FOREIGN KEY ("ownerId") REFERENCES "user"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "organization"
    ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'ACTIVE';

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'public'
          AND t.typname = 'organization_role'
          AND t.typtype = 'e'
    ) THEN
        ALTER TYPE "organization_role" RENAME TO "legacy_organization_role";
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "organization_role" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "permissions" TEXT[] NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "organization_role_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "organization_role_organizationId_fkey"
        FOREIGN KEY ("organizationId") REFERENCES "organization"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "audit_log" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "permissionKey" TEXT,
    "result" TEXT NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_log_organizationId_fkey"
        FOREIGN KEY ("organizationId") REFERENCES "organization"("id")
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "audit_log_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "user"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "user"
    ADD COLUMN IF NOT EXISTS "role" TEXT NOT NULL DEFAULT 'VIEWER',
    ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS "organizationId" TEXT;

UPDATE "user" AS u
SET "organizationId" = o.id,
    role = 'OWNER'
FROM "organization" AS o
WHERE o."ownerId" = u.id
  AND u."organizationId" IS NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'user_organizationId_fkey'
    ) THEN
        ALTER TABLE "user"
            ADD CONSTRAINT "user_organizationId_fkey"
            FOREIGN KEY ("organizationId") REFERENCES "organization"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "organization_slug_key" ON "organization"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "organization_ownerId_key" ON "organization"("ownerId");
CREATE INDEX IF NOT EXISTS "organization_ownerId_idx" ON "organization"("ownerId");
CREATE UNIQUE INDEX IF NOT EXISTS "organization_role_organizationId_name_key" ON "organization_role"("organizationId", "name");
CREATE INDEX IF NOT EXISTS "organization_role_organizationId_idx" ON "organization_role"("organizationId");
CREATE INDEX IF NOT EXISTS "user_organizationId_idx" ON "user"("organizationId");
CREATE INDEX IF NOT EXISTS "audit_log_organizationId_createdAt_idx" ON "audit_log"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "audit_log_userId_createdAt_idx" ON "audit_log"("userId", "createdAt");
