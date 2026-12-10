import { NextResponse } from "next/server";
import { apiRequireModule } from "@/lib/requireAccess";
import { assetApiError } from "@/lib/assetHttp";
import { addAssetNote, recordAssetService } from "@/lib/assetsDb";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: RouteContext) {
  const { session, error } = await apiRequireModule("assets");
  if (error || !session?.user?.email) {
    return error || NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const actor = session.user.email.toLowerCase();
  try {
    const body = await req.json();
    const kind = String(body.kind || "");
    if (kind === "note") {
      await addAssetNote(id, String(body.note || ""), actor);
      return NextResponse.json({ ok: true });
    }
    if (kind === "service") {
      const asset = await recordAssetService(id, String(body.service_on || ""), String(body.note || ""), actor);
      return NextResponse.json({ ok: true, asset });
    }
    return NextResponse.json({ error: "Pick a note or a service record." }, { status: 400 });
  } catch (err) {
    return assetApiError(err, "Could not save that update.");
  }
}
