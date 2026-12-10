import { apiRequireModule } from "@/lib/requireAccess";
import { assetApiError } from "@/lib/assetHttp";
import { nextAssetTag } from "@/lib/assetsDb";

export async function GET(req: Request) {
  const { error } = await apiRequireModule("assets");
  if (error) return error;
  const url = new URL(req.url);
  try {
    const tag = await nextAssetTag(url.searchParams.get("locationId"), url.searchParams.get("categoryId") || "");
    return Response.json({ tag });
  } catch (err) {
    return assetApiError(err, "Could not suggest a tag.");
  }
}
