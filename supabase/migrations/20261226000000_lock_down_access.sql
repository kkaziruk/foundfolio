/*
  # Lock down access

  Before this migration the rules let anyone holding the public API key, signed
  in or not, read owners' names and emails in `pickups`, edit any item, and
  delete any building or usage record. A signed-in user could also give
  themselves the campus_admin role by writing to `profiles` from the browser.

  After it:

    signed out   read campuses and buildings (the staff sign-in page needs them)
                 and submit a pilot request. Nothing else.
    student      read their own campus's items, their own reports and profile.
    manager      log, edit, move and hand over items in their own building.
    admin        the same across the campus, plus buildings, categories, staff.

  A staff role can only come from a matching row in `staff_invites`, and removing
  that row takes the role away.

  Safe to run on the live database while the current site is up: every query
  that site makes keeps working. It runs as one transaction, so it applies
  completely or not at all. The rules it replaces are saved first in
  `private.policy_backup`.
*/

BEGIN;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated;

-- ── Keep a copy of every rule we are about to replace ────────────────────────

CREATE TABLE IF NOT EXISTS private.policy_backup (
  saved_at timestamptz NOT NULL DEFAULT now(),
  schemaname name, tablename name, policyname name, permissive text,
  roles name[], cmd text, qual text, with_check text
);
REVOKE ALL ON private.policy_backup FROM PUBLIC, anon, authenticated;

INSERT INTO private.policy_backup
  (schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check)
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' OR (schemaname = 'storage' AND tablename = 'objects');

-- ── Who is asking ────────────────────────────────────────────────────────────
-- SECURITY DEFINER so that a rule on `profiles` can look at `profiles` without
-- calling itself.

CREATE OR REPLACE FUNCTION private.my_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS
$$ SELECT role::text FROM public.profiles WHERE user_id = auth.uid() $$;

CREATE OR REPLACE FUNCTION private.my_campus() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS
$$ SELECT campus_slug FROM public.profiles WHERE user_id = auth.uid() $$;

CREATE OR REPLACE FUNCTION private.my_building_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS
$$ SELECT building_id FROM public.profiles WHERE user_id = auth.uid() $$;

CREATE OR REPLACE FUNCTION private.my_building_name() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS
$$ SELECT b.name FROM public.profiles p JOIN public.buildings b ON b.id = p.building_id
   WHERE p.user_id = auth.uid() $$;

-- Only a confirmed address counts: an unconfirmed one proves nothing.
CREATE OR REPLACE FUNCTION private.my_email() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS
$$ SELECT lower(email) FROM auth.users
   WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL $$;

CREATE OR REPLACE FUNCTION private.is_admin_of(p_campus text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS
$$ SELECT coalesce(private.my_role() = 'campus_admin' AND private.my_campus() = p_campus, false) $$;

CREATE OR REPLACE FUNCTION private.is_staff_of(p_campus text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS
$$ SELECT coalesce(private.my_role() IN ('campus_admin', 'building_manager')
                   AND private.my_campus() = p_campus, false) $$;

-- Admins cover the campus. Managers cover the one building in their profile.
CREATE OR REPLACE FUNCTION private.can_manage(p_campus text, p_building text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS
$$ SELECT coalesce(private.is_admin_of(p_campus)
     OR (private.is_staff_of(p_campus) AND private.my_building_name() = p_building), false) $$;

CREATE OR REPLACE FUNCTION private.may_hold_role(p_role text, p_campus text, p_building_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS
$$
  SELECT coalesce(CASE
    WHEN p_role = 'student' THEN
      p_building_id IS NULL AND EXISTS (
        SELECT 1 FROM public.campuses c
        WHERE c.slug = p_campus AND c.status = 'active'
          AND split_part(private.my_email(), '@', 2) = ANY (c.allowed_domains))
    ELSE EXISTS (
        SELECT 1 FROM public.staff_invites i
        WHERE lower(i.email) = private.my_email()
          AND i.campus_slug = p_campus AND i.role::text = p_role
          AND i.building_id IS NOT DISTINCT FROM p_building_id)
  END, false)
$$;

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO anon, authenticated;

-- ── Clear the old rules ──────────────────────────────────────────────────────

DO $$
DECLARE t text; p record;
BEGIN
  FOREACH t IN ARRAY ARRAY['campuses','profiles','categories','staff_invites','buildings',
      'items','pickups','searches','item_clicks','ratings','found_item_reports','campus_requests'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      RAISE NOTICE 'Table % is not here; skipped.', t;
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;
  END LOOP;
END $$;

-- ── Campuses, buildings, categories ──────────────────────────────────────────

CREATE POLICY "campuses: anyone reads" ON campuses FOR SELECT USING (true);
CREATE POLICY "campuses: admin edits own" ON campuses FOR UPDATE TO authenticated
  USING (private.is_admin_of(slug)) WITH CHECK (private.is_admin_of(slug));

-- An admin may change how the desk runs, not which email domains get in.
REVOKE INSERT, UPDATE, DELETE ON campuses FROM anon, authenticated;
GRANT UPDATE (contact_email, hold_days, policy_note) ON campuses TO authenticated;

CREATE POLICY "buildings: anyone reads" ON buildings FOR SELECT USING (true);
CREATE POLICY "buildings: admin adds" ON buildings FOR INSERT TO authenticated
  WITH CHECK (private.is_admin_of(campus_slug));
CREATE POLICY "buildings: staff edit" ON buildings FOR UPDATE TO authenticated
  USING (private.is_admin_of(campus_slug)
         OR (private.is_staff_of(campus_slug) AND id = private.my_building_id()))
  WITH CHECK (private.is_admin_of(campus_slug)
         OR (private.is_staff_of(campus_slug) AND id = private.my_building_id()));
CREATE POLICY "buildings: admin deletes" ON buildings FOR DELETE TO authenticated
  USING (private.is_admin_of(campus_slug) AND NOT is_system);

-- Rules choose rows, not columns, so a trigger limits managers to the hours.
CREATE OR REPLACE FUNCTION private.guard_building_edit() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND private.my_role() = 'building_manager'
     AND (NEW.name, NEW.campus_slug, NEW.is_system) IS DISTINCT FROM (OLD.name, OLD.campus_slug, OLD.is_system)
  THEN
    RAISE EXCEPTION 'Building managers can change opening hours only' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_building_edit ON buildings;
CREATE TRIGGER guard_building_edit BEFORE UPDATE ON buildings
  FOR EACH ROW EXECUTE FUNCTION private.guard_building_edit();

CREATE POLICY "categories: members read" ON categories FOR SELECT TO authenticated
  USING (campus_slug = private.my_campus());
CREATE POLICY "categories: admin writes" ON categories FOR ALL TO authenticated
  USING (private.is_admin_of(campus_slug)) WITH CHECK (private.is_admin_of(campus_slug));

-- ── People ───────────────────────────────────────────────────────────────────

CREATE POLICY "profiles: read own" ON profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "profiles: admin reads campus" ON profiles FOR SELECT TO authenticated
  USING (private.is_admin_of(campus_slug));
CREATE POLICY "profiles: create own" ON profiles FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND private.may_hold_role(role::text, campus_slug, building_id));
CREATE POLICY "profiles: update own" ON profiles FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND private.may_hold_role(role::text, campus_slug, building_id));

CREATE POLICY "invites: read own" ON staff_invites FOR SELECT TO authenticated
  USING (lower(email) = private.my_email());
CREATE POLICY "invites: admin manages" ON staff_invites FOR ALL TO authenticated
  USING (private.is_admin_of(campus_slug)) WITH CHECK (private.is_admin_of(campus_slug));

-- Removing someone from the staff list used to leave their access in place.
CREATE OR REPLACE FUNCTION private.revoke_staff_role() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.profiles p SET role = 'student', building_id = NULL
  FROM auth.users u
  WHERE u.id = p.user_id AND lower(u.email) = lower(OLD.email)
    AND p.campus_slug = OLD.campus_slug AND p.role::text = OLD.role::text;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS revoke_staff_role ON staff_invites;
CREATE TRIGGER revoke_staff_role AFTER DELETE ON staff_invites
  FOR EACH ROW EXECUTE FUNCTION private.revoke_staff_role();

-- ── Items and hand-overs ─────────────────────────────────────────────────────

CREATE POLICY "items: members read" ON items FOR SELECT TO authenticated
  USING (campus_slug = private.my_campus());
CREATE POLICY "items: staff log" ON items FOR INSERT TO authenticated
  WITH CHECK (private.can_manage(campus_slug, building));
-- A manager may send an item to another building, so only the campus is checked after.
CREATE POLICY "items: staff edit" ON items FOR UPDATE TO authenticated
  USING (private.can_manage(campus_slug, building))
  WITH CHECK (private.is_staff_of(campus_slug));
CREATE POLICY "items: staff delete" ON items FOR DELETE TO authenticated
  USING (private.can_manage(campus_slug, building));

-- Names and emails of owners. Append-only from the app: no update, no delete.
CREATE POLICY "pickups: staff read" ON pickups FOR SELECT TO authenticated
  USING (private.is_staff_of(campus_slug));
CREATE POLICY "pickups: staff record" ON pickups FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM items i WHERE i.id = item_id
                      AND i.campus_slug = pickups.campus_slug
                      AND private.can_manage(i.campus_slug, i.building)));

-- ── Usage records ────────────────────────────────────────────────────────────

DO $$
DECLARE t text; col text;
BEGIN
  FOREACH t IN ARRAY ARRAY['searches','item_clicks','ratings'] LOOP
    SELECT column_name INTO col FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t AND column_name IN ('campus_slug', 'campus')
      ORDER BY column_name DESC LIMIT 1;
    IF col IS NULL THEN CONTINUE; END IF;
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%I = private.my_campus())',
                   t || ': members add', t, col);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (private.is_staff_of(%I))',
                   t || ': staff read', t, col);
  END LOOP;
END $$;

-- ── Student reports and pilot requests ───────────────────────────────────────

-- No insert rule: reports arrive through the submit-found-report function,
-- which applies the rate limit. A direct insert would skip it.
CREATE POLICY "reports: read own" ON found_item_reports FOR SELECT TO authenticated
  USING (reported_by_user_id = auth.uid());
CREATE POLICY "reports: staff read" ON found_item_reports FOR SELECT TO authenticated
  USING (private.is_admin_of(campus_slug)
         OR (private.is_staff_of(campus_slug) AND building_id = private.my_building_id()));
CREATE POLICY "reports: staff review" ON found_item_reports FOR UPDATE TO authenticated
  USING (private.is_admin_of(campus_slug)
         OR (private.is_staff_of(campus_slug) AND building_id = private.my_building_id()))
  WITH CHECK (private.is_admin_of(campus_slug)
         OR (private.is_staff_of(campus_slug) AND building_id = private.my_building_id()));

DO $$ BEGIN
  IF to_regclass('public.campus_requests') IS NOT NULL THEN
    CREATE POLICY "requests: anyone submits" ON campus_requests FOR INSERT TO anon, authenticated
      WITH CHECK (status = 'pending' AND length(university_name) <= 200 AND length(contact_name) <= 120
                  AND length(contact_email) <= 200 AND length(coalesce(notes, '')) <= 4000);
  END IF;
END $$;

-- ── Statistics are for signed-in staff ───────────────────────────────────────

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
           JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname LIKE 'analytics\_%' LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
  END LOOP;
END $$;

-- ── Photos ───────────────────────────────────────────────────────────────────
-- Paths are `<campus>/items/…` for staff and `found-reports/<campus>/…` for students.

DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies
           WHERE schemaname = 'storage' AND tablename = 'objects'
             AND (coalesce(qual, '') || coalesce(with_check, '')) LIKE '%item-photos%' LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', p.policyname);
  END LOOP;

  CREATE POLICY "item photos: anyone reads" ON storage.objects FOR SELECT
    USING (bucket_id = 'item-photos');
  CREATE POLICY "item photos: staff upload" ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'item-photos' AND private.is_staff_of(split_part(name, '/', 1))
                AND split_part(name, '/', 2) = 'items');
  CREATE POLICY "item photos: students upload reports" ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'item-photos' AND split_part(name, '/', 1) = 'found-reports'
                AND split_part(name, '/', 2) = private.my_campus());
  CREATE POLICY "item photos: staff delete" ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'item-photos' AND (private.is_staff_of(split_part(name, '/', 1))
           OR (split_part(name, '/', 1) = 'found-reports' AND private.is_staff_of(split_part(name, '/', 2)))));
EXCEPTION WHEN insufficient_privilege OR undefined_table THEN
  RAISE WARNING 'Photo rules were not changed (%). Set them under Storage > Policies.', SQLERRM;
END $$;

COMMIT;

-- What is still open to everyone. Expect only: campuses and buildings (read),
-- campus_requests (insert), item photos (read). Anything else is a table this
-- file does not know about and should be looked at.
SELECT schemaname, tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
  AND (roles && ARRAY['public', 'anon']::name[] OR qual = 'true' OR with_check = 'true')
ORDER BY 1, 2, 3;
