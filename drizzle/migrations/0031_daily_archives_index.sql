CREATE TABLE public.daily_archives (
  id text PRIMARY KEY CHECK (id ~ '^[\w-]+$'),
  range_start date NOT NULL,
  range_end date,
  drive_file_id text NOT NULL,
  file_name text NOT NULL,
  csv_name text NOT NULL,
  zip_sha256 text NOT NULL CHECK (zip_sha256 ~ '^[a-f0-9]{64}$'),
  csv_sha256 text NOT NULL CHECK (csv_sha256 ~ '^[a-f0-9]{64}$'),
  zip_bytes bigint NOT NULL CHECK (zip_bytes > 0),
  row_count bigint NOT NULL CHECK (row_count > 0),
  ticker_count integer NOT NULL CHECK (ticker_count > 0),
  first_date date NOT NULL,
  last_date date NOT NULL,
  database_rows bigint NOT NULL DEFAULT 0,
  supersedes text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  rows_in_database boolean NOT NULL DEFAULT true,
  verified_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (first_date <= last_date),
  CHECK (range_end IS NULL OR range_start <= range_end)
);
GRANT ALL ON public.daily_archives TO service_role;
ALTER TABLE public.daily_archives ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.daily_archives IS 'Index of verified daily-bar Drive archives written by the Saturday backup. A file is recorded only after it was downloaded again and its fingerprints matched. rows_in_database stays true while every archived row is still stored. Service-only.';