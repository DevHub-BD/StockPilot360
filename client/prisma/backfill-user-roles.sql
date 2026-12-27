-- D-14 backfill preparation only. Do not run until the RBAC migration is
-- applied to an explicitly authorized database. Run once without -v apply=1
-- to review diagnostics; only rerun with -v apply=1 after review. Use
-- psql -v ON_ERROR_STOP=1 so any conflict aborts the whole operation.
--
-- Maps each existing OrganizationMembership.role to the matching active
-- system tenant role. It never updates or deletes existing assignments.

DO $$
BEGIN
    IF to_regclass('public.organization') IS NULL
       OR to_regclass('public.organization_membership') IS NULL
       OR to_regclass('public.rbac_role') IS NULL
       OR to_regclass('public.user_role') IS NULL THEN
        RAISE EXCEPTION 'Required organization/RBAC tables are missing; apply the approved RBAC migration first';
    END IF;
END;
$$;

-- Review these result sets before running the guarded insert.
SELECT "organizationId", "userId", count(*) AS duplicate_count
FROM "organization_membership"
GROUP BY "organizationId", "userId"
HAVING count(*) > 1;

SELECT "userId", count(*) AS membership_count
FROM "organization_membership"
GROUP BY "userId"
HAVING count(*) > 1;

SELECT o."id" AS organization_id,
       o."ownerId" AS owner_user_id,
       m."role" AS membership_role
FROM "organization" o
LEFT JOIN "organization_membership" m
  ON m."organizationId" = o."id"
 AND m."userId" = o."ownerId"
WHERE m."id" IS NULL
   OR m."role" IS DISTINCT FROM 'OW'
UNION ALL
SELECT m."organizationId",
       m."userId",
       m."role"
FROM "organization_membership" m
JOIN "organization" o ON o."id" = m."organizationId"
WHERE m."role" = 'OW'
  AND o."ownerId" <> m."userId";

SELECT m."role" AS membership_role, count(*) AS unmappable_count
FROM "organization_membership" m
LEFT JOIN "rbac_role" r
  ON r."code" = m."role"
 AND r."type" = 'SYSTEM'
 AND r."scope" = 'TENANT'
 AND r."organisation_id" IS NULL
 AND r."is_active" = true
WHERE r."id" IS NULL
GROUP BY m."role";

SELECT m."organizationId" AS organization_id,
       m."userId" AS user_id,
       m."role" AS membership_role,
       r."id" AS expected_role_id
FROM "organization_membership" m
JOIN "rbac_role" r
  ON r."code" = m."role"
 AND r."type" = 'SYSTEM'
 AND r."scope" = 'TENANT'
 AND r."organisation_id" IS NULL
 AND r."is_active" = true
LEFT JOIN "user_role" existing ON existing."user_id" = m."userId"
WHERE existing."user_id" IS NULL;

SELECT ur."user_id", count(*) AS assignment_count
FROM "user_role" ur
GROUP BY ur."user_id"
HAVING count(*) > 1;

SELECT ur."user_id",
       ur."organisation_id" AS existing_organization_id,
       m."organizationId" AS membership_organization_id,
       ur."role_id" AS existing_role_id,
       r."id" AS expected_role_id
FROM "user_role" ur
JOIN "organization_membership" m ON m."userId" = ur."user_id"
LEFT JOIN "rbac_role" r
  ON r."code" = m."role"
 AND r."type" = 'SYSTEM'
 AND r."scope" = 'TENANT'
 AND r."organisation_id" IS NULL
 AND r."is_active" = true
WHERE r."id" IS NULL
   OR ur."role_id" IS DISTINCT FROM r."id"
   OR ur."role_scope" IS DISTINCT FROM 'TENANT'
   OR ur."organisation_id" IS DISTINCT FROM m."organizationId";

\if :{?apply}
\else
\echo 'Preflight only; review the diagnostics, then rerun with -v apply=1 to insert missing assignments.'
\quit
\endif
\if :apply
\else
\echo 'Preflight only; rerun with -v apply=1 to insert missing assignments.'
\quit
\endif

BEGIN ISOLATION LEVEL SERIALIZABLE;

LOCK TABLE "organization",
           "organization_membership",
           "rbac_role",
           "user_role"
IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "organization_membership"
        GROUP BY "organizationId", "userId"
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Duplicate organization membership rows detected';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "organization_membership"
        GROUP BY "userId"
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'A user has multiple memberships; UserRole supports one assignment per user';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "organization" o
        LEFT JOIN "organization_membership" m
          ON m."organizationId" = o."id"
         AND m."userId" = o."ownerId"
        WHERE m."id" IS NULL
           OR m."role" IS DISTINCT FROM 'OW'
    ) OR EXISTS (
        SELECT 1
        FROM "organization_membership" m
        JOIN "organization" o ON o."id" = m."organizationId"
        WHERE m."role" = 'OW'
          AND o."ownerId" <> m."userId"
    ) THEN
        RAISE EXCEPTION 'Organization owner and OW membership assignments conflict';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "organization_membership" m
        LEFT JOIN "rbac_role" r
          ON r."code" = m."role"
         AND r."type" = 'SYSTEM'
         AND r."scope" = 'TENANT'
         AND r."organisation_id" IS NULL
         AND r."is_active" = true
        WHERE r."id" IS NULL
    ) THEN
        RAISE EXCEPTION 'A membership role has no active fixed tenant role mapping';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "user_role"
        GROUP BY "user_id"
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Duplicate UserRole rows detected';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "user_role" ur
        JOIN "organization_membership" m ON m."userId" = ur."user_id"
        LEFT JOIN "rbac_role" r
          ON r."code" = m."role"
         AND r."type" = 'SYSTEM'
         AND r."scope" = 'TENANT'
         AND r."organisation_id" IS NULL
         AND r."is_active" = true
        WHERE r."id" IS NULL
           OR ur."role_id" IS DISTINCT FROM r."id"
           OR ur."role_scope" IS DISTINCT FROM 'TENANT'
           OR ur."organisation_id" IS DISTINCT FROM m."organizationId"
    ) THEN
        RAISE EXCEPTION 'An existing UserRole conflicts with its membership; no assignment was changed';
    END IF;
END;
$$;

INSERT INTO "user_role" (
    "id",
    "user_id",
    "role_id",
    "role_scope",
    "organisation_id",
    "assigned_by_user_id"
)
SELECT gen_random_uuid()::text,
       m."userId",
       r."id",
       'TENANT',
       m."organizationId",
       NULL
FROM "organization_membership" m
JOIN "rbac_role" r
  ON r."code" = m."role"
 AND r."type" = 'SYSTEM'
 AND r."scope" = 'TENANT'
 AND r."organisation_id" IS NULL
 AND r."is_active" = true
WHERE NOT EXISTS (
    SELECT 1
    FROM "user_role" existing
    WHERE existing."user_id" = m."userId"
);

COMMIT;
