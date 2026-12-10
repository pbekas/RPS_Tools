-- Asset register: tagged equipment, furniture, and building systems.
-- Straight-line figures are an internal replacement estimate, not a tax schedule.

CREATE TABLE IF NOT EXISTS asset_locations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    code text NOT NULL,
    address text NOT NULL DEFAULT '',
    active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT asset_locations_code_key UNIQUE (code),
    CONSTRAINT asset_locations_code_format CHECK (code ~ '^[A-Z0-9]{2,8}$')
);

CREATE INDEX IF NOT EXISTS asset_locations_active_idx
    ON asset_locations (active, sort_order, name);

CREATE TABLE IF NOT EXISTS asset_categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    slug text NOT NULL,
    default_life_months integer NOT NULL DEFAULT 60
        CHECK (default_life_months > 0 AND default_life_months <= 600),
    phi_default boolean NOT NULL DEFAULT false,
    service_default boolean NOT NULL DEFAULT false,
    default_service_interval_months integer
        CHECK (
            default_service_interval_months IS NULL
            OR (default_service_interval_months > 0 AND default_service_interval_months <= 120)
        ),
    active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT asset_categories_slug_key UNIQUE (slug)
);

CREATE INDEX IF NOT EXISTS asset_categories_active_idx
    ON asset_categories (active, sort_order, name);

CREATE TABLE IF NOT EXISTS assets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tag text NOT NULL,
    name text NOT NULL,
    category_id uuid NOT NULL REFERENCES asset_categories(id),
    location_id uuid REFERENCES asset_locations(id),
    room text NOT NULL DEFAULT '',
    custodian text NOT NULL DEFAULT '',
    manufacturer text NOT NULL DEFAULT '',
    model text NOT NULL DEFAULT '',
    serial_number text NOT NULL DEFAULT '',
    quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0 AND quantity <= 9999),
    status text NOT NULL DEFAULT 'in_service'
        CHECK (status IN ('in_service', 'storage', 'repair', 'retired', 'disposed', 'lost')),
    condition text NOT NULL DEFAULT 'good'
        CHECK (condition IN ('new', 'good', 'fair', 'poor')),
    ownership text NOT NULL DEFAULT 'owned'
        CHECK (ownership IN ('owned', 'leased')),
    acquisition_cost numeric(12, 2)
        CHECK (acquisition_cost IS NULL OR acquisition_cost >= 0),
    salvage_value numeric(12, 2) NOT NULL DEFAULT 0
        CHECK (salvage_value >= 0),
    acquired_on date,
    in_service_on date,
    useful_life_months integer
        CHECK (useful_life_months IS NULL OR (useful_life_months > 0 AND useful_life_months <= 600)),
    depreciation_method text NOT NULL DEFAULT 'straight_line'
        CHECK (depreciation_method IN ('straight_line', 'none')),
    capitalized boolean NOT NULL DEFAULT false,
    vendor_name text NOT NULL DEFAULT '',
    po_number text NOT NULL DEFAULT '',
    warranty_ends_on date,
    phi_device boolean NOT NULL DEFAULT false,
    service_interval_months integer
        CHECK (
            service_interval_months IS NULL
            OR (service_interval_months > 0 AND service_interval_months <= 120)
        ),
    last_service_on date,
    lease_ends_on date,
    replace_on date,
    notes text NOT NULL DEFAULT '',
    out_of_service_on date,
    disposal_note text NOT NULL DEFAULT '',
    data_wiped boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    created_by text,
    updated_by text,
    CONSTRAINT assets_tag_key UNIQUE (tag),
    CONSTRAINT assets_salvage_within_cost CHECK (
        acquisition_cost IS NULL OR salvage_value <= acquisition_cost
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS assets_serial_uq
    ON assets (lower(serial_number))
    WHERE serial_number <> '';

CREATE INDEX IF NOT EXISTS assets_location_idx
    ON assets (location_id, status, tag);

CREATE INDEX IF NOT EXISTS assets_category_idx
    ON assets (category_id, status);

CREATE INDEX IF NOT EXISTS assets_status_idx
    ON assets (status, tag);

CREATE TABLE IF NOT EXISTS asset_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    kind text NOT NULL
        CHECK (kind IN ('created', 'edited', 'moved', 'status', 'service', 'note')),
    summary text NOT NULL,
    actor text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS asset_events_asset_idx
    ON asset_events (asset_id, created_at DESC);

INSERT INTO asset_categories (
    name, slug, default_life_months, phi_default, service_default,
    default_service_interval_months, sort_order
)
VALUES
    ('Furniture', 'furn', 84, false, false, NULL, 10),
    ('Clinical equipment', 'clin', 84, false, true, 12, 20),
    ('IT hardware', 'it', 48, true, false, NULL, 30),
    ('Facility / HVAC', 'hvac', 180, false, true, 6, 40),
    ('Office equipment', 'off', 60, false, false, NULL, 50)
ON CONFLICT (slug) DO NOTHING;

UPDATE users
SET modules = modules || ARRAY['assets']::text[]
WHERE lower(role) = 'admin'
  AND NOT ('assets' = ANY (modules));
