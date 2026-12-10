import { notFound } from "next/navigation";
import { requireModule } from "@/lib/requireAccess";
import { describeAsset } from "@/lib/assetMath";
import { assetSetupMessage, getAsset, listAssetEvents } from "@/lib/assetsDb";
import { AssetDatabaseNotice, AssetNav } from "@/components/AssetNav";
import { AssetDetail } from "@/components/AssetDetail";

type Ctx = { params: Promise<{ id: string }> };

export default async function AssetDetailPage({ params }: Ctx) {
  await requireModule("assets");
  const { id } = await params;
  try {
    const [asset, events] = await Promise.all([getAsset(id), listAssetEvents(id)]);
    if (!asset) notFound();
    const described = describeAsset(asset);
    return (
      <div>
        <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 md:hidden">
          <AssetNav current="asset" />
        </div>
        <AssetDetail asset={asset} events={events} snapshot={described.snapshot} alerts={described.alerts} />
      </div>
    );
  } catch (err) {
    const message = assetSetupMessage(err);
    if (message) return <AssetDatabaseNotice message={message} />;
    throw err;
  }
}
