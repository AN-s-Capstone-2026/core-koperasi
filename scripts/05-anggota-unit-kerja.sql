ALTER TABLE anggota
    ADD COLUMN IF NOT EXISTS id_unit_kerja INT
    REFERENCES unit_kerja(id_unit_kerja) ON DELETE SET NULL;
