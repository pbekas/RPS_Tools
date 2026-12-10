-- A photo so staff can recognize the asset without relying on the name alone.

ALTER TABLE assets
    ADD COLUMN IF NOT EXISTS photo_key text NOT NULL DEFAULT '';
