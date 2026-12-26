/*
  # Ranked search, lost-item alerts, claims and item history

  Ships together with the version of the site that uses it. Run after
  20261226000000_lock_down_access.sql.

  1. search_items        ranks by how well an item fits the description, and
                         understands synonyms, colours and typos
  2. lost_reports        a student describes what they lost once; every item
                         logged later is compared with it
  3. claims              the student says what only the owner would know, staff
                         decide, and the hand-over is one transaction
  4. item_events         who logged, edited, moved or handed over each item
  5. campus_overview     one call for the whole insights screen

  Students no longer read `items` directly. They get the public columns through
  search_items and get_item, so staff notes and exact locations stay with staff.
*/

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA extensions;

ALTER TABLE campuses ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'America/Indiana/Indianapolis';
ALTER TABLE searches ADD COLUMN IF NOT EXISTS result_count integer;

CREATE OR REPLACE FUNCTION private.today(p_campus text) RETURNS date
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS
$$ SELECT (now() AT TIME ZONE coalesce((SELECT timezone FROM public.campuses WHERE slug = p_campus), 'UTC'))::date $$;

CREATE OR REPLACE FUNCTION private.my_name() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS
$$ SELECT coalesce(nullif(raw_user_meta_data->>'full_name', ''), email) FROM auth.users WHERE id = auth.uid() $$;

-- ═══ 1. Search ═══════════════════════════════════════════════════════════════
-- src/lib/match.ts is the same algorithm for the demo. supabase/tests/match_cases.json
-- holds the shared cases that both must pass.

CREATE TABLE IF NOT EXISTS private.synonyms (term text PRIMARY KEY, family text NOT NULL, is_colour boolean NOT NULL DEFAULT false);
TRUNCATE private.synonyms;
INSERT INTO private.synonyms (term, family, is_colour)
SELECT t, split_part(line, ':', 1), left(line, 1) = '#' FROM unnest(ARRAY[
  'earbud:airpod earbud earphone headphone headset',
  'bottle:bottle flask hydroflask nalgene stanley thermos tumbler yeti',
  'backpack:backpack bookbag jansport rucksack',
  'hoodie:crewneck hoodie pullover sweater sweatshirt',
  'jacket:coat fleece jacket parka windbreaker',
  'phone:android cellphone iphone phone smartphone',
  'laptop:chromebook computer laptop macbook',
  'tablet:ipad tablet',
  'glasses:eyeglasse glasse spectacle sunglasse',
  'wallet:billfold cardholder wallet',
  'id:id licence license',
  'key:fob key keychain keyring',
  'charger:adapter cable charger cord dongle',
  'watch:fitbit garmin smartwatch watch',
  'hat:beanie cap hat',
  'glove:glove mitten',
  'notebook:binder journal notebook planner',
  'jewelry:bracelet earring jewelry necklace ring',
  '#black:black', '#white:cream white', '#gray:gray grey silver', '#blue:blue navy teal',
  '#red:burgundy maroon red', '#green:green olive', '#yellow:gold yellow', '#orange:orange',
  '#purple:purple violet', '#pink:pink', '#brown:beige brown tan'
]) AS line, unnest(string_to_array(split_part(line, ':', 2), ' ')) AS t;

CREATE OR REPLACE FUNCTION private.terms(p_text text) RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT coalesce(array_agg(DISTINCT CASE WHEN length(w) > 3 AND w LIKE '%s' AND w NOT LIKE '%ss' THEN left(w, -1) ELSE w END), '{}')
  FROM regexp_split_to_table(lower(coalesce(p_text, '')), '[^a-z0-9]+') AS w
  WHERE length(w) >= 2 AND w <> ALL (ARRAY['an','and','at','brand','color','colour','for','found','from','has','have',
    'in','is','it','item','left','lost','missing','my','near','of','on','or','other','pair','small','large','some','the','to',
    'unclassified','was','with'])
$$;

-- How well one searched word is answered by one word on the item, 0 to 1.
CREATE OR REPLACE FUNCTION private.term_score(q text, d text) RETURNS real
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN q = d THEN 1.0
    WHEN EXISTS (SELECT 1 FROM private.synonyms a JOIN private.synonyms b USING (family) WHERE a.term = q AND b.term = d) THEN 0.85
    WHEN length(q) >= 3 AND starts_with(d, q) THEN 0.8
    WHEN length(q) >= 4 AND extensions.similarity(q, d) >= 0.45 THEN 0.7 * extensions.similarity(q, d)
    ELSE 0 END::real
$$;

-- Share of the searched words the item answers. Colours count half, a clashing
-- colour costs a fifth, and a colour alone is never a match when a thing was named.
CREATE OR REPLACE FUNCTION private.coverage(q text[], d text[]) RETURNS real
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH best AS (
    SELECT t, EXISTS (SELECT 1 FROM private.synonyms s WHERE s.term = t AND s.is_colour) AS colour,
           coalesce((SELECT max(private.term_score(t, w)) FROM unnest(d) w), 0) AS s
    FROM unnest(q) t
  ), sums AS (
    SELECT sum(s * CASE WHEN colour THEN 0.5 ELSE 1 END) / nullif(sum(CASE WHEN colour THEN 0.5 ELSE 1 END), 0) AS base,
           bool_or(NOT colour) AS names_thing, coalesce(max(s) FILTER (WHERE NOT colour), 0) > 0 AS thing_hit,
           bool_or(colour) AS names_colour, coalesce(max(s) FILTER (WHERE colour), 0) > 0 AS colour_hit
    FROM best
  )
  SELECT CASE
    WHEN base IS NULL OR (names_thing AND NOT thing_hit) THEN 0
    WHEN names_colour AND NOT colour_hit
         AND EXISTS (SELECT 1 FROM private.synonyms s WHERE s.is_colour AND s.term = ANY (d)) THEN base * 0.8
    ELSE base END::real
  FROM sums
$$;

-- Alerts compare two descriptions of the same thing, so both directions count.
CREATE OR REPLACE FUNCTION private.likeness(a text[], b text[]) RETURNS real
LANGUAGE sql STABLE SET search_path = '' AS
$$ SELECT ((private.coverage(a, b) + private.coverage(b, a)) / 2)::real $$;

ALTER TABLE items
  ADD COLUMN IF NOT EXISTS search_terms text[] GENERATED ALWAYS AS (private.terms(description || ' ' || category)) STORED,
  ADD COLUMN IF NOT EXISTS tag text GENERATED ALWAYS AS (upper(left(id::text, 6))) STORED;
CREATE INDEX IF NOT EXISTS idx_items_search_terms ON items USING gin (search_terms);
CREATE INDEX IF NOT EXISTS idx_items_campus_status ON items (campus_slug, status, date_found DESC);

DROP TYPE IF EXISTS public.public_item CASCADE;
CREATE TYPE public.public_item AS (
  id uuid, tag text, description text, category text, building text, date_found date,
  photo_url text, sensitive boolean, status text, score real);

CREATE OR REPLACE FUNCTION private.to_public(i public.items, p_score real) RETURNS public.public_item
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT ROW(i.id, i.tag, i.description, i.category, i.building, i.date_found,
             CASE WHEN i.sensitive THEN NULL ELSE i.photo_url END, i.sensitive, i.status, p_score)::public.public_item
$$;

CREATE OR REPLACE FUNCTION public.search_items(
  p_query text DEFAULT '', p_category text DEFAULT NULL, p_building text DEFAULT NULL,
  p_since date DEFAULT NULL, p_log boolean DEFAULT false, p_limit integer DEFAULT 60)
RETURNS SETOF public.public_item
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_campus text := private.my_campus();
  v_terms  text[] := private.terms(left(p_query, 200));
  v_code   text := upper(regexp_replace(coalesce(p_query, ''), '[^0-9a-zA-Z]', '', 'g'));
  v_colours text[] := ARRAY(SELECT term FROM private.synonyms WHERE is_colour);
  v_count  integer;
BEGIN
  IF v_campus IS NULL THEN RAISE EXCEPTION 'Sign in to search' USING ERRCODE = '42501'; END IF;

  IF v_terms = '{}' THEN
    RETURN QUERY SELECT (private.to_public(i, 0)).* FROM public.items i
      WHERE i.campus_slug = v_campus AND i.status = 'available'
        AND (p_category IS NULL OR i.category = p_category)
        AND (p_building IS NULL OR i.building = p_building)
        AND (p_since IS NULL OR i.date_found >= p_since)
      ORDER BY i.date_found DESC, i.created_at DESC LIMIT least(p_limit, 100);
    RETURN;
  END IF;

  -- The same score as private.coverage, worked out for all items at once: each
  -- searched word is compared with the campus's vocabulary, not with every item.
  RETURN QUERY
  WITH pool AS MATERIALIZED (
    SELECT i.id, i.search_terms, i.tag FROM public.items i
    WHERE i.campus_slug = v_campus AND i.status = 'available'
      AND (p_category IS NULL OR i.category = p_category)
      AND (p_building IS NULL OR i.building = p_building)
      AND (p_since IS NULL OR i.date_found >= p_since)
  ), asked AS MATERIALIZED (
    SELECT t, s.family, coalesce(s.is_colour, false) AS colour, CASE WHEN s.is_colour THEN 0.5 ELSE 1 END AS weight
    FROM unnest(v_terms) t LEFT JOIN private.synonyms s ON s.term = t
  ), pairs AS MATERIALIZED (
    SELECT p.id, p.search_terms, w FROM pool p, unnest(p.search_terms) w
  ), words AS MATERIALIZED (
    SELECT v.w, s.family FROM (SELECT DISTINCT w FROM pairs) v LEFT JOIN private.synonyms s ON s.term = v.w
  ), hits AS MATERIALIZED (
    SELECT * FROM (
      SELECT a.t, a.colour, a.weight, v.w, CASE
          WHEN a.t = v.w THEN 1.0
          WHEN a.family = v.family THEN 0.85
          WHEN length(a.t) >= 3 AND starts_with(v.w, a.t) THEN 0.8
          WHEN length(a.t) >= 4 AND extensions.similarity(a.t, v.w) >= 0.45 THEN 0.7 * extensions.similarity(a.t, v.w)
          ELSE 0 END AS s
      FROM asked a CROSS JOIN words v) h
    WHERE h.s > 0
  ), best AS (
    SELECT p.id, p.search_terms, h.t, h.colour, h.weight, max(h.s) AS s
    FROM pairs p JOIN hits h USING (w) GROUP BY 1, 2, 3, 4, 5
  ), scored AS (
    SELECT b.id, (sum(b.s * b.weight) / (SELECT sum(weight) FROM asked)
             * CASE WHEN NOT bool_or(b.colour) AND EXISTS (SELECT 1 FROM asked WHERE colour)
                     AND b.search_terms && v_colours
               THEN 0.8 ELSE 1 END)::real AS s
    FROM best b GROUP BY b.id, b.search_terms
    HAVING bool_or(NOT b.colour) OR NOT EXISTS (SELECT 1 FROM asked WHERE NOT colour)
    UNION ALL
    SELECT p.id, 2::real FROM pool p WHERE p.tag = v_code
  ), top AS (
    SELECT id, max(s) AS s FROM scored WHERE s >= 0.15 GROUP BY id
  )
  SELECT (private.to_public(i, t.s)).* FROM top t JOIN public.items i ON i.id = t.id
  ORDER BY t.s DESC, i.date_found DESC, i.id LIMIT least(p_limit, 100);
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF p_log THEN
    INSERT INTO public.searches (search_term, campus_slug, result_count)
    VALUES (left(lower(btrim(p_query)), 200), v_campus, v_count);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.get_item(p_id uuid) RETURNS SETOF public.public_item
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (private.to_public(i, 0)).* FROM public.items i WHERE i.id = p_id AND i.campus_slug = private.my_campus()
$$;

-- ═══ 2. Lost-item alerts ═════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS lost_reports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_slug  text NOT NULL,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description  text NOT NULL CHECK (length(btrim(description)) BETWEEN 3 AND 300),
  category     text,
  last_seen    text CHECK (length(last_seen) <= 200),
  lost_on      date NOT NULL,
  status       text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  search_terms text[] GENERATED ALWAYS AS (private.terms(description || ' ' || coalesce(category, ''))) STORED
);
CREATE INDEX IF NOT EXISTS idx_lost_reports_open ON lost_reports (campus_slug) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_lost_reports_user ON lost_reports (user_id);

CREATE TABLE IF NOT EXISTS lost_matches (
  lost_report_id uuid NOT NULL REFERENCES lost_reports(id) ON DELETE CASCADE,
  item_id        uuid NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  score          real NOT NULL,
  state          text NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'seen', 'dismissed')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lost_report_id, item_id)
);

ALTER TABLE lost_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE lost_matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lost: read own" ON lost_reports FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON lost_reports, lost_matches FROM anon, authenticated;

-- An item found before the day it was lost cannot be the one, give or take a day.
CREATE OR REPLACE FUNCTION private.match_item() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.lost_matches (lost_report_id, item_id, score)
  SELECT l.id, NEW.id, m.s FROM public.lost_reports l
  CROSS JOIN LATERAL (SELECT private.likeness(l.search_terms, NEW.search_terms) AS s) m
  WHERE l.campus_slug = NEW.campus_slug AND l.status = 'open' AND NEW.status = 'available'
    AND NEW.date_found >= l.lost_on - 1 AND m.s >= 0.6
  ON CONFLICT (lost_report_id, item_id) DO UPDATE SET score = excluded.score;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS match_item ON items;
CREATE TRIGGER match_item AFTER INSERT OR UPDATE OF description, category, status ON items
  FOR EACH ROW EXECUTE FUNCTION private.match_item();

CREATE OR REPLACE FUNCTION public.create_lost_report(
  p_description text, p_category text, p_last_seen text, p_lost_on date) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.lost_reports; v_campus text := private.my_campus();
BEGIN
  IF v_campus IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  IF (SELECT count(*) FROM public.lost_reports WHERE user_id = auth.uid() AND status = 'open') >= 10 THEN
    RAISE EXCEPTION 'You are already watching for 10 items. Stop watching one to add another.';
  END IF;
  INSERT INTO public.lost_reports (campus_slug, user_id, description, category, last_seen, lost_on)
  VALUES (v_campus, auth.uid(), btrim(p_description), nullif(p_category, ''), nullif(btrim(p_last_seen), ''),
          least(p_lost_on, private.today(v_campus)))
  RETURNING * INTO v;
  INSERT INTO public.lost_matches (lost_report_id, item_id, score)
  SELECT v.id, i.id, m.s FROM public.items i
  CROSS JOIN LATERAL (SELECT private.likeness(v.search_terms, i.search_terms) AS s) m
  WHERE i.campus_slug = v_campus AND i.status = 'available' AND i.date_found >= v.lost_on - 1 AND m.s >= 0.6;
  RETURN v.id;
END $$;

CREATE OR REPLACE FUNCTION public.my_lost_reports() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'description', l.description, 'category', l.category, 'last_seen', l.last_seen,
    'lost_on', l.lost_on, 'status', l.status, 'created_at', l.created_at,
    'matches', (SELECT coalesce(jsonb_agg(jsonb_build_object('state', m.state, 'item', to_jsonb(private.to_public(i, m.score)))
                                ORDER BY m.score DESC, i.date_found DESC), '[]')
                FROM public.lost_matches m JOIN public.items i ON i.id = m.item_id
                WHERE m.lost_report_id = l.id AND m.state <> 'dismissed' AND i.status = 'available'))
    ORDER BY l.status DESC, l.created_at DESC), '[]')
  FROM public.lost_reports l WHERE l.user_id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.close_lost_report(p_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS
$$ UPDATE public.lost_reports SET status = 'closed' WHERE id = p_id AND user_id = auth.uid() $$;

CREATE OR REPLACE FUNCTION public.mark_match(p_report uuid, p_item uuid, p_state text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.lost_matches m SET state = p_state
  FROM public.lost_reports l
  WHERE l.id = m.lost_report_id AND l.user_id = auth.uid() AND l.id = p_report
    AND m.item_id = p_item AND p_state IN ('seen', 'dismissed') $$;

-- Staff see what students described, never who they are.
CREATE OR REPLACE FUNCTION public.people_looking_for(p_item uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('description', l.description, 'last_seen', l.last_seen,
                                               'lost_on', l.lost_on, 'score', m.score) ORDER BY m.score DESC), '[]')
  FROM public.lost_matches m JOIN public.lost_reports l ON l.id = m.lost_report_id
  JOIN public.items i ON i.id = m.item_id
  WHERE i.id = p_item AND l.status = 'open' AND m.state <> 'dismissed' AND private.is_staff_of(i.campus_slug)
$$;

-- ═══ 3. Item history ═════════════════════════════════════════════════════════
-- No foreign key to items: the record of a deleted item is the one worth keeping.

CREATE TABLE IF NOT EXISTS item_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id     uuid NOT NULL,
  campus_slug text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('logged', 'edited', 'moved', 'handed_over', 'returned_to_desk', 'deleted')),
  actor_id    uuid,
  actor_name  text,
  detail      jsonb NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_item_events_item ON item_events (item_id, id DESC);
ALTER TABLE item_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "events: staff read" ON item_events FOR SELECT TO authenticated USING (private.is_staff_of(campus_slug));
REVOKE INSERT, UPDATE, DELETE ON item_events FROM anon, authenticated;

CREATE OR REPLACE FUNCTION private.record_item_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.items; v_kind text; v_detail jsonb := '{}'; v_fields text[];
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    v_kind := 'logged'; v_detail := jsonb_build_object('building', r.building);
  ELSIF TG_OP = 'DELETE' THEN
    v_kind := 'deleted'; v_detail := jsonb_build_object('description', r.description, 'tag', r.tag);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    v_kind := CASE WHEN NEW.status = 'picked_up' THEN 'handed_over' ELSE 'returned_to_desk' END;
  ELSIF NEW.building IS DISTINCT FROM OLD.building THEN
    v_kind := 'moved'; v_detail := jsonb_build_object('from', OLD.building, 'to', NEW.building, 'spot', NEW.specific_location);
  ELSE
    SELECT array_agg(n.key ORDER BY n.key) INTO v_fields
    FROM jsonb_each(to_jsonb(NEW)) n JOIN jsonb_each(to_jsonb(OLD)) o USING (key)
    WHERE n.value IS DISTINCT FROM o.value AND n.key NOT IN ('updated_at', 'search_terms');
    IF v_fields IS NULL THEN RETURN NULL; END IF;
    v_kind := 'edited'; v_detail := jsonb_build_object('fields', to_jsonb(v_fields));
  END IF;
  INSERT INTO public.item_events (item_id, campus_slug, kind, actor_id, actor_name, detail)
  VALUES (r.id, r.campus_slug, v_kind, auth.uid(), private.my_name(), v_detail);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS record_item_event ON items;
CREATE TRIGGER record_item_event AFTER INSERT OR UPDATE OR DELETE ON items
  FOR EACH ROW EXECUTE FUNCTION private.record_item_event();

CREATE OR REPLACE FUNCTION private.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS touch_items ON items;
CREATE TRIGGER touch_items BEFORE UPDATE ON items FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

-- ═══ 4. Claims and hand-over ═════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS claims (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id       uuid NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  campus_slug   text NOT NULL,
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_name  text NOT NULL,
  contact_email text NOT NULL,
  proof         text NOT NULL CHECK (length(btrim(proof)) BETWEEN 10 AND 1000),
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'declined', 'withdrawn', 'collected')),
  staff_note    text CHECK (length(staff_note) <= 500),
  decided_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_claim_per_person ON claims (item_id, user_id) WHERE status IN ('pending', 'approved');
CREATE UNIQUE INDEX IF NOT EXISTS one_approved_claim_per_item ON claims (item_id) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS idx_claims_campus ON claims (campus_slug, status);

ALTER TABLE claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "claims: read own" ON claims FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "claims: staff read" ON claims FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM items i WHERE i.id = item_id AND private.can_manage(i.campus_slug, i.building)));
REVOKE INSERT, UPDATE, DELETE ON claims FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_claim(p_item uuid, p_proof text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_item public.items; v_id uuid;
BEGIN
  SELECT * INTO v_item FROM public.items WHERE id = p_item AND campus_slug = private.my_campus();
  IF NOT FOUND THEN RAISE EXCEPTION 'That item is not on your campus' USING ERRCODE = '42501'; END IF;
  IF v_item.status <> 'available' THEN RAISE EXCEPTION 'That item has already been picked up'; END IF;
  IF (SELECT count(*) FROM public.claims WHERE user_id = auth.uid() AND created_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'You can make 5 claims a day. Visit the desk if you need more help.';
  END IF;
  INSERT INTO public.claims (item_id, campus_slug, user_id, contact_name, contact_email, proof)
  SELECT p_item, v_item.campus_slug, u.id, private.my_name(), u.email, btrim(p_proof) FROM auth.users u WHERE u.id = auth.uid()
  RETURNING id INTO v_id;
  RETURN v_id;
EXCEPTION
  WHEN unique_violation THEN RAISE EXCEPTION 'You already have a claim on this item';
  WHEN check_violation THEN RAISE EXCEPTION 'Describe something only the owner would know, in at least 10 characters';
END $$;

CREATE OR REPLACE FUNCTION public.my_claims() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'status', c.status, 'proof', c.proof, 'staff_note', c.staff_note,
    'created_at', c.created_at, 'item', to_jsonb(private.to_public(i, 0))) ORDER BY c.created_at DESC), '[]')
  FROM public.claims c JOIN public.items i ON i.id = c.item_id WHERE c.user_id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.withdraw_claim(p_claim uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.claims SET status = 'withdrawn' WHERE id = p_claim AND user_id = auth.uid() AND status IN ('pending', 'approved') $$;

CREATE OR REPLACE FUNCTION public.decide_claim(p_claim uuid, p_approve boolean, p_note text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.claims c SET status = CASE WHEN p_approve THEN 'approved' ELSE 'declined' END,
         staff_note = nullif(btrim(p_note), ''), decided_by = auth.uid(), decided_at = now()
  FROM public.items i
  WHERE c.id = p_claim AND i.id = c.item_id AND c.status IN ('pending', 'approved')
    AND i.status = 'available' AND private.can_manage(i.campus_slug, i.building);
  IF NOT FOUND THEN RAISE EXCEPTION 'That claim is closed, or belongs to another building'; END IF;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Another claim on this item is already approved. Decline it first.';
END $$;

-- One transaction with the row locked, so two desks cannot hand over the same item.
CREATE OR REPLACE FUNCTION public.hand_over_item(p_item uuid, p_owner_name text, p_owner_email text, p_claim uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_item public.items;
BEGIN
  SELECT * INTO v_item FROM public.items WHERE id = p_item FOR UPDATE;
  IF NOT FOUND OR NOT private.can_manage(v_item.campus_slug, v_item.building) THEN
    RAISE EXCEPTION 'That item belongs to another building' USING ERRCODE = '42501';
  END IF;
  IF v_item.status <> 'available' THEN RAISE EXCEPTION 'That item has already been handed over'; END IF;
  IF length(btrim(coalesce(p_owner_name, ''))) < 2 THEN RAISE EXCEPTION 'Enter the name of the person picking it up'; END IF;
  INSERT INTO public.pickups (item_id, owner_name, owner_email, campus_slug)
  VALUES (p_item, btrim(p_owner_name), lower(btrim(coalesce(p_owner_email, ''))), v_item.campus_slug);
  UPDATE public.items SET status = 'picked_up' WHERE id = p_item;
  UPDATE public.claims SET status = 'collected', decided_by = auth.uid(), decided_at = now()
    WHERE id = p_claim AND item_id = p_item AND status IN ('pending', 'approved');
  UPDATE public.claims SET status = 'declined', staff_note = 'Someone else picked this up.',
         decided_by = auth.uid(), decided_at = now()
    WHERE item_id = p_item AND status IN ('pending', 'approved');
END $$;

CREATE OR REPLACE FUNCTION public.undo_hand_over(p_item uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_item public.items;
BEGIN
  SELECT * INTO v_item FROM public.items WHERE id = p_item FOR UPDATE;
  IF NOT FOUND OR NOT private.can_manage(v_item.campus_slug, v_item.building) THEN
    RAISE EXCEPTION 'That item belongs to another building' USING ERRCODE = '42501';
  END IF;
  IF v_item.status <> 'picked_up' THEN RETURN; END IF;
  DELETE FROM public.pickups WHERE id = (SELECT id FROM public.pickups WHERE item_id = p_item ORDER BY created_at DESC LIMIT 1);
  UPDATE public.items SET status = 'available' WHERE id = p_item;
END $$;

-- Report to item in one step. Before, a failure half-way left an item with no report behind it.
CREATE OR REPLACE FUNCTION public.accept_found_report(p_report uuid, p_description text, p_category text,
  p_location text, p_high_value boolean, p_sensitive boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.found_item_reports; v_building text; v_id uuid;
BEGIN
  SELECT * INTO r FROM public.found_item_reports WHERE id = p_report FOR UPDATE;
  SELECT name INTO v_building FROM public.buildings WHERE id = r.building_id;
  IF r.id IS NULL OR NOT private.can_manage(r.campus_slug, v_building) THEN
    RAISE EXCEPTION 'That report belongs to another building' USING ERRCODE = '42501';
  END IF;
  IF r.status <> 'pending_review' THEN RAISE EXCEPTION 'That report has already been reviewed'; END IF;
  IF length(btrim(coalesce(p_description, ''))) < 3 OR length(btrim(coalesce(p_category, ''))) = 0 THEN
    RAISE EXCEPTION 'Add a description and the kind of item';
  END IF;
  INSERT INTO public.items (campus_slug, building, description, category, specific_location, is_high_value, sensitive,
                            photo_url, status, date_found, logged_by_name)
  VALUES (r.campus_slug, v_building, btrim(p_description), p_category, coalesce(nullif(btrim(p_location), ''), 'Front desk'),
          p_high_value, p_sensitive, CASE WHEN p_sensitive THEN NULL ELSE r.photo_url END, 'available',
          (r.created_at AT TIME ZONE coalesce((SELECT timezone FROM public.campuses WHERE slug = r.campus_slug), 'UTC'))::date,
          private.my_name())
  RETURNING id INTO v_id;
  UPDATE public.found_item_reports SET status = 'converted', accepted_item_id = v_id,
         reviewed_by_user_id = auth.uid(), reviewed_at = now() WHERE id = p_report;
  RETURN v_id;
END $$;

-- ═══ 5. Insights ═════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.campus_overview(p_days integer DEFAULT 30, p_building text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_campus text := private.my_campus(); v_tz text; v_hold integer; v_from date; v_today date; v jsonb;
  v_length integer := least(greatest(p_days, 7), 366);
BEGIN
  IF NOT private.is_staff_of(v_campus) THEN RAISE EXCEPTION 'Staff only' USING ERRCODE = '42501'; END IF;
  IF private.my_role() = 'building_manager' THEN p_building := private.my_building_name(); END IF;
  SELECT timezone, hold_days INTO v_tz, v_hold FROM public.campuses WHERE slug = v_campus;
  v_today := private.today(v_campus);
  v_from := v_today - (v_length - 1);

  WITH scope AS MATERIALIZED (
    SELECT i.*, (i.created_at AT TIME ZONE v_tz)::date AS day,
           p.created_at AS returned_at, (p.created_at AT TIME ZONE v_tz)::date AS returned_day
    FROM public.items i
    LEFT JOIN LATERAL (SELECT max(created_at) AS created_at FROM public.pickups WHERE item_id = i.id) p ON i.status = 'picked_up'
    WHERE i.campus_slug = v_campus AND (p_building IS NULL OR i.building = p_building)
  ), period AS (SELECT * FROM scope WHERE day >= v_from)
  SELECT jsonb_build_object(
    'logged', (SELECT count(*) FROM period),
    'returned', (SELECT count(*) FROM period WHERE status = 'picked_up'),
    'median_hours', (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM returned_at - created_at) / 3600))::numeric, 1)
                     FROM period WHERE returned_at IS NOT NULL),
    'on_shelf', (SELECT count(*) FROM scope WHERE status = 'available'),
    'past_hold', (SELECT count(*) FROM scope WHERE status = 'available' AND date_found < v_today - v_hold),
    'needs_attention', (SELECT count(*) FROM scope WHERE status = 'available' AND (is_high_value OR sensitive)
                        AND created_at < now() - interval '72 hours'),
    'hold_days', v_hold,
    'open_alerts', (SELECT count(*) FROM public.lost_reports WHERE campus_slug = v_campus AND status = 'open'),
    'speed', (SELECT jsonb_build_object('day', count(*) FILTER (WHERE wait <= interval '24 hours'),
                'week', count(*) FILTER (WHERE wait > interval '24 hours' AND wait <= interval '168 hours'),
                'later', count(*) FILTER (WHERE wait > interval '168 hours'))
              FROM (SELECT returned_at - created_at AS wait FROM period WHERE returned_at IS NOT NULL) w),
    'before', jsonb_build_object(
      'logged', (SELECT count(*) FROM scope WHERE day >= v_from - v_length AND day < v_from),
      'handed_back', (SELECT count(*) FROM scope WHERE returned_day >= v_from - v_length AND returned_day < v_from)),
    'shelf', (SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.week + s.older + s.past DESC, s.name), '[]') FROM
      (SELECT CASE WHEN p_building IS NULL THEN building ELSE category END AS name,
              count(*) FILTER (WHERE date_found > v_today - 7 AND date_found >= v_today - v_hold) AS week,
              count(*) FILTER (WHERE date_found <= v_today - 7 AND date_found >= v_today - v_hold) AS older,
              count(*) FILTER (WHERE date_found < v_today - v_hold) AS past
       FROM scope WHERE status = 'available' GROUP BY 1) s),
    'by_day', (SELECT jsonb_agg(jsonb_build_object('day', d::date,
                 'logged', (SELECT count(*) FROM scope WHERE day = d::date),
                 'returned', (SELECT count(*) FROM scope WHERE returned_day = d::date)) ORDER BY d)
               FROM generate_series(v_from, v_today, interval '1 day') d),
    'by_building', (SELECT coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.logged DESC, b.name), '[]') FROM
      (SELECT building AS name, count(*) AS logged, count(*) FILTER (WHERE status = 'picked_up') AS returned FROM period GROUP BY 1) b),
    'by_category', (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.logged DESC, c.name), '[]') FROM
      (SELECT category AS name, count(*) AS logged, count(*) FILTER (WHERE status = 'picked_up') AS returned
       FROM period GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8) c),
    'unmet_searches', (SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.times DESC, s.term), '[]') FROM
      (SELECT search_term AS term, count(*) AS times FROM public.searches
       WHERE campus_slug = v_campus AND result_count = 0 AND (created_at AT TIME ZONE v_tz)::date >= v_from
       GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8) s)
  ) INTO v;
  RETURN v;
END $$;

-- ═══ Permissions ═════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "items: members read" ON items;
CREATE POLICY "items: staff read" ON items FOR SELECT TO authenticated USING (private.is_staff_of(campus_slug));

-- Status changes only through hand_over_item and undo_hand_over, which record who and to whom.
REVOKE INSERT, UPDATE ON items FROM anon, authenticated;
GRANT INSERT (description, category, building, specific_location, date_found, photo_url, additional_notes,
              campus_slug, sensitive, is_high_value, logged_by_name) ON items TO authenticated;
GRANT UPDATE (description, category, building, specific_location, date_found, photo_url, additional_notes,
              sensitive, is_high_value) ON items TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON pickups FROM anon, authenticated;
-- Reports: staff may dismiss; accepting goes through accept_found_report.
REVOKE UPDATE ON found_item_reports FROM anon, authenticated;
GRANT UPDATE (status, reviewed_by_user_id, reviewed_at) ON found_item_reports TO authenticated;

REVOKE ALL ON private.synonyms FROM PUBLIC;
GRANT SELECT ON private.synonyms TO authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO anon, authenticated;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'search_items(text,text,text,date,boolean,integer)', 'get_item(uuid)',
    'create_lost_report(text,text,text,date)', 'my_lost_reports()', 'close_lost_report(uuid)', 'mark_match(uuid,uuid,text)',
    'people_looking_for(uuid)', 'submit_claim(uuid,text)', 'my_claims()', 'withdraw_claim(uuid)',
    'decide_claim(uuid,boolean,text)', 'hand_over_item(uuid,text,text,uuid)', 'undo_hand_over(uuid)',
    'accept_found_report(uuid,text,text,text,boolean,boolean)', 'campus_overview(integer,text)'] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
END $$;

COMMIT;
