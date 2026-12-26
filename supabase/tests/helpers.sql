-- Assertions and people for the tests. Each test file runs in a transaction and rolls back.
CREATE SCHEMA test;
GRANT USAGE ON SCHEMA test TO PUBLIC;
CREATE TABLE test.results (n serial, ok boolean, name text, detail text);
GRANT ALL ON test.results TO PUBLIC; GRANT ALL ON SEQUENCE test.results_n_seq TO PUBLIC;

CREATE FUNCTION test.uid(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS
$$ SELECT md5('user:' || p)::uuid $$;

CREATE FUNCTION test.become(p text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  RESET ROLE;
  IF p IS NULL THEN
    PERFORM set_config('request.jwt.claim.sub', '', false); SET ROLE anon;
  ELSE
    PERFORM set_config('request.jwt.claim.sub', test.uid(p)::text, false); SET ROLE authenticated;
  END IF;
END $$;

CREATE FUNCTION test.ok(p_ok boolean, p_name text, p_detail text DEFAULT '') RETURNS void LANGUAGE sql AS
$$ INSERT INTO test.results (ok, name, detail) VALUES (coalesce(p_ok, false), p_name, p_detail) $$;

-- Counts the rows a statement returns or touches; refusal by a rule counts as 0.
CREATE FUNCTION test.touched(p_sql text) RETURNS int LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN EXECUTE p_sql; GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
EXCEPTION WHEN insufficient_privilege THEN RETURN 0; END $$;

CREATE FUNCTION test.can(p_sql text, p_name text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  BEGIN n := test.touched(p_sql);
  EXCEPTION WHEN OTHERS THEN PERFORM test.ok(false, 'CAN    ' || p_name, SQLERRM); RETURN; END;
  PERFORM test.ok(n > 0, 'CAN    ' || p_name);
END $$;

CREATE FUNCTION test.cannot(p_sql text, p_name text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  BEGIN n := test.touched(p_sql);
  EXCEPTION WHEN raise_exception OR check_violation THEN n := 0;
            WHEN OTHERS THEN PERFORM test.ok(false, 'CANNOT ' || p_name, 'wrong error: ' || SQLERRM); RETURN; END;
  PERFORM test.ok(n = 0, 'CANNOT ' || p_name, n || ' rows');
END $$;

INSERT INTO campuses (slug, name, allowed_domains) VALUES
  ('nd', 'Notre Dame', '{nd.example}'), ('smc', 'Saint Mary''s', '{smc.example}');
INSERT INTO buildings (id, name, campus_slug, is_system) VALUES
  (md5('b:lib')::uuid, 'Hesburgh Library', 'nd', false),
  (md5('b:gym')::uuid, 'Smith Center', 'nd', false),
  (md5('b:pd')::uuid,  'NDPD', 'nd', true),
  (md5('b:smc')::uuid, 'Trumper Hall', 'smc', false);
INSERT INTO auth.users (id, email, email_confirmed_at)
SELECT test.uid(n), e, CASE WHEN n = 'unconfirmed' THEN NULL ELSE now() END FROM (VALUES
  ('student','sam@nd.example'), ('other','ola@nd.example'), ('manager','mia@nd.example'), ('gym','gus@nd.example'),
  ('admin','ada@nd.example'), ('smcadmin','sue@smc.example'), ('new','new@nd.example'),
  ('invited','ivy@nd.example'), ('unconfirmed','una@nd.example'), ('outsider','eve@mail.example')) v(n, e);
INSERT INTO staff_invites (email, campus_slug, role, building_id) VALUES
  ('mia@nd.example', 'nd', 'building_manager', md5('b:lib')::uuid),
  ('gus@nd.example', 'nd', 'building_manager', md5('b:gym')::uuid),
  ('Ivy@nd.example', 'nd', 'building_manager', md5('b:lib')::uuid),
  ('una@nd.example', 'nd', 'campus_admin', NULL),
  ('ada@nd.example', 'nd', 'campus_admin', NULL);
INSERT INTO profiles (user_id, role, campus_slug, building_id) VALUES
  (test.uid('student'), 'student', 'nd', NULL), (test.uid('other'), 'student', 'nd', NULL),
  (test.uid('manager'), 'building_manager', 'nd', md5('b:lib')::uuid),
  (test.uid('gym'), 'building_manager', 'nd', md5('b:gym')::uuid),
  (test.uid('admin'), 'campus_admin', 'nd', NULL), (test.uid('smcadmin'), 'campus_admin', 'smc', NULL);
INSERT INTO categories (campus_slug, name, is_high_value, is_sensitive) VALUES
  ('nd','Backpack',false,false), ('nd','Headphones / Earbuds',true,false), ('nd','ID Card',false,true),
  ('nd','Water Bottle',false,false), ('nd','Other / Unclassified',false,false);
INSERT INTO items (id, description, category, building, specific_location, date_found, campus_slug, additional_notes) VALUES
  (md5('i:pack')::uuid, 'Navy blue backpack', 'Backpack', 'Hesburgh Library', '2nd floor', current_date, 'nd', 'initials inside'),
  (md5('i:pods')::uuid, 'White AirPods case', 'Headphones / Earbuds', 'Smith Center', 'Locker room', current_date, 'nd', NULL),
  (md5('i:smc')::uuid,  'Red umbrella', 'Umbrella', 'Trumper Hall', 'Entry', current_date, 'smc', NULL);
INSERT INTO pickups (item_id, owner_name, owner_email, campus_slug) VALUES
  (md5('i:pods')::uuid, 'Real Person', 'real@nd.example', 'nd');
INSERT INTO found_item_reports (id, campus_slug, building_id, reported_by_user_id, photo_url) VALUES
  (md5('r:1')::uuid, 'nd', md5('b:lib')::uuid, test.uid('student'), 'https://example.test/p.jpg');
INSERT INTO storage.objects (bucket_id, name) VALUES ('item-photos', 'nd/items/a.jpg');
