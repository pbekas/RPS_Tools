import "server-only";

import { randomUUID } from "crypto";
import type { PoolClient, QueryResultRow } from "pg";
import {
  assetStatusLabel,
  isAssetCondition,
  isAssetOwnership,
  isAssetStatus,
  type Asset,
  type AssetCategory,
  type AssetEvent,
  type AssetInput,
  type AssetLocation,
} from "@/lib/assetTypes";
import { formatIsoDate, formatLongDate } from "@/lib/assetMath";
import { query, withTransaction } from "@/lib/postgres";

const DATE_FIELDS = new Set([
  "acquired_on",
  "in_service_on",
  "warranty_ends_on",
  "last_service_on",
  "lease_ends_on",
  "replace_on",
  "out_of_service_on",
]);

const NUMERIC_FIELDS = new Set([
  "acquisition_cost",
  "salvage_value",
  "quantity",
  "useful_life_months",
  "service_interval_months",
  "default_life_months",
  "default_service_interval_months",
  "sort_order",
]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ASSET_SELECT = `
  SELECT
    a.id, a.tag, a.name, a.category_id,
    c.name AS category_name, c.slug AS category_slug,
    a.location_id, l.name AS location_name, l.code AS location_code,
    a.room, a.custodian, a.manufacturer, a.model, a.serial_number, a.quantity,
    a.status, a.condition, a.ownership,
    a.acquisition_cost, a.salvage_value, a.acquired_on, a.in_service_on,
    a.useful_life_months, a.depreciation_method, a.capitalized,
    a.vendor_name, a.warranty_ends_on,
    a.phi_device, a.service_interval_months, a.last_service_on,
    a.lease_ends_on, a.replace_on, a.notes, a.photo_key,
    a.out_of_service_on, a.disposal_note, a.data_wiped,
    a.created_at, a.updated_at, a.created_by, a.updated_by
  FROM assets a
  JOIN asset_categories c ON c.id = a.category_id
  LEFT JOIN asset_locations l ON l.id = a.location_id
`;

function postgresEnabled() {
  return process.env.DB_BACKEND?.trim().toLowerCase() === "postgres";
}

function requirePostgres() {
  if (!postgresEnabled()) {
    throw new Error("Assets module requires DB_BACKEND=postgres");
  }
}

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function assetSetupMessage(err: unknown): string | null {
  const message = err instanceof Error ? err.message : "";
  if (message.includes("DB_BACKEND=postgres")) {
    return "Asset tracking uses PostgreSQL. Set DB_BACKEND=postgres and apply db/migrations/022_assets.sql.";
  }
  if (/relation "asset/i.test(message)) {
    return "Apply db/migrations/022_assets.sql to create the asset tables, then reload.";
  }
  if (/photo_key/i.test(message)) {
    return "Apply db/migrations/024_asset_photos.sql, then reload.";
  }
  return null;
}

function serializePgValue(value: unknown, key = ""): unknown {
  if (value == null) return value;
  if (value instanceof Date) {
    if (DATE_FIELDS.has(key)) {
      const year = value.getFullYear();
      const month = String(value.getMonth() + 1).padStart(2, "0");
      const day = String(value.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    return value.toISOString();
  }
  if (Array.isArray(value)) return value.map((item) => serializePgValue(item));
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([childKey, child]) => [
        childKey,
        serializePgValue(child, childKey),
      ])
    );
  }
  if (NUMERIC_FIELDS.has(key) && typeof value === "string") {
    const number = Number(value);
    return Number.isFinite(number) ? number : value;
  }
  if (DATE_FIELDS.has(key) && typeof value === "string") return value.slice(0, 10);
  return value;
}

function serializeRow<T>(row: QueryResultRow): T {
  return serializePgValue(row) as T;
}

function friendlyDbError(error: unknown): never {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
  const constraint =
    typeof error === "object" && error && "constraint" in error
      ? String((error as { constraint: string }).constraint)
      : "";
  if (code === "23505" && constraint.includes("serial")) {
    throw new Error("That serial number is already on another asset.");
  }
  if (code === "23505" && constraint.includes("tag")) {
    throw new Error("That asset tag is already in use.");
  }
  if (code === "23505" && constraint.includes("code")) {
    throw new Error("That location code is already in use.");
  }
  if (code === "23505" && constraint.includes("slug")) {
    throw new Error("A category with that name already exists.");
  }
  if (code === "23503" && constraint.includes("category")) {
    throw new Error("Pick a category.");
  }
  if (code === "23503" && constraint.includes("location")) {
    throw new Error("Pick a location that exists.");
  }
  throw error;
}

function requiredText(value: unknown, label: string, max: number): string {
  const text = String(value ?? "").trim();
  if (!text) throw new Error(`${label} is required.`);
  if (text.length > max) throw new Error(`${label} is too long.`);
  return text;
}

function optionalText(value: unknown, label: string, max: number): string {
  const text = String(value ?? "").trim();
  if (text.length > max) throw new Error(`${label} is too long.`);
  return text;
}

function optionalDate(value: unknown, label: string): string | null {
  if (value == null || value === "") return null;
  const raw = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error(`${label} must be a date.`);
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    throw new Error(`${label} must be a date.`);
  }
  return raw;
}

function optionalMoney(value: unknown, label: string): number | null {
  if (value == null || value === "") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 99_999_999.99) {
    throw new Error(`${label} must be zero or more.`);
  }
  return Math.round(amount * 100) / 100;
}

function optionalInt(value: unknown, label: string, max: number): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0 || number > max) {
    throw new Error(`${label} must be a whole number.`);
  }
  return number;
}

function asRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Missing asset details.");
  }
  return body as Record<string, unknown>;
}

export function parseAssetInput(body: unknown): AssetInput {
  const record = asRecord(body);
  const tag = requiredText(record.tag, "Tag", 40).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{1,38}[A-Z0-9]$/.test(tag)) {
    throw new Error("Tag should be letters, numbers, and hyphens, like MAIN-IT-0001.");
  }
  const categoryId = requiredText(record.category_id, "Category", 60);
  if (!isUuid(categoryId)) throw new Error("Pick a category.");
  const locationRaw = optionalText(record.location_id, "Location", 60);
  const locationId = locationRaw || null;
  if (locationId && !isUuid(locationId)) throw new Error("Pick a location that exists.");

  const statusRaw = requiredText(record.status, "Status", 40);
  if (!isAssetStatus(statusRaw)) throw new Error("Pick a status.");
  const conditionRaw = requiredText(record.condition || "good", "Condition", 40);
  if (!isAssetCondition(conditionRaw)) throw new Error("Pick a condition.");
  const ownershipRaw = requiredText(record.ownership || "owned", "Ownership", 40);
  if (!isAssetOwnership(ownershipRaw)) throw new Error("Pick owned or leased.");

  const capitalized = Boolean(record.capitalized);
  const acquisitionCost = optionalMoney(record.acquisition_cost, "Cost");
  const salvageValue = capitalized ? optionalMoney(record.salvage_value, "Salvage value") ?? 0 : 0;
  if (acquisitionCost != null && salvageValue > acquisitionCost) {
    throw new Error("Salvage value can’t be more than the cost.");
  }
  const usefulLife = optionalInt(record.useful_life_months, "Useful life", 600);
  const inServiceOn = optionalDate(record.in_service_on, "In-service date");
  if (statusRaw === "in_service" && !inServiceOn) {
    throw new Error("Add the in-service date.");
  }
  if (capitalized && !usefulLife) {
    throw new Error("Useful life is required for assets you depreciate.");
  }

  const phiDevice = Boolean(record.phi_device);
  const dataWiped = Boolean(record.data_wiped);
  const leaving = statusRaw === "disposed" || statusRaw === "retired";
  if (phiDevice && leaving && !dataWiped) {
    throw new Error(
      "Confirm the data was wiped before retiring or disposing a device that may store patient information."
    );
  }

  const offService = statusRaw === "disposed" || statusRaw === "retired" || statusRaw === "lost";
  const outOfServiceOn = offService
    ? optionalDate(record.out_of_service_on, "Out-of-service date") || formatIsoDate(new Date())
    : null;

  return {
    tag,
    name: requiredText(record.name, "Name", 160),
    category_id: categoryId,
    location_id: locationId,
    room: optionalText(record.room, "Room", 120),
    custodian: optionalText(record.custodian, "Custodian", 160),
    manufacturer: optionalText(record.manufacturer, "Manufacturer", 120),
    model: optionalText(record.model, "Model", 120),
    serial_number: optionalText(record.serial_number, "Serial number", 120),
    quantity: optionalInt(record.quantity ?? 1, "Quantity", 9999) ?? 1,
    status: statusRaw,
    condition: conditionRaw,
    ownership: ownershipRaw,
    acquisition_cost: acquisitionCost,
    salvage_value: salvageValue,
    acquired_on: optionalDate(record.acquired_on, "Purchase date"),
    in_service_on: inServiceOn,
    useful_life_months: usefulLife,
    depreciation_method: capitalized ? "straight_line" : "none",
    capitalized,
    vendor_name: optionalText(record.vendor_name, "Vendor", 160),
    warranty_ends_on: optionalDate(record.warranty_ends_on, "Warranty end"),
    phi_device: phiDevice,
    service_interval_months: optionalInt(record.service_interval_months, "Service interval", 120),
    last_service_on: optionalDate(record.last_service_on, "Last service"),
    lease_ends_on:
      ownershipRaw === "leased" ? optionalDate(record.lease_ends_on, "Lease end") : null,
    replace_on: optionalDate(record.replace_on, "Planned replacement"),
    notes: optionalText(record.notes, "Notes", 4000),
    out_of_service_on: outOfServiceOn,
    disposal_note: offService ? optionalText(record.disposal_note, "Disposal note", 2000) : "",
    data_wiped: dataWiped,
  };
}

const SORTS: Record<string, string> = {
  tag: "a.tag ASC",
  name: "a.name ASC",
  in_service: "a.in_service_on DESC NULLS LAST, a.tag ASC",
  cost: "a.acquisition_cost DESC NULLS LAST, a.tag ASC",
  location: "l.name ASC NULLS LAST, a.tag ASC",
};

export async function listAssets(filters: {
  q?: string;
  locationId?: string;
  categoryId?: string;
  status?: string;
  sort?: string;
}): Promise<Asset[]> {
  requirePostgres();
  const where: string[] = [];
  const params: unknown[] = [];
  const q = filters.q?.trim();
  if (q) {
    params.push(`%${q}%`);
    const slot = `$${params.length}`;
    where.push(`(
      a.tag ILIKE ${slot} OR a.name ILIKE ${slot} OR a.serial_number ILIKE ${slot}
      OR a.manufacturer ILIKE ${slot} OR a.model ILIKE ${slot}
      OR a.room ILIKE ${slot} OR a.custodian ILIKE ${slot}
      OR COALESCE(l.name, '') ILIKE ${slot}
    )`);
  }
  if (filters.locationId && isUuid(filters.locationId)) {
    params.push(filters.locationId);
    where.push(`a.location_id = $${params.length}`);
  }
  if (filters.categoryId && isUuid(filters.categoryId)) {
    params.push(filters.categoryId);
    where.push(`a.category_id = $${params.length}`);
  }
  if (filters.status && filters.status !== "all" && isAssetStatus(filters.status)) {
    params.push(filters.status);
    where.push(`a.status = $${params.length}`);
  } else if (!q && filters.status !== "all") {
    where.push(`(a.status <> 'disposed' OR (a.phi_device AND NOT a.data_wiped))`);
  }
  const order = SORTS[filters.sort || ""] || SORTS.tag;
  const sql = `${ASSET_SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY ${order} LIMIT 2000`;
  const rows = await query(sql, params);
  return rows.map((row) => serializeRow<Asset>(row));
}

export async function getAsset(id: string): Promise<Asset | null> {
  requirePostgres();
  if (!isUuid(id)) return null;
  const rows = await query(`${ASSET_SELECT} WHERE a.id = $1`, [id]);
  return rows[0] ? serializeRow<Asset>(rows[0]) : null;
}

export async function setAssetPhoto(id: string, photoKey: string, actor: string): Promise<Asset | null> {
  requirePostgres();
  if (!isUuid(id)) return null;
  let found = false;
  try {
    await withTransaction(async (client) => {
      const current = await client.query<{ photo_key: string }>(
        `SELECT photo_key FROM assets WHERE id = $1 FOR UPDATE`,
        [id]
      );
      if (!current.rowCount) return;
      found = true;
      const previous = current.rows[0]?.photo_key || "";
      if (previous === photoKey) return;
      await client.query(
        `UPDATE assets SET photo_key = $2, updated_by = $3, updated_at = now() WHERE id = $1`,
        [id, photoKey, actor]
      );
      await insertEvent(
        client,
        id,
        "edited",
        photoKey ? "Added a photo." : "Removed the photo.",
        actor
      );
    });
  } catch (error) {
    friendlyDbError(error);
  }
  return found ? getAsset(id) : null;
}

export async function listAssetEvents(assetId: string): Promise<AssetEvent[]> {
  requirePostgres();
  if (!isUuid(assetId)) return [];
  const rows = await query(
    `SELECT id, asset_id, kind, summary, actor, created_at
       FROM asset_events
      WHERE asset_id = $1
      ORDER BY created_at DESC
      LIMIT 100`,
    [assetId]
  );
  return rows.map((row) => serializeRow<AssetEvent>(row));
}

async function insertEvent(
  client: PoolClient,
  assetId: string,
  kind: string,
  summary: string,
  actor: string | null
) {
  await client.query(
    `INSERT INTO asset_events (asset_id, kind, summary, actor) VALUES ($1, $2, $3, $4)`,
    [assetId, kind, summary, actor]
  );
}

function assetParams(id: string, input: AssetInput, actor: string, creating: boolean) {
  return [
    id,
    input.tag,
    input.name,
    input.category_id,
    input.location_id,
    input.room,
    input.custodian,
    input.manufacturer,
    input.model,
    input.serial_number,
    input.quantity,
    input.status,
    input.condition,
    input.ownership,
    input.acquisition_cost,
    input.salvage_value,
    input.acquired_on,
    input.in_service_on,
    input.useful_life_months,
    input.depreciation_method,
    input.capitalized,
    input.vendor_name,
    input.warranty_ends_on,
    input.phi_device,
    input.service_interval_months,
    input.last_service_on,
    input.lease_ends_on,
    input.replace_on,
    input.notes,
    input.out_of_service_on,
    input.disposal_note,
    input.data_wiped,
    actor,
    creating ? actor : null,
  ];
}

export async function createAsset(input: AssetInput, actor: string): Promise<Asset> {
  requirePostgres();
  const id = randomUUID();
  try {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO assets (
            id, tag, name, category_id, location_id, room, custodian,
            manufacturer, model, serial_number, quantity, status, condition, ownership,
            acquisition_cost, salvage_value, acquired_on, in_service_on, useful_life_months,
            depreciation_method, capitalized, vendor_name, warranty_ends_on,
            phi_device, service_interval_months, last_service_on, lease_ends_on, replace_on,
            notes, out_of_service_on, disposal_note, data_wiped, updated_by, created_by
         ) VALUES (
            $1, $2, $3, $4, $5, $6, $7,
            $8, $9, $10, $11, $12, $13, $14,
            $15, $16, $17, $18, $19,
            $20, $21, $22, $23,
            $24, $25, $26, $27, $28,
            $29, $30, $31, $32, $33, $34
         )`,
        assetParams(id, input, actor, true)
      );
      await insertEvent(client, id, "created", `Added ${input.name} (${input.tag}).`, actor);
    });
  } catch (error) {
    friendlyDbError(error);
  }
  const asset = await getAsset(id);
  if (!asset) throw new Error("Asset was not saved.");
  return asset;
}

function same(left: unknown, right: unknown): boolean {
  return left === right || (left == null && right == null);
}

async function placeLabel(client: PoolClient, locationId: string | null, room: string): Promise<string> {
  let name = "Unassigned";
  if (locationId) {
    const result = await client.query<{ name: string }>(
      `SELECT name FROM asset_locations WHERE id = $1`,
      [locationId]
    );
    name = result.rows[0]?.name || "Unknown location";
  }
  return room ? `${name}, ${room}` : name;
}

export async function updateAsset(id: string, input: AssetInput, actor: string): Promise<Asset> {
  requirePostgres();
  if (!isUuid(id)) throw new Error("Asset not found.");
  try {
    await withTransaction(async (client) => {
      const current = await client.query(`${ASSET_SELECT} WHERE a.id = $1 FOR UPDATE OF a`, [id]);
      const before = current.rows[0] ? serializeRow<Asset>(current.rows[0]) : null;
      if (!before) throw new Error("Asset not found.");
      await client.query(
        `UPDATE assets SET
            tag = $2, name = $3, category_id = $4, location_id = $5, room = $6, custodian = $7,
            manufacturer = $8, model = $9, serial_number = $10, quantity = $11, status = $12,
            condition = $13, ownership = $14, acquisition_cost = $15, salvage_value = $16,
            acquired_on = $17, in_service_on = $18, useful_life_months = $19,
            depreciation_method = $20, capitalized = $21, vendor_name = $22,
            warranty_ends_on = $23, phi_device = $24, service_interval_months = $25,
            last_service_on = $26, lease_ends_on = $27, replace_on = $28, notes = $29,
            out_of_service_on = $30, disposal_note = $31, data_wiped = $32,
            updated_by = $33, updated_at = now()
          WHERE id = $1`,
        assetParams(id, input, actor, false).slice(0, 33)
      );

      if (before.location_id !== input.location_id || before.room !== input.room) {
        const from = await placeLabel(client, before.location_id, before.room);
        const to = await placeLabel(client, input.location_id, input.room);
        await insertEvent(client, id, "moved", `Moved from ${from} to ${to}.`, actor);
      }
      if (before.status !== input.status) {
        let summary = `Status changed from ${assetStatusLabel(before.status)} to ${assetStatusLabel(input.status)}.`;
        if (input.out_of_service_on) summary += ` Out of service ${formatLongDate(input.out_of_service_on)}.`;
        if (input.data_wiped) summary += " Data wipe confirmed.";
        if (input.disposal_note) summary += ` ${input.disposal_note}`;
        await insertEvent(client, id, "status", summary, actor);
      }
      if (before.last_service_on !== input.last_service_on && input.last_service_on) {
        await insertEvent(
          client,
          id,
          "service",
          `Service recorded for ${formatLongDate(input.last_service_on)}.`,
          actor
        );
      }
      const details: Array<[string, unknown, unknown]> = [
        ["name", before.name, input.name],
        ["tag", before.tag, input.tag],
        ["category", before.category_id, input.category_id],
        ["custodian", before.custodian, input.custodian],
        ["manufacturer", before.manufacturer, input.manufacturer],
        ["model", before.model, input.model],
        ["serial number", before.serial_number, input.serial_number],
        ["quantity", before.quantity, input.quantity],
        ["condition", before.condition, input.condition],
        ["ownership", before.ownership, input.ownership],
        ["cost", before.acquisition_cost, input.acquisition_cost],
        ["salvage value", before.salvage_value, input.salvage_value],
        ["purchase date", before.acquired_on, input.acquired_on],
        ["in-service date", before.in_service_on, input.in_service_on],
        ["useful life", before.useful_life_months, input.useful_life_months],
        ["depreciation", before.capitalized, input.capitalized],
        ["vendor", before.vendor_name, input.vendor_name],
        ["warranty", before.warranty_ends_on, input.warranty_ends_on],
        ["patient-data flag", before.phi_device, input.phi_device],
        ["service interval", before.service_interval_months, input.service_interval_months],
        ["lease end", before.lease_ends_on, input.lease_ends_on],
        ["planned replacement", before.replace_on, input.replace_on],
        ["notes", before.notes, input.notes],
      ];
      if (before.status === input.status) {
        details.push(
          ["out of service", before.out_of_service_on, input.out_of_service_on],
          ["what happened", before.disposal_note, input.disposal_note],
          ["data wipe", before.data_wiped, input.data_wiped]
        );
      }
      const changed = details.filter(([, left, right]) => !same(left, right)).map(([label]) => label);
      if (changed.length) {
        const shown = changed.slice(0, 4).join(", ");
        const extra = changed.length > 4 ? `, and ${changed.length - 4} more` : "";
        await insertEvent(client, id, "edited", `Updated ${shown}${extra}.`, actor);
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Asset not found.") throw error;
    friendlyDbError(error);
  }
  const asset = await getAsset(id);
  if (!asset) throw new Error("Asset not found.");
  return asset;
}

export async function addAssetNote(id: string, note: string, actor: string): Promise<void> {
  requirePostgres();
  const summary = note.trim();
  if (!summary) throw new Error("Note is required.");
  if (summary.length > 2000) throw new Error("Note is too long.");
  if (!isUuid(id)) throw new Error("Asset not found.");
  await withTransaction(async (client) => {
    const existing = await client.query(`SELECT id FROM assets WHERE id = $1`, [id]);
    if (!existing.rows[0]) throw new Error("Asset not found.");
    await insertEvent(client, id, "note", summary, actor);
  });
}

export async function recordAssetService(
  id: string,
  serviceOn: string,
  note: string,
  actor: string
): Promise<Asset> {
  requirePostgres();
  const serviceDate = optionalDate(serviceOn, "Service date");
  if (!serviceDate) throw new Error("Service date is required.");
  const extra = note.trim();
  if (extra.length > 2000) throw new Error("Note is too long.");
  if (!isUuid(id)) throw new Error("Asset not found.");
  try {
    await withTransaction(async (client) => {
      const existing = await client.query<{ last_service_on: Date | string | null }>(
        `SELECT last_service_on FROM assets WHERE id = $1 FOR UPDATE`,
        [id]
      );
      if (!existing.rows[0]) throw new Error("Asset not found.");
      const current = existing.rows[0].last_service_on
        ? String(serializePgValue(existing.rows[0].last_service_on, "last_service_on"))
        : "";
      const next = !current || serviceDate > current ? serviceDate : current;
      await client.query(
        `UPDATE assets
            SET last_service_on = $2, updated_by = $3, updated_at = now()
          WHERE id = $1`,
        [id, next, actor]
      );
      const summary = extra
        ? `Service on ${formatLongDate(serviceDate)}. ${extra}`
        : `Service on ${formatLongDate(serviceDate)}.`;
      await insertEvent(client, id, "service", summary, actor);
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Asset not found.") throw error;
    throw error;
  }
  const asset = await getAsset(id);
  if (!asset) throw new Error("Asset not found.");
  return asset;
}

export async function nextAssetTag(locationId: string | null, categoryId: string): Promise<string> {
  requirePostgres();
  if (!isUuid(categoryId)) throw new Error("Pick a category.");
  const categories = await query<{ slug: string }>(
    `SELECT slug FROM asset_categories WHERE id = $1`,
    [categoryId]
  );
  const slug = categories[0]?.slug;
  if (!slug) throw new Error("Pick a category.");
  let code = "ALL";
  if (locationId && isUuid(locationId)) {
    const locations = await query<{ code: string }>(
      `SELECT code FROM asset_locations WHERE id = $1`,
      [locationId]
    );
    if (locations[0]?.code) code = locations[0].code;
  }
  const prefix = `${code}-${slug}`.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  const rows = await query<{ n: number }>(
    `SELECT COALESCE(MAX((substring(tag from '[0-9]+$'))::int), 0)::int AS n
       FROM assets
      WHERE tag ~ ('^' || $1 || '-[0-9]+$')`,
    [prefix]
  );
  const next = Number(rows[0]?.n || 0) + 1;
  return `${prefix}-${String(next).padStart(4, "0")}`;
}

export async function listLocations(): Promise<AssetLocation[]> {
  requirePostgres();
  const rows = await query(
    `SELECT id, name, code, address, active, sort_order, created_at, updated_at
       FROM asset_locations
      ORDER BY sort_order, name`
  );
  return rows.map((row) => serializeRow<AssetLocation>(row));
}

export async function createLocation(input: {
  name: string;
  code: string;
  address: string;
}): Promise<AssetLocation> {
  requirePostgres();
  const name = requiredText(input.name, "Location name", 120);
  const code = requiredText(input.code, "Location code", 8).toUpperCase();
  if (!/^[A-Z0-9]{2,8}$/.test(code)) {
    throw new Error("Location code should be 2–8 letters or numbers, like SEA or MAIN.");
  }
  const address = optionalText(input.address, "Address", 300);
  try {
    const rows = await query(
      `INSERT INTO asset_locations (name, code, address, sort_order)
       VALUES ($1, $2, $3, (SELECT COALESCE(MAX(sort_order), 0) + 10 FROM asset_locations))
       RETURNING id, name, code, address, active, sort_order, created_at, updated_at`,
      [name, code, address]
    );
    return serializeRow<AssetLocation>(rows[0]);
  } catch (error) {
    friendlyDbError(error);
  }
}

export async function updateLocation(
  id: string,
  input: { name: string; code: string; address: string; active: boolean }
): Promise<AssetLocation> {
  requirePostgres();
  if (!isUuid(id)) throw new Error("Location not found.");
  const name = requiredText(input.name, "Location name", 120);
  const code = requiredText(input.code, "Location code", 8).toUpperCase();
  if (!/^[A-Z0-9]{2,8}$/.test(code)) {
    throw new Error("Location code should be 2–8 letters or numbers, like SEA or MAIN.");
  }
  const address = optionalText(input.address, "Address", 300);
  try {
    const rows = await query(
      `UPDATE asset_locations
          SET name = $2, code = $3, address = $4, active = $5, updated_at = now()
        WHERE id = $1
        RETURNING id, name, code, address, active, sort_order, created_at, updated_at`,
      [id, name, code, address, input.active]
    );
    if (!rows[0]) throw new Error("Location not found.");
    return serializeRow<AssetLocation>(rows[0]);
  } catch (error) {
    if (error instanceof Error && error.message === "Location not found.") throw error;
    friendlyDbError(error);
  }
}

export async function listCategories(): Promise<AssetCategory[]> {
  requirePostgres();
  const rows = await query(
    `SELECT id, name, slug, default_life_months, phi_default, service_default,
            default_service_interval_months, active, sort_order, created_at, updated_at
       FROM asset_categories
      ORDER BY sort_order, name`
  );
  return rows.map((row) => serializeRow<AssetCategory>(row));
}

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
  return slug || "category";
}

export async function createCategory(input: {
  name: string;
  default_life_months: number;
  phi_default: boolean;
  default_service_interval_months: number | null;
}): Promise<AssetCategory> {
  requirePostgres();
  const name = requiredText(input.name, "Category name", 80);
  const life = optionalInt(input.default_life_months, "Default life", 600);
  if (!life) throw new Error("Default life is required.");
  const interval = optionalInt(input.default_service_interval_months, "Service interval", 120);
  const base = slugify(name);
  let slug = base;
  for (let n = 2; n < 50; n++) {
    const existing = await query(`SELECT 1 FROM asset_categories WHERE slug = $1`, [slug]);
    if (!existing.length) break;
    slug = `${base.slice(0, 28)}-${n}`;
  }
  try {
    const rows = await query(
      `INSERT INTO asset_categories (
          name, slug, default_life_months, phi_default, service_default,
          default_service_interval_months, sort_order
       ) VALUES (
          $1, $2, $3, $4, $5, $6,
          (SELECT COALESCE(MAX(sort_order), 0) + 10 FROM asset_categories)
       )
       RETURNING id, name, slug, default_life_months, phi_default, service_default,
                 default_service_interval_months, active, sort_order, created_at, updated_at`,
      [name, slug, life, Boolean(input.phi_default), interval != null, interval]
    );
    return serializeRow<AssetCategory>(rows[0]);
  } catch (error) {
    friendlyDbError(error);
  }
}

export async function updateCategory(
  id: string,
  input: {
    name: string;
    default_life_months: number;
    phi_default: boolean;
    default_service_interval_months: number | null;
    active: boolean;
  }
): Promise<AssetCategory> {
  requirePostgres();
  if (!isUuid(id)) throw new Error("Category not found.");
  const name = requiredText(input.name, "Category name", 80);
  const life = optionalInt(input.default_life_months, "Default life", 600);
  if (!life) throw new Error("Default life is required.");
  const interval = optionalInt(input.default_service_interval_months, "Service interval", 120);
  const rows = await query(
    `UPDATE asset_categories
        SET name = $2,
            default_life_months = $3,
            phi_default = $4,
            service_default = $5,
            default_service_interval_months = $6,
            active = $7,
            updated_at = now()
      WHERE id = $1
      RETURNING id, name, slug, default_life_months, phi_default, service_default,
                default_service_interval_months, active, sort_order, created_at, updated_at`,
    [id, name, life, Boolean(input.phi_default), interval != null, interval, Boolean(input.active)]
  );
  if (!rows[0]) throw new Error("Category not found.");
  return serializeRow<AssetCategory>(rows[0]);
}
