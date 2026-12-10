import { NextResponse } from "next/server";
import { apiRequireModule } from "@/lib/requireAccess";
import { assetApiError } from "@/lib/assetHttp";
import { getAsset, parseAssetInput, updateAsset } from "@/lib/assetsDb";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, context: RouteContext) {
  const { error } = await apiRequireModule("assets");
  if (error) return error;
  const { id } = await context.params;
  try {
    const asset = await getAsset(id);
    if (!asset) return NextResponse.json({ error: "Asset not found." }, { status: 404 });
    return NextResponse.json({ asset });
  } catch (err) {
    return assetApiError(err, "Could not load the asset.");
  }
}

export async function PATCH(req: Request, context: RouteContext) {
  const { session, error } = await apiRequireModule("assets");
  if (error || !session?.user?.email) {
    return error || NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  try {
    const body = await req.json();
    const asset = await updateAsset(id, parseAssetInput(body), session.user.email.toLowerCase());
    return NextResponse.json({ asset });
  } catch (err) {
    return assetApiError(err, "Could not save the asset.");
  }
}
