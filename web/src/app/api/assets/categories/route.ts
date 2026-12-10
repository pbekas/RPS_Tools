import { apiRequireModule } from "@/lib/requireAccess";
import { assetApiError } from "@/lib/assetHttp";
import { createCategory, listCategories } from "@/lib/assetsDb";

export async function GET() {
  const { error } = await apiRequireModule("assets");
  if (error) return error;
  try {
    return Response.json({ categories: await listCategories() });
  } catch (err) {
    return assetApiError(err, "Could not load categories.");
  }
}

export async function POST(req: Request) {
  const { error } = await apiRequireModule("assets");
  if (error) return error;
  try {
    const body = await req.json();
    const category = await createCategory({
      name: String(body.name || ""),
      default_life_months: Number(body.default_life_months),
      phi_default: Boolean(body.phi_default),
      default_service_interval_months:
        body.default_service_interval_months == null || body.default_service_interval_months === ""
          ? null
          : Number(body.default_service_interval_months),
    });
    return Response.json({ category });
  } catch (err) {
    return assetApiError(err, "Could not add the category.");
  }
}
