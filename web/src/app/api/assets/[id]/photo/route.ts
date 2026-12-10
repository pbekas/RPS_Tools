import { NextResponse } from "next/server";
import { apiRequireModule } from "@/lib/requireAccess";
import { assetApiError } from "@/lib/assetHttp";
import { getAsset, setAssetPhoto } from "@/lib/assetsDb";
import { deleteStoredObject, readStoredObject, uploadContractObject } from "@/lib/s3";

type RouteContext = { params: Promise<{ id: string }> };

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);

function extensionFor(file: File): string | null {
  const fromType = ALLOWED.get(file.type);
  if (fromType) return fromType;
  const name = file.name.toLowerCase();
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return ".jpg";
  if (name.endsWith(".png")) return ".png";
  if (name.endsWith(".webp")) return ".webp";
  if (name.endsWith(".gif")) return ".gif";
  return null;
}

export async function GET(_req: Request, context: RouteContext) {
  const { error } = await apiRequireModule("assets");
  if (error) return error;
  const { id } = await context.params;
  try {
    const asset = await getAsset(id);
    if (!asset?.photo_key) {
      return NextResponse.json({ error: "No photo for this asset." }, { status: 404 });
    }
    const object = await readStoredObject(asset.photo_key);
    if (!object) {
      return NextResponse.json({ error: "No photo for this asset." }, { status: 404 });
    }
    return new NextResponse(Buffer.from(object.body), {
      headers: {
        "Content-Type": object.contentType,
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (err) {
    return assetApiError(err, "Could not load the photo.");
  }
}

export async function POST(req: Request, context: RouteContext) {
  const { session, error } = await apiRequireModule("assets");
  if (error || !session?.user?.email) {
    return error || NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  try {
    const asset = await getAsset(id);
    if (!asset) return NextResponse.json({ error: "Asset not found." }, { status: 404 });
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose a photo." }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Photo must be under 8MB." }, { status: 400 });
    }
    const extension = extensionFor(file);
    if (!extension) {
      return NextResponse.json({ error: "Use a JPEG, PNG, WebP, or GIF photo." }, { status: 400 });
    }
    const key = `asset-photos/${asset.id}${extension}`;
    await uploadContractObject({
      key,
      body: Buffer.from(await file.arrayBuffer()),
      contentType: ALLOWED.get(file.type) ? file.type : extension === ".png" ? "image/png" : extension === ".webp" ? "image/webp" : extension === ".gif" ? "image/gif" : "image/jpeg",
    });
    const updated = await setAssetPhoto(id, key, session.user.email.toLowerCase());
    if (asset.photo_key && asset.photo_key !== key) {
      await deleteStoredObject(asset.photo_key);
    }
    return NextResponse.json({ asset: updated });
  } catch (err) {
    return assetApiError(err, "Could not save the photo.");
  }
}

export async function DELETE(_req: Request, context: RouteContext) {
  const { session, error } = await apiRequireModule("assets");
  if (error || !session?.user?.email) {
    return error || NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  try {
    const asset = await getAsset(id);
    if (!asset) return NextResponse.json({ error: "Asset not found." }, { status: 404 });
    const updated = await setAssetPhoto(id, "", session.user.email.toLowerCase());
    if (asset.photo_key) await deleteStoredObject(asset.photo_key);
    return NextResponse.json({ asset: updated });
  } catch (err) {
    return assetApiError(err, "Could not remove the photo.");
  }
}
