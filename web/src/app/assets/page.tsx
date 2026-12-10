import { requireModule } from "@/lib/requireAccess";
import { describeAsset } from "@/lib/assetMath";
import { assetSetupMessage, listAssets, listCategories, listLocations } from "@/lib/assetsDb";
import { AssetDatabaseNotice, AssetNav } from "@/components/AssetNav";
import { AssetRegister, type RegisterRow } from "@/components/AssetRegister";
import type { Asset } from "@/lib/assetTypes";

function toRow(asset: Asset): RegisterRow & { alerts: RegisterRow["alerts"] } {
  const described = describeAsset(asset);
  return {
    id: asset.id,
    tag: asset.tag,
    name: asset.name,
    model: asset.model,
    locationName: asset.location_name,
    room: asset.room,
    categoryName: asset.category_name,
    inServiceOn: asset.in_service_on,
    acquisitionCost: asset.acquisition_cost,
    bookValue: described.snapshot.bookValue,
    depreciating: described.snapshot.depreciating,
    eolDate: described.snapshot.eolDate,
    status: asset.status,
    hasPhoto: Boolean(asset.photo_key),
    phiDevice: asset.phi_device,
    quantity: asset.quantity,
    alerts: described.alerts,
  };
}

export default async function AssetsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireModule("assets");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const locationId = typeof params.locationId === "string" ? params.locationId : "";
  const categoryId = typeof params.categoryId === "string" ? params.categoryId : "";
  const status = typeof params.status === "string" ? params.status : "";
  const sort = typeof params.sort === "string" ? params.sort : "tag";
  const attention = params.attention === "1";

  try {
    const [assets, locations, categories] = await Promise.all([
      listAssets({
        q: q || undefined,
        locationId: locationId || undefined,
        categoryId: categoryId || undefined,
        status: status || undefined,
        sort,
      }),
      listLocations(),
      listCategories(),
    ]);
    const prepared = assets.map(toRow);
    const attentionCount = prepared.filter((row) => row.alerts.length > 0).length;
    const visible = attention ? prepared.filter((row) => row.alerts.length > 0) : prepared;
    const costTotal = visible.reduce((sum, row) => sum + (row.acquisitionCost || 0), 0);
    const bookTotal = visible.reduce(
      (sum, row) => sum + (row.depreciating && row.bookValue != null ? row.bookValue : 0),
      0
    );
    const inServiceCount = visible.filter((row) => row.status === "in_service").length;

    return (
      <div>
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 md:hidden">
          <AssetNav current="register" />
        </div>
        <AssetRegister
          rows={visible}
          locations={locations}
          categories={categories}
          filters={{ q, locationId, categoryId, status, sort, attention }}
          totalInView={visible.length}
          inServiceCount={inServiceCount}
          costTotal={costTotal}
          bookTotal={bookTotal}
          attentionCount={attentionCount}
        />
      </div>
    );
  } catch (err) {
    const message = assetSetupMessage(err);
    if (message) return <AssetDatabaseNotice message={message} />;
    throw err;
  }
}
