/** Purchases at or above this amount start as depreciating. Not a tax rule. */
export const CAPITAL_SUGGESTION = 2500;

export const ASSET_STATUSES = [
  { id: "in_service", label: "In service" },
  { id: "storage", label: "In storage" },
  { id: "repair", label: "In repair" },
  { id: "retired", label: "Retired" },
  { id: "disposed", label: "Disposed" },
  { id: "lost", label: "Lost" },
] as const;

export const ASSET_CONDITIONS = [
  { id: "new", label: "New" },
  { id: "good", label: "Good" },
  { id: "fair", label: "Fair" },
  { id: "poor", label: "Poor" },
] as const;

export const ASSET_OWNERSHIP = [
  { id: "owned", label: "Owned" },
  { id: "leased", label: "Leased" },
] as const;

export type AssetStatus = (typeof ASSET_STATUSES)[number]["id"];
export type AssetCondition = (typeof ASSET_CONDITIONS)[number]["id"];
export type AssetOwnership = (typeof ASSET_OWNERSHIP)[number]["id"];
export type DepreciationMethod = "straight_line" | "none";
export type AssetEventKind = "created" | "edited" | "moved" | "status" | "service" | "note";

export function assetStatusLabel(id: string): string {
  return ASSET_STATUSES.find((status) => status.id === id)?.label || id;
}

export function assetConditionLabel(id: string): string {
  return ASSET_CONDITIONS.find((condition) => condition.id === id)?.label || id;
}

export function assetOwnershipLabel(id: string): string {
  return ASSET_OWNERSHIP.find((ownership) => ownership.id === id)?.label || id;
}

export function isAssetStatus(value: string): value is AssetStatus {
  return ASSET_STATUSES.some((status) => status.id === value);
}

export function isAssetCondition(value: string): value is AssetCondition {
  return ASSET_CONDITIONS.some((condition) => condition.id === value);
}

export function isAssetOwnership(value: string): value is AssetOwnership {
  return ASSET_OWNERSHIP.some((ownership) => ownership.id === value);
}

/** Still on hand. Disposed, retired, and lost assets are off the replacement clock. */
export function isActiveAssetStatus(status: AssetStatus): boolean {
  return status === "in_service" || status === "storage" || status === "repair";
}

export type AssetLocation = {
  id: string;
  name: string;
  code: string;
  address: string;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type AssetCategory = {
  id: string;
  name: string;
  slug: string;
  default_life_months: number;
  phi_default: boolean;
  service_default: boolean;
  default_service_interval_months: number | null;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type Asset = {
  id: string;
  tag: string;
  name: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  location_id: string | null;
  location_name: string | null;
  location_code: string | null;
  room: string;
  custodian: string;
  manufacturer: string;
  model: string;
  serial_number: string;
  quantity: number;
  status: AssetStatus;
  condition: AssetCondition;
  ownership: AssetOwnership;
  acquisition_cost: number | null;
  salvage_value: number;
  acquired_on: string | null;
  in_service_on: string | null;
  useful_life_months: number | null;
  depreciation_method: DepreciationMethod;
  capitalized: boolean;
  vendor_name: string;
  po_number: string;
  warranty_ends_on: string | null;
  phi_device: boolean;
  service_interval_months: number | null;
  last_service_on: string | null;
  lease_ends_on: string | null;
  replace_on: string | null;
  notes: string;
  out_of_service_on: string | null;
  disposal_note: string;
  data_wiped: boolean;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
};

export type AssetEvent = {
  id: string;
  asset_id: string;
  kind: AssetEventKind;
  summary: string;
  actor: string | null;
  created_at: string;
};

export type AssetInput = {
  tag: string;
  name: string;
  category_id: string;
  location_id: string | null;
  room: string;
  custodian: string;
  manufacturer: string;
  model: string;
  serial_number: string;
  quantity: number;
  status: AssetStatus;
  condition: AssetCondition;
  ownership: AssetOwnership;
  acquisition_cost: number | null;
  salvage_value: number;
  acquired_on: string | null;
  in_service_on: string | null;
  useful_life_months: number | null;
  depreciation_method: DepreciationMethod;
  capitalized: boolean;
  vendor_name: string;
  po_number: string;
  warranty_ends_on: string | null;
  phi_device: boolean;
  service_interval_months: number | null;
  last_service_on: string | null;
  lease_ends_on: string | null;
  replace_on: string | null;
  notes: string;
  out_of_service_on: string | null;
  disposal_note: string;
  data_wiped: boolean;
};
