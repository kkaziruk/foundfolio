/*
  # Ranked search, lost-item alerts, claims and item history

  Ships together with the version of the site that uses it. Run after
  20261226000000_lock_down_access.sql.

  1. search_items        ranks by how well an item fits the description, and
                         understands synonyms, colours, brands and typos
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

-- The first tables and triggers were made by hand, and some differ from 20260101000000_campus_core.sql.
-- On a database built from these files, this changes nothing.
ALTER TABLE staff_invites ADD COLUMN IF NOT EXISTS invited_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS staff_invites_one_per_campus ON staff_invites (email, campus_slug);
-- hand_over_item marks the item itself, and this trigger could not find the table from inside it.
DROP TRIGGER IF EXISTS on_pickup_created ON pickups;
-- The site makes the profile at sign-in, after checking the email domain. This made one for anybody, on a fixed campus.
-- The trigger sits on a table Supabase owns, so its function is emptied instead.
DO $$
BEGIN
  IF to_regprocedure('public.handle_new_user()') IS NOT NULL THEN
    EXECUTE 'CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '''' AS $f$ BEGIN RETURN NEW; END $f$';
  END IF;
END $$;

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

-- The words are the ones in src/lib/lexicon.ts, line for line. A test keeps them equal.

CREATE TABLE IF NOT EXISTS private.lexicon (
  term text NOT NULL, sort text NOT NULL CHECK (sort IN ('thing', 'colour', 'brand')), grp text NOT NULL, family text NOT NULL,
  PRIMARY KEY (term, sort, grp, family));
CREATE TABLE IF NOT EXISTS private.phrases (words text PRIMARY KEY, term text NOT NULL);
CREATE TABLE IF NOT EXISTS private.plain_words (word text PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('filler', 'not_a_slip')));
TRUNCATE private.lexicon, private.phrases, private.plain_words;

INSERT INTO private.lexicon (term, sort, grp, family)
SELECT term, CASE left(name, 1) WHEN '#' THEN 'colour' WHEN '@' THEN 'brand' ELSE 'thing' END,
       split_part(name, '/', 1), CASE WHEN name LIKE '%/%' THEN split_part(name, '/', 2) ELSE name END
FROM (SELECT split_part(line, ': ', 1) AS name, split_part(line, ': ', 2) AS words FROM regexp_split_to_table($lexicon$audio/earbud: airpod earbud earpod earphone earpiece
audio/headphone: headphone headset
speaker/speaker: speaker soundbar
bottle/bottle: bottle flask canteen hydroflask nalgene owala stanley thermos tumbler yeti
bottle/cup: cup mug
bag/backpack: backpack bookbag jansport rucksack knapsack
bag/handbag: purse handbag clutch tote crossbody satchel
bag/duffel: duffel duffle gymbag drawstring
bag/: bag pouch fannypack
clothing/hoodie: hoodie hoody sweatshirt crewneck pullover sweater jumper quarterzip
clothing/jacket: jacket coat fleece parka puffer windbreaker raincoat blazer
clothing/shirt: shirt tshirt tee jersey blouse polo
clothing/trousers: pants jeans trousers shorts leggings sweatpants joggers skirt dress
clothing/: clothing clothes
phone/phone: phone cellphone smartphone iphone android pixel galaxy
computer/laptop: laptop macbook chromebook thinkpad computer notebookpc
computer/tablet: tablet ipad kindle ereader
stylus/stylus: stylus applepencil
glasses/sunglasses: sunglasses shades rayban
glasses/glasses: glasses eyeglasses spectacles specs
passport/passport: passport
goggles/goggles: goggle goggles
wallet/wallet: wallet billfold cardholder coinpurse purse
card/id: id studentid
card/license: licence license
card/bankcard: debit visa mastercard creditcard
card/: card
key/key: key fob keychain keyring keycard bottleopener
charger/charger: charger chrgr cable adapter adaptor cord plug magsafe
charger/powerbank: powerbank battery
usb/usb: usbstick flashdrive thumbdrive harddrive
watch/watch: watch smartwatch fitbit garmin applewatch
hat/cap: cap visor
hat/beanie: beanie toque
hat/: hat
hand/glove: glove mitten
neck/scarf: scarf shawl bandana
book/notebook: notebook journal planner binder moleskine sketchbook folder
book/book: book textbook novel paperback hardcover
jewelry/ring: ring
jewelry/necklace: necklace pendant chain locket
jewelry/earring: earring stud hoop
jewelry/bracelet: bracelet bangle anklet
jewelry/: jewelry jewellery
umbrella/umbrella: umbrella brolly parasol
calculator/calculator: calculator calc ti
shoe/shoe: shoe sneaker trainer boot sandal slipper slide cleat heel
medicine/medicine: medicine medication med prescription rx pill
medicine/inhaler: inhaler epipen puffer
makeup/makeup: makeup cosmetic cosmetics lipstick mascara
lunchbox/lunchbox: lunchbox lunchbag tupperware
helmet/helmet: helmet
lock/lock: lock padlock ulock
ball/ball: ball basketball football volleyball soccerball
racket/racket: racket racquet
instrument/instrument: guitar violin trumpet flute clarinet ukulele saxophone
pen/pen: pen pencil marker highlighter
toy/toy: plushie teddy
towel/towel: towel
#black: black blk charcoal
#white: white cream ivory
#gray: gray grey silver charcoal metallic
#blue: blue navy teal turquoise aqua cyan indigo
#red: red maroon burgundy crimson
#green: green olive teal turquoise mint khaki
#yellow: yellow gold golden mustard
#orange: orange coral
#purple: purple violet lavender lilac
#pink: pink rose rosegold magenta fuchsia coral
#brown: brown tan beige khaki camel
#clear: clear transparent
@apple: apple airpod earpod iphone ipad macbook applewatch applepencil magsafe
@android: android samsung galaxy google pixel
@samsung: samsung galaxy
@google: google pixel
@beats: beats
@bose: bose
@sony: sony
@jbl: jbl
@hydroflask: hydroflask
@stanley: stanley
@yeti: yeti
@owala: owala
@nalgene: nalgene
@northface: northface tnf
@patagonia: patagonia
@nike: nike airforce
@adidas: adidas
@champion: champion
@jansport: jansport
@rayban: rayban
@casio: casio
@ti: ti
@fitbit: fitbit
@garmin: garmin
@hp: hp
@dell: dell
@lenovo: lenovo thinkpad
@toyota: toyota
@honda: honda
@ford: ford
@bmw: bmw$lexicon$, '\n') AS line) l,
     regexp_split_to_table(words, ' ') AS term;
INSERT INTO private.phrases SELECT split_part(line, '=', 1), split_part(line, '=', 2) FROM regexp_split_to_table($phrases$air pod=airpod
ear pod=earpod
ear bud=earbud
ear phone=earphone
head phone=headphone
head set=headset
back pack=backpack
book bag=bookbag
hand bag=handbag
gym bag=gymbag
duffel bag=duffel
drawstring bag=drawstring
fanny pack=fannypack
hydro flask=hydroflask
bottle opener=bottleopener
water bottle=bottle
pill bottle=pill
lap top=laptop
mac book=macbook
i phone=iphone
i pad=ipad
cell phone=cellphone
apple pencil=applepencil
apple pen=applepencil
apple watch=applewatch
smart watch=smartwatch
rain coat=raincoat
t shirt=tshirt
sweat shirt=sweatshirt
quarter zip=quarterzip
ray ban=rayban
sun glasses=sunglasses
card holder=cardholder
coin purse=coinpurse
credit card=creditcard
debit card=debit
bank card=creditcard
student id=studentid
student card=studentid
campus card=studentid
campus id=studentid
school id=studentid
library card=studentid
meal card=studentid
access card=studentid
swipe card=studentid
id card=id
key card=keycard
key chain=keychain
key ring=keyring
power bank=powerbank
portable charger=powerbank
battery pack=powerbank
usb stick=usbstick
usb drive=usbstick
flash drive=flashdrive
thumb drive=thumbdrive
hard drive=harddrive
memory stick=usbstick
note book=notebook
text book=textbook
e reader=ereader
asthma pump=inhaler
asthma puffer=inhaler
baseball hat=cap
make up=makeup
lunch box=lunchbox
lunch bag=lunchbag
u lock=ulock
north face=northface
air force=airforce
rose gold=rosegold
see through=clear$phrases$, '\n') AS line;
INSERT INTO private.plain_words SELECT w, 'filler' FROM regexp_split_to_table('an and at blank brand clean color colour for found from has have in is it item its left lost missing my near of on or other pair size small large some that the they this to unclassified was water were with', ' ') AS w;
INSERT INTO private.plain_words SELECT w, 'not_a_slip' FROM regexp_split_to_table('adapted apply banana battle beach beast block casino chair charge charter cheat compute computed debut earning flash globe greek grove highlighted locked maker market marion marked meditation planned plant pulse pursue rocket scary shade shape share shall shift short sport style table tower trailer trained unlock violent while witch write', ' ') AS w;

-- One letter added, dropped or changed, or two neighbours swapped. The first letter must be right.
CREATE OR REPLACE FUNCTION private.one_slip(a text, b text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE i integer := 1;
BEGIN
  IF left(a, 1) <> left(b, 1) OR abs(length(a) - length(b)) > 1 THEN RETURN false; END IF;
  WHILE i <= length(a) AND substr(a, i, 1) = substr(b, i, 1) LOOP i := i + 1; END LOOP;
  IF length(a) = length(b) THEN
    RETURN substr(a, i + 1) = substr(b, i + 1)
        OR (substr(a, i, 1) = substr(b, i + 1, 1) AND substr(a, i + 1, 1) = substr(b, i, 1) AND substr(a, i + 2) = substr(b, i + 2));
  END IF;
  RETURN CASE WHEN length(a) > length(b) THEN substr(a, i + 1) = substr(b, i) ELSE substr(a, i) = substr(b, i + 1) END;
END $$;

-- The form of a word that the lexicon knows: singular, and with one slip put right.
CREATE OR REPLACE FUNCTION private.plain(p_word text) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE v_one text := CASE WHEN length(p_word) > 3 AND p_word LIKE '%s' AND p_word NOT LIKE '%ss' THEN left(p_word, -1) ELSE p_word END; v text;
BEGIN
  IF EXISTS (SELECT 1 FROM private.lexicon WHERE term = p_word) THEN RETURN p_word; END IF;
  IF EXISTS (SELECT 1 FROM private.lexicon WHERE term = v_one) THEN RETURN v_one; END IF;
  IF length(p_word) > 4 AND p_word LIKE '%es' AND EXISTS (SELECT 1 FROM private.lexicon WHERE term = left(p_word, -2)) THEN RETURN left(p_word, -2); END IF;
  IF length(v_one) < 5 OR EXISTS (SELECT 1 FROM private.plain_words WHERE word = v_one AND kind = 'not_a_slip') THEN RETURN v_one; END IF;
  SELECT term INTO v FROM private.lexicon
    WHERE left(term, 1) = left(v_one, 1) AND length(term) >= 5 AND (private.one_slip(v_one, term) OR private.one_slip(p_word, term))
    ORDER BY term COLLATE "C" LIMIT 1;
  RETURN coalesce(v, v_one);
END $$;

-- The words in order, with '' where a sentence breaks.
CREATE OR REPLACE FUNCTION private.read_words(p_text text) RETURNS text[]
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_raw text[] := ARRAY(SELECT w FROM regexp_split_to_table(regexp_replace(regexp_replace(regexp_replace(
    lower(coalesce(p_text, '')), '[''’]', '', 'g'), '([a-z]{2})([0-9])', '\1 \2', 'g'), '[^a-z0-9\s-]+', ' | ', 'g'), '[\s-]+')
    WITH ORDINALITY AS t(w, n) WHERE w <> '' ORDER BY n);
  v_out text[] := '{}'; v_pair text; i integer := 1;
BEGIN
  WHILE i <= coalesce(array_length(v_raw, 1), 0) LOOP
    SELECT term INTO v_pair FROM private.phrases
      WHERE words IN (v_raw[i] || ' ' || v_raw[i + 1], v_raw[i] || ' ' || regexp_replace(v_raw[i + 1], 's$', ''))
      ORDER BY length(words) DESC LIMIT 1;
    IF v_pair IS NOT NULL THEN
      v_out := v_out || v_pair; i := i + 1;
    ELSIF v_raw[i] = '|' OR EXISTS (SELECT 1 FROM private.plain_words WHERE word = v_raw[i] AND kind = 'filler') THEN
      v_out := v_out || ''::text;
    ELSE
      v_out := v_out || private.plain(v_raw[i]);
    END IF;
    i := i + 1;
  END LOOP;
  RETURN v_out;
END $$;

-- What the words are about: the last one of the first unbroken run of things. A
-- "MacBook charger" is a charger, and a "backpack with a laptop" is a backpack.
CREATE OR REPLACE FUNCTION private.kinds(p_words text[]) RETURNS text[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH w AS (
    SELECT t, n, EXISTS (SELECT 1 FROM private.lexicon l WHERE l.term = t AND l.sort = 'thing') AS thing
    FROM unnest(p_words) WITH ORDINALITY AS u(t, n)
  ), first AS (SELECT min(n) AS n FROM w WHERE thing
  ), last AS (SELECT coalesce((SELECT min(w.n) FROM w, first WHERE w.n > first.n AND NOT w.thing), array_length(p_words, 1) + 1) - 1 AS n FROM first WHERE n IS NOT NULL)
  SELECT coalesce(array_agg(DISTINCT l.grp), '{}') FROM last JOIN w ON w.n = last.n JOIN private.lexicon l ON l.term = w.t AND l.sort = 'thing'
$$;

-- What a description says. The category counts only when the words do not say
-- what the thing is, or only say "bag".
CREATE OR REPLACE FUNCTION private.describe(p_text text, p_category text DEFAULT '', OUT terms text[], OUT kinds text[])
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE v_words text[] := private.read_words(p_text); v_part text;
BEGIN
  kinds := private.kinds(v_words);
  IF NOT EXISTS (SELECT 1 FROM private.lexicon l WHERE l.term = ANY (v_words) AND l.sort = 'thing' AND l.family <> '' AND l.grp = ANY (kinds)) THEN
    v_words := v_words || private.read_words(replace(coalesce(p_category, ''), '/', ' , '));
  END IF;
  terms := ARRAY(SELECT DISTINCT w FROM unnest(v_words) w WHERE length(w) >= 2);
  IF kinds = '{}' THEN
    FOREACH v_part IN ARRAY string_to_array(coalesce(p_category, ''), '/') LOOP kinds := kinds || private.kinds(private.read_words(v_part)); END LOOP;
    kinds := ARRAY(SELECT DISTINCT k FROM unnest(kinds) k);
  END IF;
END $$;

-- How well one searched word is answered by one word on the item, 0 to 1.
CREATE OR REPLACE FUNCTION private.term_score(q text, d text) RETURNS double precision
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE WHEN q = d THEN 1 ELSE coalesce(
    (SELECT max(CASE WHEN a.sort <> 'thing' THEN 0.85
                     WHEN a.family = b.family THEN CASE WHEN EXISTS (SELECT 1 FROM private.lexicon x WHERE x.term = q AND x.sort = 'brand') THEN 0.8 ELSE 0.9 END
                     WHEN a.family = '' OR b.family = '' THEN 0.8 ELSE 0.5 END)
     FROM private.lexicon a JOIN private.lexicon b USING (sort, grp) WHERE a.term = q AND b.term = d),
    CASE WHEN length(q) >= 3 AND starts_with(d, q) THEN 0.8
         WHEN length(q) >= 5 AND length(d) >= 5 AND private.one_slip(q, d)
              AND NOT EXISTS (SELECT 1 FROM private.plain_words WHERE word = q AND kind = 'not_a_slip') THEN 0.7 ELSE 0 END) END
$$;

-- Both sides name a colour (or a brand), and none of them agree.
CREATE OR REPLACE FUNCTION private.clash(a text[], b text[], p_sort text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM private.lexicon WHERE sort = p_sort AND term = ANY (a))
     AND EXISTS (SELECT 1 FROM private.lexicon WHERE sort = p_sort AND term = ANY (b))
     AND NOT EXISTS (SELECT 1 FROM private.lexicon x JOIN private.lexicon y USING (sort, grp)
                     WHERE x.sort = p_sort AND x.term = ANY (a) AND y.term = ANY (b))
$$;

-- Share of the searched words the item answers. Naming the thing counts most and
-- colours count half. Other words help when they fit and cost little when they do
-- not, so a whole sentence works as well as two words.
CREATE OR REPLACE FUNCTION private.coverage(q text[], q_kinds text[], d text[], d_kinds text[]) RETURNS real
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH asked AS (
    SELECT t, coalesce(bool_or(l.sort = 'thing' AND l.grp = ANY (q_kinds)), false) AS main, coalesce(bool_or(l.sort = 'colour'), false) AS colour,
           coalesce(bool_or(l.sort = 'brand'), false) AS brand, coalesce(bool_or(l.sort = 'thing'), false) AS thing, coalesce((SELECT max(private.term_score(t, w)) FROM unnest(d) w), 0) AS s
    FROM unnest(q) t LEFT JOIN private.lexicon l ON l.term = t GROUP BY t
  ), weighed AS (
    SELECT s, main, CASE WHEN main THEN 1 WHEN colour THEN 0.5 WHEN q_kinds = '{}' THEN 1
                         WHEN s > 0 THEN 0.6 WHEN brand THEN 0.4 WHEN thing THEN 0.3 END AS weight FROM asked
  )
  SELECT CASE WHEN count(*) = 0 OR (q_kinds <> '{}' AND NOT bool_or(main AND s > 0)) THEN 0
    ELSE coalesce(sum(s * weight), 0) / (coalesce(sum(weight), 0) + least(0.15 * count(*) FILTER (WHERE weight IS NULL), 0.3)) * CASE WHEN q_kinds <> '{}' AND d_kinds <> '{}' AND NOT q_kinds && d_kinds THEN 0.4 ELSE 1 END
         * CASE WHEN private.clash(q, d, 'colour') THEN 0.8 ELSE 1 END * CASE WHEN private.clash(q, d, 'brand') THEN 0.8 ELSE 1 END END::real
  FROM weighed
$$;

-- Alerts compare two descriptions of the same thing, so both directions count. A
-- second colour or brand is a different thing, so it costs more than in a search.
CREATE OR REPLACE FUNCTION private.likeness(a text[], a_kinds text[], b text[], b_kinds text[]) RETURNS real
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT ((private.coverage(a, a_kinds, b, b_kinds) + private.coverage(b, b_kinds, a, a_kinds)) / 2
          * CASE WHEN private.clash(a, b, 'colour') THEN 0.75 ELSE 1 END * CASE WHEN private.clash(a, b, 'brand') THEN 0.75 ELSE 1 END)::real $$;

ALTER TABLE items
  ADD COLUMN IF NOT EXISTS search_terms text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS kinds text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tag text GENERATED ALWAYS AS (upper(left(id::text, 6))) STORED;

-- For items and lost reports. After a change to the words above, run
-- "UPDATE items SET description = description" to read everything again.
CREATE OR REPLACE FUNCTION private.read_description() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  SELECT d.terms, d.kinds INTO NEW.search_terms, NEW.kinds FROM private.describe(NEW.description, NEW.category) d;
  RETURN NEW;
END $$;
UPDATE items i SET (search_terms, kinds) = (SELECT d.terms, d.kinds FROM private.describe(i.description, i.category) d);
DROP TRIGGER IF EXISTS read_description ON items;
CREATE TRIGGER read_description BEFORE INSERT OR UPDATE OF description, category ON items
  FOR EACH ROW EXECUTE FUNCTION private.read_description();
CREATE INDEX IF NOT EXISTS idx_items_search_terms ON items USING gin (search_terms);
CREATE INDEX IF NOT EXISTS idx_items_campus_status ON items (campus_slug, status, date_found DESC);

DROP TYPE IF EXISTS public.public_item CASCADE;
CREATE TYPE public.public_item AS (
  id uuid, tag text, description text, category text, building text, date_found date,
  photo_url text, photo_hidden boolean, sensitive boolean, status text, score real);

-- A photo of something valuable would let anyone describe it, so students are told it exists and no more.
CREATE OR REPLACE FUNCTION private.to_public(i public.items, p_score real) RETURNS public.public_item
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT ROW(i.id, i.tag, i.description, i.category, i.building, i.date_found,
             CASE WHEN i.sensitive OR i.is_high_value THEN NULL ELSE i.photo_url END,
             i.is_high_value AND NOT i.sensitive AND i.photo_url IS NOT NULL, i.sensitive, i.status, p_score)::public.public_item
$$;

CREATE OR REPLACE FUNCTION public.search_items(
  p_query text DEFAULT '', p_category text DEFAULT NULL, p_building text DEFAULT NULL,
  p_since date DEFAULT NULL, p_log boolean DEFAULT false, p_limit integer DEFAULT 60)
RETURNS SETOF public.public_item
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_campus text := private.my_campus();
  v_terms  text[]; v_kinds text[];
  v_code   text := upper(regexp_replace(coalesce(p_query, ''), '[^0-9a-zA-Z]', '', 'g'));
  v_good   integer := 0;
  r        public.public_item;
BEGIN
  SELECT d.terms, d.kinds INTO v_terms, v_kinds FROM private.describe(left(p_query, 200)) d;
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
  FOR r IN
  WITH pool AS MATERIALIZED (
    SELECT i.id, i.search_terms, i.kinds, i.tag FROM public.items i
    WHERE i.campus_slug = v_campus AND i.status = 'available'
      AND (p_category IS NULL OR i.category = p_category)
      AND (p_building IS NULL OR i.building = p_building)
      AND (p_since IS NULL OR i.date_found >= p_since)
  ), sorts AS (
    SELECT t, coalesce(bool_or(l.sort = 'thing' AND l.grp = ANY (v_kinds)), false) AS main, coalesce(bool_or(l.sort = 'colour'), false) AS colour,
           coalesce(bool_or(l.sort = 'brand'), false) AS brand, coalesce(bool_or(l.sort = 'thing'), false) AS thing
    FROM unnest(v_terms) t LEFT JOIN private.lexicon l ON l.term = t GROUP BY t
  ), asked AS MATERIALIZED (
    -- What a word adds to the total when it is answered, when it is not, and whether it is a loose word.
    SELECT t, main, brand,
           CASE WHEN main THEN 1 WHEN colour THEN 0.5 WHEN v_kinds = '{}' THEN 1 ELSE 0.6 END AS hit,
           CASE WHEN main THEN 1 WHEN colour THEN 0.5 WHEN v_kinds = '{}' THEN 1 WHEN brand THEN 0.4 WHEN thing THEN 0.3 ELSE 0 END AS miss,
           NOT (main OR colour OR v_kinds = '{}' OR brand OR thing) AS loose
    FROM sorts
  ), pairs AS MATERIALIZED (
    SELECT p.id, w FROM pool p, unnest(p.search_terms) w
  ), words AS MATERIALIZED (
    SELECT DISTINCT w FROM pairs
  ), meant AS MATERIALIZED (
    SELECT a.t, y.term AS w, max(CASE WHEN x.sort <> 'thing' THEN 0.85 WHEN x.family = y.family THEN CASE WHEN a.brand THEN 0.8 ELSE 0.9 END
                                      WHEN x.family = '' OR y.family = '' THEN 0.8 ELSE 0.5 END) AS s
    FROM asked a JOIN private.lexicon x ON x.term = a.t JOIN private.lexicon y USING (sort, grp) GROUP BY 1, 2
  ), hits AS MATERIALIZED (
    SELECT * FROM (
      SELECT a.t, a.main, a.hit, a.miss, a.loose, v.w, CASE
          WHEN a.t = v.w THEN 1
          WHEN m.s IS NOT NULL THEN m.s
          WHEN length(a.t) >= 3 AND starts_with(v.w, a.t) THEN 0.8
          WHEN length(a.t) >= 5 AND length(v.w) >= 5 AND left(a.t, 1) = left(v.w, 1) AND private.one_slip(a.t, v.w)
               AND NOT EXISTS (SELECT 1 FROM private.plain_words WHERE word = a.t AND kind = 'not_a_slip') THEN 0.7
          ELSE 0 END AS s
      FROM asked a CROSS JOIN words v LEFT JOIN meant m ON m.t = a.t AND m.w = v.w) h
    WHERE h.s > 0
  ), marks AS MATERIALIZED (
    -- Whether a word on an item is a colour or brand, and whether it is one that was asked for.
    SELECT v.w, l.sort, bool_or(EXISTS (SELECT 1 FROM asked a JOIN private.lexicon x ON x.term = a.t WHERE x.sort = l.sort AND x.grp = l.grp)) AS agrees
    FROM words v JOIN private.lexicon l ON l.term = v.w WHERE l.sort <> 'thing' GROUP BY 1, 2
  ), clashes AS (
    SELECT c.id, power(0.8, count(*)) AS cost FROM (
      SELECT p.id FROM pairs p JOIN marks m USING (w)
      WHERE EXISTS (SELECT 1 FROM asked a JOIN private.lexicon x ON x.term = a.t WHERE x.sort = m.sort)
      GROUP BY p.id, m.sort HAVING NOT bool_or(m.agrees)) c GROUP BY c.id
  ), best AS (
    SELECT p.id, h.t, h.main, h.hit, h.miss, h.loose, max(h.s) AS s FROM pairs p JOIN hits h USING (w) GROUP BY 1, 2, 3, 4, 5, 6
  ), scored AS (
    SELECT b.id, sum(b.s * b.hit) / ((SELECT sum(miss) FROM asked) + sum(b.hit - b.miss)
           + least(0.15 * ((SELECT count(*) FROM asked WHERE loose) - count(*) FILTER (WHERE b.loose)), 0.3)) AS s
    FROM best b GROUP BY b.id HAVING bool_or(b.main) OR v_kinds = '{}'
  ), whole AS (
    SELECT s.id, s.s * coalesce(c.cost, 1) * CASE WHEN v_kinds <> '{}' AND p.kinds <> '{}' AND NOT v_kinds && p.kinds THEN 0.4 ELSE 1 END AS s
    FROM scored s JOIN pool p USING (id) LEFT JOIN clashes c USING (id)
    UNION ALL
    SELECT p.id, 2 FROM pool p WHERE p.tag = v_code
  ), top AS (
    SELECT id, max(s)::real AS s FROM whole WHERE s >= 0.15 GROUP BY id
  )
  SELECT (private.to_public(i, t.s)).* FROM top t JOIN public.items i ON i.id = t.id
  ORDER BY t.s DESC, i.date_found DESC, i.id LIMIT least(p_limit, 100)
  LOOP
    IF r.score >= 0.75 THEN v_good := v_good + 1; END IF;
    RETURN NEXT r;
  END LOOP;

  -- Counts good matches only, so insights also list what was asked for and only nearly found.
  IF p_log THEN
    INSERT INTO public.searches (search_term, campus_slug, result_count)
    VALUES (left(lower(btrim(p_query)), 200), v_campus, v_good);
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
  search_terms text[] NOT NULL DEFAULT '{}',
  kinds        text[] NOT NULL DEFAULT '{}'
);
CREATE OR REPLACE TRIGGER read_description BEFORE INSERT OR UPDATE OF description, category ON lost_reports
  FOR EACH ROW EXECUTE FUNCTION private.read_description();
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
  CROSS JOIN LATERAL (SELECT private.likeness(l.search_terms, l.kinds, NEW.search_terms, NEW.kinds) AS s) m
  WHERE l.campus_slug = NEW.campus_slug AND l.status = 'open' AND NEW.status = 'available'
    AND (l.kinds && NEW.kinds OR l.kinds = '{}' OR NEW.kinds = '{}')
    AND NEW.date_found >= l.lost_on - 1 AND m.s >= 0.75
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
  CROSS JOIN LATERAL (SELECT private.likeness(v.search_terms, v.kinds, i.search_terms, i.kinds) AS s) m
  WHERE i.campus_slug = v_campus AND i.status = 'available' AND i.date_found >= v.lost_on - 1
    AND (v.kinds && i.kinds OR v.kinds = '{}' OR i.kinds = '{}') AND m.s >= 0.75;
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
    WHERE n.value IS DISTINCT FROM o.value AND n.key NOT IN ('updated_at', 'search_terms', 'kinds');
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
  -- Two things that help staff decide, kept as they were when the claim was made.
  reported_lost_at timestamptz,
  other_claims  integer NOT NULL DEFAULT 0,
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
  IF (SELECT count(*) FROM public.claims WHERE user_id = auth.uid() AND item_id = p_item AND status = 'declined') >= 2 THEN
    RAISE EXCEPTION 'The desk could not confirm two claims on this item. Please visit the desk.';
  END IF;
  INSERT INTO public.claims (item_id, campus_slug, user_id, contact_name, contact_email, proof, reported_lost_at, other_claims)
  SELECT p_item, v_item.campus_slug, u.id, private.my_name(), u.email, btrim(p_proof),
         (SELECT min(l.created_at) FROM public.lost_reports l JOIN public.lost_matches m ON m.lost_report_id = l.id
          WHERE l.user_id = u.id AND m.item_id = p_item AND m.state <> 'dismissed' AND l.created_at < v_item.created_at),
         (SELECT count(DISTINCT c.item_id) FROM public.claims c WHERE c.user_id = u.id AND c.item_id <> p_item
          AND c.status <> 'withdrawn' AND c.created_at > now() - interval '30 days')
  FROM auth.users u WHERE u.id = auth.uid()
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
DECLARE v_item public.items; v_claim uuid := p_claim;
BEGIN
  SELECT * INTO v_item FROM public.items WHERE id = p_item FOR UPDATE;
  IF NOT FOUND OR NOT private.can_manage(v_item.campus_slug, v_item.building) THEN
    RAISE EXCEPTION 'That item belongs to another building' USING ERRCODE = '42501';
  END IF;
  IF v_item.status <> 'available' THEN RAISE EXCEPTION 'That item has already been handed over'; END IF;
  IF length(btrim(coalesce(p_owner_name, ''))) < 2 THEN RAISE EXCEPTION 'Enter the name of the person picking it up'; END IF;
  INSERT INTO public.pickups (item_id, owner_name, owner_email, campus_slug, created_at)
  VALUES (p_item, btrim(p_owner_name), lower(btrim(coalesce(p_owner_email, ''))), v_item.campus_slug, now());
  -- Someone may walk in without mentioning their claim. It is still theirs.
  IF v_claim IS NULL THEN
    SELECT id INTO v_claim FROM public.claims
      WHERE item_id = p_item AND status IN ('pending', 'approved') AND lower(contact_email) = lower(btrim(p_owner_email));
  END IF;
  -- They have it back, so stop watching for it.
  UPDATE public.lost_reports l SET status = 'closed' FROM public.claims c, public.lost_matches m
    WHERE c.id = v_claim AND c.item_id = p_item AND l.user_id = c.user_id AND m.lost_report_id = l.id AND m.item_id = p_item AND m.state <> 'dismissed';
  UPDATE public.items SET status = 'picked_up' WHERE id = p_item;
  UPDATE public.claims SET status = 'collected', decided_by = auth.uid(), decided_at = now()
    WHERE id = v_claim AND item_id = p_item AND status IN ('pending', 'approved');
  UPDATE public.claims SET status = 'declined', staff_note = 'Someone else picked this up.',
         decided_by = auth.uid(), decided_at = now()
    WHERE item_id = p_item AND status IN ('pending', 'approved');
END $$;

CREATE OR REPLACE FUNCTION public.undo_hand_over(p_item uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_item public.items; v_at timestamptz;
BEGIN
  SELECT * INTO v_item FROM public.items WHERE id = p_item FOR UPDATE;
  IF NOT FOUND OR NOT private.can_manage(v_item.campus_slug, v_item.building) THEN
    RAISE EXCEPTION 'That item belongs to another building' USING ERRCODE = '42501';
  END IF;
  IF v_item.status <> 'picked_up' THEN RETURN; END IF;
  DELETE FROM public.pickups WHERE id = (SELECT id FROM public.pickups WHERE item_id = p_item ORDER BY created_at DESC LIMIT 1) RETURNING created_at INTO v_at;
  -- The claims that hand-over closed are open questions again.
  UPDATE public.claims SET status = 'pending', staff_note = NULL, decided_by = NULL, decided_at = NULL
    WHERE item_id = p_item AND decided_at = v_at AND status IN ('collected', 'declined');
  UPDATE public.items SET status = 'available' WHERE id = p_item;
END $$;

-- The finder says what it is, so no photo has to be sent anywhere to find out.
ALTER TABLE found_item_reports ADD COLUMN IF NOT EXISTS description text CHECK (length(description) <= 300);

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

REVOKE ALL ON private.lexicon, private.phrases, private.plain_words FROM PUBLIC;
GRANT SELECT ON private.lexicon, private.phrases, private.plain_words TO authenticated;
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

-- A photo opens by its address, which nobody can guess. Listing every photo would give the addresses away,
-- so only staff can do that. Whoever sent a photo can still see their own.
DO $$
BEGIN
  DROP POLICY IF EXISTS "item photos: anyone reads" ON storage.objects;
  DROP POLICY IF EXISTS "item photos: staff list" ON storage.objects;
  CREATE POLICY "item photos: staff list" ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'item-photos' AND (owner_id = auth.uid()::text OR private.is_staff_of(split_part(name, '/', 1))
           OR (split_part(name, '/', 1) = 'found-reports' AND private.is_staff_of(split_part(name, '/', 2)))));
EXCEPTION WHEN insufficient_privilege OR undefined_table THEN
  RAISE WARNING 'Photo rules were not changed (%). Set them under Storage > Policies.', SQLERRM;
END $$;

COMMIT;
