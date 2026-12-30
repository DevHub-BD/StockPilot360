import "dotenv/config";
import { Client } from "pg";

async function inspect() {
  const connectionString =
    process.env.DIRECT_URL || process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("Database URL is not configured.");
  }

  const client = new Client({ connectionString });

  await client.connect();

  try {
    const columns = await client.query(`
      SELECT table_name, column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN ('organization', 'organization_role', 'audit_log', 'user')
      ORDER BY table_name, ordinal_position
    `);

    console.log("Current relevant table columns:");

    for (const column of columns.rows) {
      console.log(
        `${column.table_name}.${column.column_name} ${column.data_type} nullable=${column.is_nullable}`
      );
    }

    const organizationDetails = await client.query(`
      SELECT column_name, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'organization'
      ORDER BY ordinal_position
    `);

    console.log("Organization column types:");

    for (const column of organizationDetails.rows) {
      console.log(`${column.column_name} ${column.udt_name}`);
    }

    const constraints = await client.query(`
      SELECT conname, contype
      FROM pg_constraint
      WHERE conrelid = 'public.organization'::regclass
      ORDER BY conname
    `);

    console.log("Organization constraints:");

    for (const constraint of constraints.rows) {
      console.log(`${constraint.conname} type=${constraint.contype}`);
    }

    const indexes = await client.query(`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN ('organization', 'user')
      ORDER BY tablename, indexname
    `);

    console.log("Relevant indexes:");

    for (const index of indexes.rows) {
      console.log(`${index.indexname}: ${index.indexdef}`);
    }

    const enumValues = await client.query(`
      SELECT t.typname, e.enumlabel
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
      WHERE t.typname = 'organization_type'
      ORDER BY e.enumsortorder
    `);

    console.log("Organization type enum values:");

    for (const value of enumValues.rows) {
      console.log(`${value.typname}.${value.enumlabel}`);
    }

    const migrations = await client.query(`
      SELECT migration_name, finished_at IS NOT NULL AS finished,
             rolled_back_at IS NOT NULL AS rolled_back
      FROM _prisma_migrations
      ORDER BY started_at
    `);

    console.log("Migration state:");

    for (const migration of migrations.rows) {
      console.log(
        `${migration.migration_name} finished=${migration.finished} rolled_back=${migration.rolled_back}`
      );
    }
  } finally {
    await client.end();
  }
}

inspect().catch((error) => {
  console.error("Could not inspect migration state:", error.message);
  process.exitCode = 1;
});