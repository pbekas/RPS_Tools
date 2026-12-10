import { requireModule } from "@/lib/requireAccess";
import { assetSetupMessage, listCategories, listLocations } from "@/lib/assetsDb";
import { AssetDatabaseNotice, AssetNav } from "@/components/AssetNav";
import { AssetForm } from "@/components/AssetForm";

export default async function NewAssetPage() {
  await requireModule("assets");
  try {
    const [locations, categories] = await Promise.all([listLocations(), listCategories()]);
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="md:hidden">
          <AssetNav current="asset" />
        </div>
        <p className="mt-6 text-sm font-semibold uppercase tracking-[0.14em] text-accent">Assets</p>
        <h1 className="mt-1 font-display text-3xl text-ink">Add an asset</h1>
        <p className="mt-2 max-w-2xl text-ink-soft">
          The tag is suggested from the clinic code and category. You can type your own.
        </p>
        <div className="mt-6">
          <AssetForm mode="create" locations={locations} categories={categories} />
        </div>
      </main>
    );
  } catch (err) {
    const message = assetSetupMessage(err);
    if (message) return <AssetDatabaseNotice message={message} />;
    throw err;
  }
}
