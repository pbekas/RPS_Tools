import { NextResponse } from "next/server";
import { apiRequireModule } from "@/lib/requireAccess";
import { assetApiError } from "@/lib/assetHttp";
import { createLocation, listLocations } from "@/lib/assetsDb";

export async function GET() {
  const { error } = await apiRequireModule("assets");
  if (error) return error;
  try {
    return NextResponse.json({ locations: await listLocations() });
  } catch (err) {
    return assetApiError(err, "Could not load locations.");
  }
}

export async function POST(req: Request) {
  const { error } = await apiRequireModule("assets");
  if (error) return error;
  try {
    const body = await req.json();
    const location = await createLocation({
      name: String(body.name || ""),
      code: String(body.code || ""),
      address: String(body.address || ""),
    });
    return NextResponse.json({ location });
  } catch (err) {
    return assetApiError(err, "Could not add the location.");
  }
}
