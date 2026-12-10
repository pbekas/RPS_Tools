import {
  isActiveAssetStatus,
  type AssetStatus,
  type DepreciationMethod,
} from "@/lib/assetTypes";

export const EOL_WARNING_DAYS = 180;
export const DATE_WARNING_DAYS = 90;
export const SERVICE_WARNING_DAYS = 30;

export type AssetMathInput = {
  status: AssetStatus;
  acquisition_cost: number | null;
  salvage_value: number;
  in_service_on: string | null;
  useful_life_months: number | null;
  depreciation_method: DepreciationMethod;
  capitalized: boolean;
  warranty_ends_on: string | null;
  phi_device: boolean;
  service_interval_months: number | null;
  last_service_on: string | null;
  lease_ends_on: string | null;
  replace_on: string | null;
  out_of_service_on: string | null;
  data_wiped: boolean;
};

export type DepreciationYear = {
  year: number;
  months: number;
  depreciation: number;
  accumulated: number;
  bookValue: number;
};

export type DepreciationSnapshot = {
  depreciating: boolean;
  monthly: number | null;
  elapsedMonths: number;
  lifeMonths: number | null;
  accumulated: number | null;
  bookValue: number | null;
  percentLifeUsed: number | null;
  eolDate: string | null;
  computedEolDate: string | null;
  nextServiceDate: string | null;
  fullyDepreciated: boolean;
  schedule: DepreciationYear[];
};

export type AssetAlertId =
  | "eol"
  | "warranty"
  | "service"
  | "depreciated"
  | "lease"
  | "cost"
  | "phi";

export type AssetAlert = {
  id: AssetAlertId;
  tone: "warn" | "fail";
  label: string;
};

export function parseIsoDate(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatLongDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parseIsoDate(iso));
}

export function formatUsd(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function addMonths(date: Date, months: number): Date {
  const total = date.getMonth() + months;
  const year = date.getFullYear() + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const day = Math.min(date.getDate(), daysInMonth(year, month));
  return new Date(year, month, day);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/** Whole months since the start date, counted on each monthly anniversary. */
export function completeMonths(start: Date, asOf: Date): number {
  if (asOf < start) return 0;
  let months =
    (asOf.getFullYear() - start.getFullYear()) * 12 + (asOf.getMonth() - start.getMonth());
  const anniversaryDay = Math.min(start.getDate(), daysInMonth(asOf.getFullYear(), asOf.getMonth()));
  if (asOf.getDate() < anniversaryDay) months -= 1;
  return Math.max(0, months);
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function depreciationAsOf(asset: AssetMathInput, today: Date): Date {
  if (
    asset.out_of_service_on &&
    (asset.status === "disposed" || asset.status === "retired" || asset.status === "lost")
  ) {
    const frozen = parseIsoDate(asset.out_of_service_on);
    return frozen < today ? frozen : today;
  }
  return today;
}

function buildSchedule(
  start: Date,
  lifeMonths: number,
  cost: number,
  salvage: number
): DepreciationYear[] {
  const basis = round2(cost - salvage);
  const monthly = basis / lifeMonths;
  const end = addMonths(start, lifeMonths);
  const rows: DepreciationYear[] = [];
  let accumulated = 0;
  for (let year = start.getFullYear(); year <= end.getFullYear(); year++) {
    const yearEnd = new Date(year, 11, 31);
    const through = yearEnd < end ? yearEnd : end;
    const totalMonths = Math.min(lifeMonths, completeMonths(start, through));
    const prior = rows.length ? rows.reduce((sum, row) => sum + row.months, 0) : 0;
    const months = totalMonths - prior;
    if (months <= 0) continue;
    let depreciation = round2(monthly * months);
    if (accumulated + depreciation > basis || totalMonths >= lifeMonths) {
      depreciation = round2(basis - accumulated);
    }
    accumulated = round2(accumulated + depreciation);
    rows.push({
      year,
      months,
      depreciation,
      accumulated,
      bookValue: round2(cost - accumulated),
    });
  }
  return rows;
}

export function depreciate(asset: AssetMathInput, today = new Date()): DepreciationSnapshot {
  const lifeMonths = asset.useful_life_months;
  const start = asset.in_service_on ? parseIsoDate(asset.in_service_on) : null;
  const asOf = depreciationAsOf(asset, today);
  const elapsedMonths = start ? Math.min(lifeMonths ?? Number.MAX_SAFE_INTEGER, completeMonths(start, asOf)) : 0;
  const computedEolDate =
    start && lifeMonths ? formatIsoDate(addMonths(start, lifeMonths)) : null;
  const eolDate = asset.replace_on || computedEolDate;
  const nextBase = asset.last_service_on || asset.in_service_on;
  const nextServiceDate =
    asset.service_interval_months && nextBase
      ? formatIsoDate(addMonths(parseIsoDate(nextBase), asset.service_interval_months))
      : null;
  const percentLifeUsed =
    lifeMonths && start ? Math.min(100, Math.round((elapsedMonths / lifeMonths) * 100)) : null;

  const cost = asset.acquisition_cost;
  const canDepreciate =
    asset.capitalized &&
    asset.depreciation_method === "straight_line" &&
    cost != null &&
    lifeMonths != null &&
    start != null &&
    cost >= asset.salvage_value;

  if (!canDepreciate || cost == null || lifeMonths == null || !start) {
    return {
      depreciating: false,
      monthly: null,
      elapsedMonths,
      lifeMonths,
      accumulated: null,
      bookValue: null,
      percentLifeUsed,
      eolDate,
      computedEolDate,
      nextServiceDate,
      fullyDepreciated: false,
      schedule: [],
    };
  }

  const basis = round2(cost - asset.salvage_value);
  const monthly = round2(basis / lifeMonths);
  const capped = Math.min(lifeMonths, elapsedMonths);
  let accumulated = round2((basis * capped) / lifeMonths);
  if (capped >= lifeMonths) accumulated = basis;
  const bookValue = round2(cost - accumulated);

  return {
    depreciating: true,
    monthly,
    elapsedMonths: capped,
    lifeMonths,
    accumulated,
    bookValue,
    percentLifeUsed,
    eolDate,
    computedEolDate,
    nextServiceDate,
    fullyDepreciated: capped >= lifeMonths,
    schedule: buildSchedule(start, lifeMonths, cost, asset.salvage_value),
  };
}

export function assetAlerts(asset: AssetMathInput, snapshot: DepreciationSnapshot, today = new Date()): AssetAlert[] {
  const alerts: AssetAlert[] = [];
  const todayIso = formatIsoDate(today);
  const active = isActiveAssetStatus(asset.status);

  if (active && snapshot.eolDate) {
    const soon = formatIsoDate(addDays(today, EOL_WARNING_DAYS));
    if (snapshot.eolDate < todayIso) {
      alerts.push({
        id: "eol",
        tone: "fail",
        label: `Past planned replacement (${formatLongDate(snapshot.eolDate)})`,
      });
    } else if (snapshot.eolDate <= soon) {
      alerts.push({
        id: "eol",
        tone: "warn",
        label: `Replacement due ${formatLongDate(snapshot.eolDate)}`,
      });
    }
  }

  if (active && asset.warranty_ends_on) {
    const soon = formatIsoDate(addDays(today, DATE_WARNING_DAYS));
    if (asset.warranty_ends_on < todayIso) {
      alerts.push({
        id: "warranty",
        tone: "fail",
        label: `Warranty ended ${formatLongDate(asset.warranty_ends_on)}`,
      });
    } else if (asset.warranty_ends_on <= soon) {
      alerts.push({
        id: "warranty",
        tone: "warn",
        label: `Warranty ends ${formatLongDate(asset.warranty_ends_on)}`,
      });
    }
  }

  if (active && snapshot.nextServiceDate) {
    const soon = formatIsoDate(addDays(today, SERVICE_WARNING_DAYS));
    if (snapshot.nextServiceDate < todayIso) {
      alerts.push({
        id: "service",
        tone: "fail",
        label: `Service overdue (due ${formatLongDate(snapshot.nextServiceDate)})`,
      });
    } else if (snapshot.nextServiceDate <= soon) {
      alerts.push({
        id: "service",
        tone: "warn",
        label: `Service due ${formatLongDate(snapshot.nextServiceDate)}`,
      });
    }
  }

  if (active && asset.lease_ends_on) {
    const soon = formatIsoDate(addDays(today, DATE_WARNING_DAYS));
    if (asset.lease_ends_on < todayIso) {
      alerts.push({
        id: "lease",
        tone: "fail",
        label: `Lease ended ${formatLongDate(asset.lease_ends_on)}`,
      });
    } else if (asset.lease_ends_on <= soon) {
      alerts.push({
        id: "lease",
        tone: "warn",
        label: `Lease ends ${formatLongDate(asset.lease_ends_on)}`,
      });
    }
  }

  if (active && snapshot.fullyDepreciated) {
    alerts.push({
      id: "depreciated",
      tone: "warn",
      label: "Fully depreciated and still in use",
    });
  }

  if (active && asset.capitalized && asset.acquisition_cost == null) {
    alerts.push({
      id: "cost",
      tone: "warn",
      label: "Missing cost, so book value can’t be calculated",
    });
  }

  if (asset.phi_device && asset.status === "lost") {
    alerts.push({
      id: "phi",
      tone: "fail",
      label: "Lost device may have stored patient information",
    });
  } else if (
    asset.phi_device &&
    (asset.status === "disposed" || asset.status === "retired") &&
    !asset.data_wiped
  ) {
    alerts.push({
      id: "phi",
      tone: "fail",
      label: "Left service without a data-wipe confirmation",
    });
  }

  return alerts;
}

export function describeAsset(asset: AssetMathInput, today = new Date()) {
  const snapshot = depreciate(asset, today);
  return { snapshot, alerts: assetAlerts(asset, snapshot, today) };
}
