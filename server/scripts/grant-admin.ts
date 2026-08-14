import "dotenv/config";
import pg from "pg";

const email = process.argv[2]?.trim().toLowerCase();
const role = (process.argv[3] || "owner").toLowerCase();
if (!email || !email.includes("@")) throw new Error("Usage: npm run admin:grant -- owner@example.com [owner|administrator|support|analyst|billing]");
if (!["owner", "administrator", "support", "analyst", "billing"].includes(role)) throw new Error("Invalid admin role.");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined });
try {
  const profile = await pool.query<{ id: string }>(`select id from profiles where lower(email::text)=$1`, [email]);
  if (!profile.rows[0]) throw new Error("No NexBoard profile exists for that email. The owner must sign in and enable MFA first.");
  await pool.query(
    `insert into admin_roles(user_id,role,mfa_required,granted_by) values($1,$2,true,$1)
     on conflict(user_id,role) do update set revoked_at=null,mfa_required=true,granted_at=now()`, [profile.rows[0].id, role],
  );
  console.log(`Granted ${role} to ${email}. MFA (AAL2) is required by the admin API.`);
} finally {
  await pool.end();
}
