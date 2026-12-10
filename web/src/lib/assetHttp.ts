import { NextResponse } from "next/server";

export function assetApiError(err: unknown, fallback: string) {
  console.error(err);
  const message = err instanceof Error ? err.message : fallback;
  const friendly =
    /required|must be|too long|already|Pick |Confirm the|Missing asset|should be|Add the|can’t|can't/.test(
      message
    );
  if (/not found/i.test(message)) {
    return NextResponse.json({ error: message }, { status: 404 });
  }
  if (friendly) return NextResponse.json({ error: message }, { status: 400 });
  return NextResponse.json({ error: fallback }, { status: 500 });
}
