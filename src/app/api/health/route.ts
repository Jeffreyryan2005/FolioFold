import { NextResponse } from "next/server";

/**
 * Lightweight health endpoint used for Amplify Gen 3 liveness checks
 * and scheduled keep-alive pings so the Basic plan backend stays active
 * through the February 12, 2027 judging window.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "foliofold",
    platform: "aws-amplify-gen3",
    timestamp: new Date().toISOString(),
  });
}
