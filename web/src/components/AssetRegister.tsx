"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { formatLongDate, formatUsd, type AssetAlert } from "@/lib/assetMath";
import {
  ASSET_STATUSES,
  assetStatusLabel,
  type AssetCategory,
  type AssetLocation,
  type AssetStatus,
} from "@/lib/assetTypes";

export type RegisterFilters = {
  q: string;
  locationId: string;
  categoryId: string;
  status: string;
  sort: string;
  attention: boolean;
};

export type RegisterRow = {
  id: string;
  tag: string;
  name: string;
  model: string;
  locationName: string | null;
  room: string;
  categoryName: string;
  inServiceOn: string | null;
  acquisitionCost: number | null;
  bookValue: number | null;
  depreciating: boolean;
  eolDate: string | null;
  status: AssetStatus;
  hasPhoto: boolean;
  phiDevice: boolean;
  quantity: number;
  alerts: AssetAlert[];
};

const inputClass = "rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink";

function statusClass(status: AssetStatus) {
  switch (status) {
    case "in_service":
      return "bg-pass/10 text-pass";
    case "repair":
      return "bg-warn/10 text-warn";
    case "lost":
    case "disposed":
      return "bg-fail/10 text-fail";
    default:
      return "bg-wash text-ink-soft";
  }
}

export function AssetRegister({
  rows,
  locations,
  categories,
  filters,
  totalInView,
  inServiceCount,
  costTotal,
  bookTotal,
  attentionCount,
}: {
  rows: RegisterRow[];
  locations: AssetLocation[];
  categories: AssetCategory[];
  filters: RegisterFilters;
  totalInView: number;
  inServiceCount: number;
  costTotal: number;
  bookTotal: number;
  attentionCount: number;
}) {
  const router = useRouter();
  const [q, setQ] = useState(filters.q);
  const [pending, startTransition] = useTransition();

  function hrefFor(next: Partial<RegisterFilters>) {
    const params = new URLSearchParams();
    const query = next.q ?? filters.q;
    const locationId = next.locationId ?? filters.locationId;
    const categoryId = next.categoryId ?? filters.categoryId;
    const status = next.status ?? filters.status;
    const sort = next.sort ?? filters.sort;
    const attention = next.attention ?? filters.attention;
    if (query) params.set("q", query);
    if (locationId) params.set("locationId", locationId);
    if (categoryId) params.set("categoryId", categoryId);
    if (status) params.set("status", status);
    if (sort && sort !== "tag") params.set("sort", sort);
    if (attention) params.set("attention", "1");
    const qs = params.toString();
    return qs ? `/assets?${qs}` : "/assets";
  }

  function navigate(next: Partial<RegisterFilters>) {
    startTransition(() => router.push(hrefFor(next)));
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Assets</p>
          <h1 className="mt-1 font-display text-3xl text-ink">Asset register</h1>
          <p className="mt-2 max-w-2xl text-ink-soft">
            Chairs, computers, clinical equipment, and HVAC across clinics. Cost,
            in-service date, and a straight-line estimate of book value and replacement.
          </p>
        </div>
        <Link
          href="/assets/new"
          className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-deep"
        >
          Add asset
        </Link>
      </div>

      {locations.length === 0 ? (
        <p className="mb-4 rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink-soft">
          Add your clinics under{" "}
          <Link href="/assets/setup" className="font-semibold text-accent">
            Locations & categories
          </Link>{" "}
          so each tag shows which site it belongs to.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="In this view" value={String(totalInView)} detail={`${inServiceCount} in service`} />
        <Stat label="Acquisition cost" value={formatUsd(costTotal)} detail="Sum of recorded cost" />
        <Stat label="Book value" value={formatUsd(bookTotal)} detail="Depreciating assets only" />
        <button
          type="button"
          onClick={() => navigate({ attention: !filters.attention })}
          className={`rounded-2xl border px-4 py-3 text-left shadow-soft ${
            filters.attention ? "border-accent bg-wash" : "border-line bg-white"
          }`}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Needs attention</p>
          <p className="mt-1 font-display text-2xl text-ink">{attentionCount}</p>
          <p className="text-xs text-ink-soft">
            {filters.attention ? "Showing items that need a person" : "Warranty, service, replacement, patient data"}
          </p>
        </button>
      </div>

      <form
        className="mt-6 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          navigate({ q });
        }}
      >
        <label className="min-w-[16rem] flex-1 text-sm font-semibold text-ink">
          Search
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Tag, name, serial, room"
            className={`${inputClass} mt-1 w-full`}
          />
        </label>
        <label className="text-sm font-semibold text-ink">
          Location
          <select
            value={filters.locationId}
            onChange={(event) => navigate({ locationId: event.target.value })}
            className={`${inputClass} mt-1 block`}
          >
            <option value="">All locations</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
                {location.active ? "" : " (inactive)"}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-ink">
          Category
          <select
            value={filters.categoryId}
            onChange={(event) => navigate({ categoryId: event.target.value })}
            className={`${inputClass} mt-1 block`}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.active ? "" : " (inactive)"}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-ink">
          Status
          <select
            value={filters.status}
            onChange={(event) => navigate({ status: event.target.value })}
            className={`${inputClass} mt-1 block`}
          >
            <option value="">Working list</option>
            <option value="all">All, including disposed</option>
            {ASSET_STATUSES.map((status) => (
              <option key={status.id} value={status.id}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-ink">
          Sort
          <select
            value={filters.sort || "tag"}
            onChange={(event) => navigate({ sort: event.target.value })}
            className={`${inputClass} mt-1 block`}
          >
            <option value="tag">Tag</option>
            <option value="name">Name</option>
            <option value="location">Location</option>
            <option value="in_service">In service</option>
            <option value="cost">Cost</option>
          </select>
        </label>
        <button
          type="submit"
          className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-wash"
        >
          Search
        </button>
      </form>

      <div className={`mt-4 overflow-x-auto rounded-2xl border border-line bg-white shadow-soft ${pending ? "opacity-70" : ""}`}>
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th className="px-4 py-3 font-semibold">Tag</th>
              <th className="px-4 py-3 font-semibold">Asset</th>
              <th className="px-4 py-3 font-semibold">Where</th>
              <th className="px-4 py-3 font-semibold">In service</th>
              <th className="px-4 py-3 font-semibold">Cost</th>
              <th className="px-4 py-3 font-semibold">Book value</th>
              <th className="px-4 py-3 font-semibold">Replace by</th>
              <th className="px-4 py-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-ink-soft">
                  No assets in this view.{" "}
                  <Link href="/assets/new" className="font-semibold text-accent">
                    Add the first one
                  </Link>
                  .
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-t border-line/80 align-top hover:bg-wash/60">
                  <td className="px-4 py-3 font-semibold">
                    <Link href={`/assets/${row.id}`} className="text-accent">
                      {row.tag}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-start gap-3">
                      {row.hasPhoto ? (
                        <img
                          src={`/api/assets/${row.id}/photo`}
                          alt=""
                          className="h-12 w-12 shrink-0 rounded-lg border border-line object-cover"
                        />
                      ) : (
                        <span className="h-12 w-12 shrink-0 rounded-lg bg-wash" />
                      )}
                      <div>
                    <Link href={`/assets/${row.id}`} className="font-semibold text-ink hover:text-accent">
                      {row.name}
                    </Link>
                    <p className="text-ink-soft">
                      {row.categoryName}
                      {row.model ? ` · ${row.model}` : ""}
                      {row.quantity > 1 ? ` · qty ${row.quantity}` : ""}
                      {row.phiDevice ? " · patient data" : ""}
                    </p>
                    {row.alerts.length ? (
                      <p className={`mt-1 text-xs ${row.alerts.some((alert) => alert.tone === "fail") ? "text-fail" : "text-warn"}`}>
                        {row.alerts
                          .slice(0, 2)
                          .map((alert) => alert.label)
                          .join(" · ")}
                        {row.alerts.length > 2 ? ` · +${row.alerts.length - 2}` : ""}
                      </p>
                    ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">
                    {row.locationName || "Unassigned"}
                    {row.room ? ` · ${row.room}` : ""}
                  </td>
                  <td className="px-4 py-3">{row.inServiceOn ? formatLongDate(row.inServiceOn) : "—"}</td>
                  <td className="px-4 py-3">{formatUsd(row.acquisitionCost)}</td>
                  <td className="px-4 py-3">
                    {row.depreciating ? formatUsd(row.bookValue) : row.acquisitionCost != null ? "Expensed" : "—"}
                  </td>
                  <td className="px-4 py-3">{row.eolDate ? formatLongDate(row.eolDate) : "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClass(row.status)}`}>
                      {assetStatusLabel(row.status)}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white px-4 py-3 shadow-soft">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</p>
      <p className="mt-1 font-display text-2xl text-ink">{value}</p>
      <p className="text-xs text-ink-soft">{detail}</p>
    </div>
  );
}
