import { notFound } from "next/navigation";
import { requireModule } from "@/lib/requireAccess";
import {
  assetSetupMessage,
  getAsset,
  listCategories,
  listLocations,
} from "@/lib/assetsDb";
import { AssetDatabaseNotice, AssetNav } from "@/components/AssetNav";
import { AssetForm } from "@/components/AssetForm";

type Ctx = { params: Promise<{ id: string }> };

export default async function EditAssetPage({ params }: Ctx) {
  await requireModule("assets");
  const { id } = await params;
  try {
    const [asset, locations, categories] = await Promise.all([
      getAsset(id),
      listLocations(),
      listCategories(),
    ]);
    if (!asset) notFound();
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="md:hidden">
          <AssetNav current="asset" />
        </div>
        <p className="mt-6 text-sm font-semibold uppercase tracking-[0.14em] text-accent">Assets</p>
        <h1 className="mt-1 font-display text-3xl text-ink">Edit {asset.tag}</h1>
        <div className="mt-6">
          <AssetForm mode="edit" asset={asset} locations={locations} categories={categories} />
        </div>
      </main>
    );
  } catch (err) {
    const message = assetSetupMessage(err);
    if (message) return <AssetDatabaseNotice message={message} />;
    throw err;
  }
}
