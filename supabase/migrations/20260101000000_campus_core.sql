/*
  # Campus core

  `campuses`, `profiles`, `categories` and `staff_invites` were first created by
  hand in the Supabase dashboard, so the migrations could not rebuild the
  database from nothing. This file records those tables as the application uses
  them. Every statement checks before it acts: on a database that already has
  the tables it changes nothing.
*/

CREATE TABLE IF NOT EXISTS campuses (
  slug            text PRIMARY KEY,
  name            text NOT NULL,
  allowed_domains text[] NOT NULL DEFAULT '{}',
  status          text NOT NULL DEFAULT 'active',
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- The first migrations called this column `campus`; the application reads `campus_slug`.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['items','searches','item_clicks','pickups','ratings','buildings'] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = t AND column_name = 'campus')
       AND NOT EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = t AND column_name = 'campus_slug')
    THEN
      EXECUTE format('ALTER TABLE public.%I RENAME COLUMN campus TO campus_slug', t);
    END IF;
  END LOOP;
END $$;

ALTER TABLE items
  ADD COLUMN IF NOT EXISTS sensitive      boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_high_value  boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS logged_by_name text;

ALTER TABLE buildings
  ADD COLUMN IF NOT EXISTS is_system boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS profiles (
  user_id     uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role        text NOT NULL DEFAULT 'student'
              CHECK (role IN ('student', 'building_manager', 'campus_admin')),
  campus_slug text REFERENCES campuses(slug),
  building_id uuid REFERENCES buildings(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_slug   text NOT NULL REFERENCES campuses(slug),
  name          text NOT NULL,
  is_high_value boolean NOT NULL DEFAULT false,
  is_sensitive  boolean NOT NULL DEFAULT false,
  UNIQUE (campus_slug, name)
);

CREATE TABLE IF NOT EXISTS staff_invites (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email              text NOT NULL,
  campus_slug        text NOT NULL REFERENCES campuses(slug),
  role               text NOT NULL CHECK (role IN ('building_manager', 'campus_admin')),
  building_id        uuid REFERENCES buildings(id) ON DELETE CASCADE,
  invited_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at        timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email, campus_slug)
);
