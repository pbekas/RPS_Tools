import { apiRequireModule } from "@/lib/requireAccess";
import { assetApiError } from "@/lib/assetHttp";
import { updateCategory } from "@/lib/assetsDb";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  const { error } = await apiRequireModule("assets");
  if (error) return error;
  const { id } = await context.params;
  try {
    const body = await req.json();
    const category = await updateCategory(id, {
      name: String(body.name || ""),
      default_life_months: Number(body.default_life_months),
      phi_default: Boolean(body.phi_default),
      default_service_interval_months:
        body.default_service_interval_months == null || body.default_service_interval_months === ""
          ? null
          : Number(body.default_service_interval_months),
      active: Boolean(body.active),
    });
    return Response.json({ category });
  } catch (err) {
    return assetApiError(err, "Could not save the category.");
  }
}
