-- PO numbers are tracked with the vendor, not on the asset.

ALTER TABLE assets DROP COLUMN IF EXISTS po_number;
