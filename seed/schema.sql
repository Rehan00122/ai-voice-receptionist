-- Demo 01: one table. Rerunnable (reset drops it).
DROP TABLE IF EXISTS intakes;
CREATE TABLE intakes (
  id            serial PRIMARY KEY,
  created_at    timestamptz NOT NULL DEFAULT now(),
  name          text NOT NULL,
  phone         text,
  email         text,
  matter_type   text NOT NULL DEFAULT 'Car accident',
  accident_date date,
  city          text,
  injured       boolean,
  represented   boolean,
  booked_slot   timestamptz,
  status        text NOT NULL DEFAULT 'New',
  summary       text,
  transcript    text,
  call_id       text UNIQUE  -- Vapi call id, lets end-of-call report attach transcript
);
-- Supabase exposes public tables via its Data API; RLS with no policies blocks that (our postgres role still has access)
ALTER TABLE intakes ENABLE ROW LEVEL SECURITY;
