import { requireModule } from "@/lib/requireAccess";
import { assetSetupMessage, listCategories, listLocations } from "@/lib/assetsDb";
import { AssetDatabaseNotice, AssetNav } from "@/components/AssetNav";
import { AssetSetup } from "@/components/AssetSetup";

export default async function AssetSetupPage() {
  await requireModule("assets");
  try {
    const [locations, categories] = await Promise.all([listLocations(), listCategories()]);
    return (
      <div>
        <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 md:hidden">
          <AssetNav current="setup" />
        </div>
        <AssetSetup initialLocations={locations} initialCategories={categories} />
      </div>
    );
  } catch (err) {
    const message = assetSetupMessage(err);
    if (message) return <AssetDatabaseNotice message={message} />;
    throw err;
  }
}
