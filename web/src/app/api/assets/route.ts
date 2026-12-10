import { NextResponse } from "next/server";
import { apiRequireModule } from "@/lib/requireAccess";
import { assetApiError } from "@/lib/assetHttp";
import { createAsset, parseAssetInput } from "@/lib/assetsDb";

export async function POST(req: Request) {
  const { session, error } = await apiRequireModule("assets");
  if (error || !session?.user?.email) {
    return error || NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json();
    const asset = await createAsset(parseAssetInput(body), session.user.email.toLowerCase());
    return NextResponse.json({ asset });
  } catch (err) {
    return assetApiError(err, "Could not save the asset.");
  }
}
