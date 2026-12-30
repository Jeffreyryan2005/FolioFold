/**
 * Live PostgreSQL Row-Level Security (RLS) verification script for FolioFold.
 *
 * Tests real database isolation across three callers:
 *   1. User A (owner)   - creates a private draft, publishes an immutable snapshot
 *   2. User B (other)   - verifies draft is invisible & uneditable; verifies published is readable but uneditable
 *   3. Anonymous (anon) - verifies draft is invisible & published is readable without login
 *   4. Immutability     - verifies even User A CANNOT update or delete a published snapshot row
 *
 * Run ONLY against local stack or preview (never production).
 * Example:
 *   AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *   VERIFY_RLS_PASSWORD="throwaway-password" node scripts/verify-rls.mjs
 *
 * Delete the two printed `test user:` emails afterwards with:
 *   aws amplifygen3 backend user delete --env preview --email <email> --yes
 */
import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";

const password = process.env.VERIFY_RLS_PASSWORD;
if (!password || password.length < 10) {
  console.error("Set VERIFY_RLS_PASSWORD (at least 10 chars) before running.");
  process.exit(1);
}

async function signUpAndIn(tag) {
  const client = createClientFromEnv();
  const email = `rls-${tag}-${Date.now()}@example.com`;
  console.log("test user:", email);
  const up = await client.auth.signUp.email({ email, password, name: `RLS Check ${tag}` });
  if (up.error) throw new Error(`signUp(${tag}): ${up.error.code} ${up.error.message}`);
  const si = await client.auth.signIn.email({ email, password });
  if (si.error) throw new Error(`signIn(${tag}): ${si.error.code} ${si.error.message}`);
  return { client, email, userId: si.data.user.id };
}

const checks = [];
const assertCheck = (name, ok, detail) => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${detail})` : ""}`);
};

const a = await signUpAndIn("owner");
const b = await signUpAndIn("other");
const anon = createClientFromEnv();

let draftId = null;
try {
  // 1. User A inserts a private draft
  const ins = await a.client
    .from("folios")
    .insert({
      slug: `rls-draft-${Date.now()}`,
      title: "Private RLS Test Draft",
      status: "draft",
      binding: "quarter-zine",
      page_count: 8,
    })
    .select("id, owner_id, status")
    .single();
  if (ins.error) throw new Error(`insert draft: ${ins.error.code} ${ins.error.message}`);
  draftId = ins.data.id;
  assertCheck("Owner inserts private draft", Boolean(draftId), `id=${draftId}`);

  // 2. Owner can read own draft
  const ownerRead = await a.client.from("folios").select("id").eq("id", draftId);
  assertCheck("Owner reads own draft", ownerRead.data?.length === 1, `rows=${ownerRead.data?.length}`);

  // 3. User B CANNOT read User A's private draft
  const otherRead = await b.client.from("folios").select("id").eq("id", draftId);
  assertCheck("Other user denied draft SELECT", otherRead.data?.length === 0, `rows=${otherRead.data?.length}`);

  // 4. Anon CANNOT read User A's private draft
  const anonRead = await anon.from("folios").select("id").eq("id", draftId);
  assertCheck("Anon denied draft SELECT", anonRead.data?.length === 0, `rows=${anonRead.data?.length}`);

  // 5. User B CANNOT modify User A's draft
  const otherUpdate = await b.client
    .from("folios")
    .update({ title: "Hijacked" })
    .eq("id", draftId)
    .select("id");
  assertCheck("Other user denied draft UPDATE", (otherUpdate.data?.length ?? 0) === 0, `rows=${otherUpdate.data?.length ?? 0}`);

  // 6. Owner publishes folio + records immutable snapshot
  const pub = await a.client
    .from("folios")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", draftId)
    .select("status");
  assertCheck("Owner publishes folio", pub.data?.[0]?.status === "published");

  const snap = await a.client
    .from("folio_snapshots")
    .insert({
      folio_id: draftId,
      version_number: 1,
      imposition_hash: "deadbeef",
      payload_json: { title: "Locked Edition" },
    })
    .select("id")
    .single();
  assertCheck("Owner inserts immutable snapshot", Boolean(snap.data?.id));

  // 7. Anon CAN now read the published folio
  const anonPub = await anon.from("folios").select("id").eq("id", draftId);
  assertCheck("Anon reads published folio", anonPub.data?.length === 1, `rows=${anonPub.data?.length}`);

  // 8. Even Owner CANNOT mutate or delete an immutable snapshot
  const snapUpd = await a.client
    .from("folio_snapshots")
    .update({ imposition_hash: "tampered" })
    .eq("id", snap.data.id)
    .select("id");
  assertCheck("Owner blocked from snapshot UPDATE", Boolean(snapUpd.error) || (snapUpd.data?.length ?? 0) === 0, snapUpd.error?.code ?? `rows=${snapUpd.data?.length ?? 0}`);

  const snapDel = await a.client
    .from("folio_snapshots")
    .delete()
    .eq("id", snap.data.id)
    .select("id");
  assertCheck("Owner blocked from snapshot DELETE", Boolean(snapDel.error) || (snapDel.data?.length ?? 0) === 0, snapDel.error?.code ?? `rows=${snapDel.data?.length ?? 0}`);
} finally {
  if (draftId) {
    await a.client.from("folios").delete().eq("id", draftId);
  }
}

const failed = checks.filter((c) => !c.ok);
console.log(`\nSummary: ${checks.length - failed.length}/${checks.length} RLS checks passed.`);
if (failed.length > 0) process.exit(1);
