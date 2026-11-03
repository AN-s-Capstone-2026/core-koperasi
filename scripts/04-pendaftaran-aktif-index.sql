-- Allow a person to submit a new application after a terminal application,
-- while preventing concurrent active applications for the same individual.
ALTER TABLE pendaftaran_anggota
    DROP CONSTRAINT IF EXISTS pendaftaran_anggota_id_individu_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_pendaftaran_anggota_individu_aktif
    ON pendaftaran_anggota(id_individu)
    WHERE status IN ('Draft', 'Submitted', 'In_Review', 'Revision');
