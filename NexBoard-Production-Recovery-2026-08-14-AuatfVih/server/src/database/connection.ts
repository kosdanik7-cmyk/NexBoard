export function postgresConnectionString(raw: string, production: boolean) {
  if (!production) return raw;
  const parsed = new URL(raw);
  // The Supabase/Vercel URL includes sslmode=require. node-postgres treats
  // that query option as stronger than the explicit TLS options and rejects
  // Supabase's managed certificate chain. Removing only the mode keeps TLS
  // enabled through the Pool ssl configuration below.
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("sslrootcert");
  return parsed.toString();
}
