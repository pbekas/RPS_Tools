import { apiRequireModule } from "@/lib/requireAccess";
import { assetApiError } from "@/lib/assetHttp";
import { updateLocation } from "@/lib/assetsDb";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  const { error } = await apiRequireModule("assets");
  if (error) return error;
  const { id } = await context.params;
  try {
    const body = await req.json();
    const location = await updateLocation(id, {
      name: String(body.name || ""),
      code: String(body.code || ""),
      address: String(body.address || ""),
      active: Boolean(body.active),
    });
    return Response.json({ location });
  } catch (err) {
    return assetApiError(err, "Could not save the location.");
  }
}
