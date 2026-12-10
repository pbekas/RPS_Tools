"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  formatLongDate,
  formatUsd,
  type AssetAlert,
  type DepreciationSnapshot,
} from "@/lib/assetMath";
import {
  assetConditionLabel,
  assetOwnershipLabel,
  assetStatusLabel,
  type Asset,
  type AssetEvent,
} from "@/lib/assetTypes";

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function AssetDetail({
  asset,
  events,
  snapshot,
  alerts,
}: {
  asset: Asset;
  events: AssetEvent[];
  snapshot: DepreciationSnapshot;
  alerts: AssetAlert[];
}) {
  const router = useRouter();
  const [serviceOn, setServiceOn] = useState("");
  const [serviceNote, setServiceNote] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function postEvent(body: Record<string, string>) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/api/assets/${asset.id}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save");
      setServiceNote("");
      setNote("");
      setServiceOn("");
      setMessage("Saved.");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  const place = [asset.location_name || "Unassigned", asset.room].filter(Boolean).join(" · ");
  const identity = [asset.manufacturer, asset.model].filter(Boolean).join(" ");

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 gap-4">
          {asset.photo_key ? (
            <img
              src={`/api/assets/${asset.id}/photo`}
              alt=""
              className="h-28 w-28 shrink-0 rounded-2xl border border-line object-cover sm:h-36 sm:w-36"
            />
          ) : null}
          <div className="min-w-0">
          <p className="font-mono text-sm font-semibold text-accent">{asset.tag}</p>
          <h1 className="mt-1 font-display text-3xl text-ink">{asset.name}</h1>
          <p className="mt-2 text-ink-soft">
            {asset.category_name}
            {identity ? ` · ${identity}` : ""}
            {asset.serial_number ? ` · ${asset.serial_number}` : ""}
            {asset.quantity > 1 ? ` · qty ${asset.quantity}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-wash px-2 py-1 text-ink">{assetStatusLabel(asset.status)}</span>
            <span className="rounded-full bg-wash px-2 py-1 text-ink-soft">{assetConditionLabel(asset.condition)}</span>
            <span className="rounded-full bg-wash px-2 py-1 text-ink-soft">{assetOwnershipLabel(asset.ownership)}</span>
            {asset.phi_device ? (
              <span className="rounded-full bg-warn/10 px-2 py-1 text-warn">May store patient data</span>
            ) : null}
          </div>
        </div>
        </div>
        <Link
          href={`/assets/${asset.id}/edit`}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-deep"
        >
          Edit
        </Link>
      </div>

      {alerts.length ? (
        <ul className="mt-4 space-y-1 text-sm">
          {alerts.map((alert) => (
            <li key={alert.id} className={alert.tone === "fail" ? "text-fail" : "text-warn"}>
              {alert.label}
            </li>
          ))}
        </ul>
      ) : null}
      {message ? <p className="mt-4 text-sm text-ink-soft">{message}</p> : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft">
          <h2 className="font-display text-xl text-ink">Record</h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Fact label="Where" value={place} />
            <Fact label="Custodian" value={asset.custodian || "—"} />
            <Fact label="In service" value={asset.in_service_on ? formatLongDate(asset.in_service_on) : "—"} />
            <Fact label="Purchased" value={asset.acquired_on ? formatLongDate(asset.acquired_on) : "—"} />
            <Fact label="Cost" value={formatUsd(asset.acquisition_cost)} />
            <Fact
              label="Unit cost"
              value={
                asset.quantity > 1 && asset.acquisition_cost != null
                  ? formatUsd(asset.acquisition_cost / asset.quantity)
                  : "—"
              }
            />
            <Fact label="Vendor" value={asset.vendor_name || "—"} />
            <Fact label="Warranty" value={asset.warranty_ends_on ? formatLongDate(asset.warranty_ends_on) : "—"} />
            <Fact label="Lease ends" value={asset.lease_ends_on ? formatLongDate(asset.lease_ends_on) : "—"} />
            <Fact label="Last service" value={asset.last_service_on ? formatLongDate(asset.last_service_on) : "—"} />
            <Fact
              label="Next service"
              value={snapshot.nextServiceDate ? formatLongDate(snapshot.nextServiceDate) : "—"}
            />
          </dl>
          {asset.notes ? <p className="mt-4 whitespace-pre-wrap text-sm text-ink-soft">{asset.notes}</p> : null}
          {asset.disposal_note ? (
            <p className="mt-4 text-sm text-ink-soft">
              Left service {asset.out_of_service_on ? formatLongDate(asset.out_of_service_on) : ""}: {asset.disposal_note}
              {asset.data_wiped ? " Data wipe confirmed." : ""}
            </p>
          ) : null}
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft">
          <h2 className="font-display text-xl text-ink">Depreciation</h2>
          <p className="mt-1 text-xs text-ink-soft">
            Straight-line estimate for replacement planning. Book value drops after each full month in service.
            Your accountant’s tax schedule can differ.
          </p>
          {snapshot.depreciating ? (
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Fact label="Book value" value={formatUsd(snapshot.bookValue)} />
              <Fact label="Monthly" value={formatUsd(snapshot.monthly)} />
              <Fact label="Accumulated" value={formatUsd(snapshot.accumulated)} />
              <Fact label="Salvage" value={formatUsd(asset.salvage_value)} />
              <Fact
                label="Life used"
                value={
                  snapshot.percentLifeUsed == null
                    ? "—"
                    : `${snapshot.elapsedMonths} of ${snapshot.lifeMonths} months (${snapshot.percentLifeUsed}%)`
                }
              />
              <Fact label="Replace by" value={snapshot.eolDate ? formatLongDate(snapshot.eolDate) : "—"} />
            </dl>
          ) : (
            <p className="mt-4 text-sm text-ink-soft">
              {asset.capitalized
                ? "Add a cost, useful life, and in-service date to calculate book value."
                : "Tracked as an expensed item, so it stays off the depreciation schedule."}{" "}
              {snapshot.eolDate ? `Planned replacement ${formatLongDate(snapshot.eolDate)}.` : ""}
            </p>
          )}
          {snapshot.schedule.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Year</th>
                    <th className="py-2 pr-3 font-semibold">Months</th>
                    <th className="py-2 pr-3 font-semibold">Depreciation</th>
                    <th className="py-2 pr-3 font-semibold">Accumulated</th>
                    <th className="py-2 font-semibold">Book value</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.schedule.map((row) => (
                    <tr key={row.year} className="border-t border-line/80">
                      <td className="py-2 pr-3">{row.year}</td>
                      <td className="py-2 pr-3">{row.months}</td>
                      <td className="py-2 pr-3">{formatUsd(row.depreciation)}</td>
                      <td className="py-2 pr-3">{formatUsd(row.accumulated)}</td>
                      <td className="py-2">{formatUsd(row.bookValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft">
          <h2 className="font-display text-xl text-ink">Record service</h2>
          <div className="mt-4 flex flex-col gap-3">
            <input
              type="date"
              value={serviceOn}
              onChange={(event) => setServiceOn(event.target.value)}
              className="rounded-lg border border-line px-3 py-2 text-sm"
            />
            <textarea
              value={serviceNote}
              onChange={(event) => setServiceNote(event.target.value)}
              rows={2}
              placeholder="What was done"
              className="rounded-lg border border-line px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={busy || !serviceOn}
              onClick={() => postEvent({ kind: "service", service_on: serviceOn, note: serviceNote })}
              className="w-fit rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-deep disabled:opacity-60"
            >
              Save service
            </button>
          </div>
        </section>
        <section className="rounded-2xl border border-line bg-white p-5 shadow-soft">
          <h2 className="font-display text-xl text-ink">Add a note</h2>
          <div className="mt-4 flex flex-col gap-3">
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              className="rounded-lg border border-line px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={busy || !note.trim()}
              onClick={() => postEvent({ kind: "note", note })}
              className="w-fit rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-wash disabled:opacity-60"
            >
              Save note
            </button>
          </div>
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-soft">
        <h2 className="font-display text-xl text-ink">History</h2>
        {events.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">No history yet.</p>
        ) : (
          <ol className="mt-4 space-y-3">
            {events.map((event) => (
              <li key={event.id} className="text-sm">
                <p className="text-ink">{event.summary}</p>
                <p className="text-xs text-ink-soft">
                  {formatWhen(event.created_at)}
                  {event.actor ? ` · ${event.actor}` : ""}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ink-soft">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  );
}
