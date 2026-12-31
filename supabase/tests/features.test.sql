-- Search, alerts, claims, hand-over, history and insights.
CREATE TEMP TABLE cases AS SELECT c.*, a.terms AS q, a.kinds AS qk, b.terms AS d, b.kinds AS dk, private.coverage(a.terms, a.kinds, b.terms, b.kinds) AS got
  FROM jsonb_to_recordset(:'cases'::jsonb) AS c(why text, query text, item text, category text, coverage real),
       private.describe(c.query) a, private.describe(c.item, c.category) b;
SELECT test.ok(abs(got - coverage) < 0.01, 'match: ' || why, got || ' vs ' || coverage) FROM cases;

-- search_items scores in bulk; it must agree with private.coverage item by item.
INSERT INTO items (description, category, building, specific_location, date_found, campus_slug)
SELECT DISTINCT item, category, 'Parity', 'x', current_date, 'nd' FROM cases;
GRANT SELECT ON cases TO authenticated;
SELECT test.become('student');
SELECT test.ok(bool_and(abs(coalesce(r.score, 0) - s.score) < 0.001), 'bulk search agrees with the item-by-item score, all ' || count(*) || ' pairs',
               string_agg(c.query || ' / ' || i.item || ': ' || coalesce(r.score, 0) || ' vs ' || s.score, '; ') FILTER (WHERE abs(coalesce(r.score, 0) - s.score) >= 0.001))
FROM cases c CROSS JOIN (SELECT DISTINCT item, category, d, dk FROM cases) i
CROSS JOIN LATERAL (SELECT private.coverage(c.q, c.qk, i.d, i.dk) AS score) s
LEFT JOIN LATERAL (SELECT * FROM search_items(c.query, NULL, 'Parity')) r ON r.description = i.item
WHERE c.q <> '{}' AND (r.score IS NOT NULL OR s.score >= 0.15);
RESET ROLE; DELETE FROM items WHERE building = 'Parity'; DELETE FROM item_events;
INSERT INTO item_events (item_id, campus_slug, kind) SELECT id, campus_slug, 'logged' FROM items;

SELECT test.become('student');
SELECT test.cannot('SELECT * FROM items', 'student read staff columns such as notes');
SELECT test.ok((SELECT description FROM search_items('blue bookbag') LIMIT 1) = 'Navy blue backpack', 'search finds a synonym in another colour name');
SELECT test.ok((SELECT count(*) FROM storage.objects) = 0, 'a student cannot list photos');
SELECT test.become('admin');
SELECT test.ok((SELECT count(*) FROM storage.objects) > 0, 'staff can list their photos');
UPDATE items SET photo_url = 'https://example.test/pods.jpg', is_high_value = true WHERE description = 'White AirPods case';
SELECT test.become('student');
SELECT test.ok((SELECT photo_url IS NULL AND photo_hidden FROM search_items('airpods') LIMIT 1), 'the photo of a valuable item is kept from students');
SELECT test.become('admin');
UPDATE items SET is_high_value = false WHERE description = 'White AirPods case';
SELECT test.become('student');
SELECT test.ok((SELECT photo_url IS NOT NULL AND NOT photo_hidden FROM search_items('airpods') LIMIT 1), 'other photos are shown');
SELECT test.ok((SELECT count(*) FROM search_items('red umbrella')) = 0, 'search stays on the student''s own campus');
SELECT test.ok((SELECT description FROM search_items((SELECT tag FROM search_items('airpods')))) = 'White AirPods case', 'search by tag number');
SELECT test.ok((SELECT count(*) FROM search_items('')) = 2, 'an empty search browses what is on the shelf');
SELECT count(*) FROM search_items('trombone', p_log => true);

-- Alerts
SELECT create_lost_report('Black Sony headphones', NULL, 'Smith Center', current_date - 2);
SELECT test.ok(my_lost_reports()->0->'matches' = '[]', 'white AirPods do not answer black Sony headphones');
SELECT test.become('manager');
INSERT INTO items (description, category, building, specific_location, date_found, campus_slug)
VALUES ('Sony over-ear headphones, black', 'Headphones / Earbuds', 'Hesburgh Library', '3rd floor', current_date, 'nd'),
       ('Sony headphones, black (old)', 'Headphones / Earbuds', 'Hesburgh Library', '3rd floor', current_date - 30, 'nd');
SELECT test.ok(jsonb_array_length(people_looking_for((SELECT id FROM items WHERE description LIKE 'Sony over%'))) = 1, 'staff see that someone is looking for it');
SELECT test.ok(NOT (people_looking_for((SELECT id FROM items WHERE description LIKE 'Sony over%'))->0 ? 'user_id'), 'staff do not see who is looking');
SELECT test.become('student');
SELECT test.ok(my_lost_reports()->0->'matches'->0->'item'->>'description' = 'Sony over-ear headphones, black', 'logging an item alerts the student who lost it');
SELECT test.ok(jsonb_array_length(my_lost_reports()->0->'matches') = 1, 'an item found before it was lost is not suggested');
SELECT test.become('other');
SELECT test.ok(my_lost_reports() = '[]', 'alerts are private to the student');
SELECT test.cannot('SELECT * FROM lost_reports', 'student read someone else''s lost report');

-- Claims
SELECT test.become('student');
SELECT submit_claim(md5('i:pack')::uuid, 'My initials S.K. are inside the front pocket');
SELECT test.cannot($$SELECT submit_claim(md5('i:pack')::uuid, 'Trying the same thing twice')$$, 'student claim the same item twice');
SELECT test.cannot($$SELECT submit_claim(md5('i:pods')::uuid, 'mine')$$, 'student claim without saying anything useful');
SELECT test.cannot($$SELECT submit_claim(md5('i:smc')::uuid, 'Red umbrella with a wooden handle')$$, 'student claim another campus''s item');
SELECT test.cannot($$UPDATE claims SET status = 'approved'$$, 'student approve their own claim');
SELECT test.cannot($$SELECT decide_claim((my_claims()->0->>'id')::uuid, true)$$, 'student decide a claim');
SELECT test.become('other');
SELECT submit_claim(md5('i:pack')::uuid, 'It is mine, trust me please');
SELECT test.ok(jsonb_array_length(my_claims()) = 1, 'students see only their own claims');
SELECT test.become('gym');
SELECT test.cannot('SELECT * FROM claims', 'manager read claims for another building');
SELECT test.cannot($$SELECT hand_over_item(md5('i:pack')::uuid, 'Someone', 's@nd.example')$$, 'manager hand over another building''s item');
SELECT test.become('manager');
SELECT test.can('SELECT * FROM claims', 'manager read claims for their building');
SELECT decide_claim((SELECT id FROM claims WHERE contact_email = 'sam@nd.example'), true, 'Come by before 5');
SELECT test.cannot($$SELECT decide_claim((SELECT id FROM claims WHERE contact_email = 'ola@nd.example'), true)$$, 'staff approve two people for one item');
SELECT test.cannot($$UPDATE items SET status = 'picked_up'$$, 'staff mark an item collected without a record');
SELECT hand_over_item(md5('i:pack')::uuid, 'Sam Student', 'Sam@nd.example', (SELECT id FROM claims WHERE contact_email = 'sam@nd.example'));
SELECT test.cannot($$SELECT hand_over_item(md5('i:pack')::uuid, 'Someone Else', 'x@nd.example')$$, 'staff hand over the same item twice');
SELECT test.ok((SELECT owner_email FROM pickups WHERE item_id = md5('i:pack')::uuid) = 'sam@nd.example', 'the hand-over is on record');
SELECT test.ok((SELECT string_agg(status, ',' ORDER BY contact_email) FROM claims) = 'declined,collected', 'other claims close when the owner collects');
SELECT undo_hand_over(md5('i:pack')::uuid);
SELECT test.ok((SELECT status FROM items WHERE id = md5('i:pack')::uuid) = 'available', 'a mistaken hand-over can be undone');

-- What a claim tells staff, and what a hand-over settles
INSERT INTO items (description, category, building, specific_location, date_found, campus_slug)
VALUES ('Green umbrella', 'Umbrella', 'Hesburgh Library', 'x', current_date, 'nd');
SELECT test.become('student');
SELECT create_lost_report('Purple umbrella', 'Umbrella', '', current_date - 1);
RESET ROLE; UPDATE lost_reports SET created_at = now() - interval '1 day' WHERE description = 'Purple umbrella';
SELECT test.become('manager');
INSERT INTO items (description, category, building, specific_location, date_found, campus_slug)
VALUES ('Purple umbrella', 'Umbrella', 'Hesburgh Library', 'x', current_date, 'nd');
RESET ROLE;
CREATE TEMP TABLE brolly AS SELECT id FROM items WHERE description = 'Purple umbrella';
GRANT SELECT ON brolly TO authenticated;
SELECT test.become('student');
SELECT submit_claim((SELECT id FROM brolly), 'It has a wooden handle with a dent');
SELECT test.become('other');
SELECT submit_claim((SELECT id FROM brolly), 'It is purple and I want it');
SELECT test.become('manager');
SELECT test.ok((SELECT reported_lost_at IS NOT NULL AND other_claims = 1 FROM claims WHERE item_id = (SELECT id FROM brolly) AND contact_email = 'sam@nd.example'),
               'staff see that the claimant reported it lost before it was logged, and their other claims');
SELECT test.ok((SELECT reported_lost_at IS NULL FROM claims WHERE item_id = (SELECT id FROM brolly) AND contact_email = 'ola@nd.example'), 'and that the other claimant did not');
SELECT hand_over_item((SELECT id FROM brolly), 'Sam Student', 'SAM@nd.example');
SELECT test.ok((SELECT string_agg(status, ',' ORDER BY contact_email) FROM claims WHERE item_id = (SELECT id FROM brolly)) = 'declined,collected',
               'a hand-over at the desk settles the owner''s own claim');
RESET ROLE;
SELECT test.ok((SELECT status FROM lost_reports WHERE description = 'Purple umbrella') = 'closed', 'and stops the watch for it');
SELECT test.become('manager');
SELECT undo_hand_over((SELECT id FROM brolly));
SELECT test.ok((SELECT bool_and(status = 'pending' AND staff_note IS NULL) FROM claims WHERE item_id = (SELECT id FROM brolly)), 'undoing it opens the claims again');
SELECT decide_claim((SELECT id FROM claims WHERE item_id = (SELECT id FROM brolly) AND contact_email = 'ola@nd.example'), false);
SELECT test.become('other');
SELECT submit_claim((SELECT id FROM brolly), 'Second guess: a metal handle');
SELECT test.become('manager');
SELECT decide_claim((SELECT id FROM claims WHERE status = 'pending' AND item_id = (SELECT id FROM brolly) AND contact_email = 'ola@nd.example'), false);
SELECT test.become('other');
SELECT test.cannot($$SELECT submit_claim((SELECT id FROM brolly), 'Third guess: a plastic handle')$$, 'student keep guessing at the proof');

-- History
SELECT test.become('manager');
UPDATE items SET additional_notes = 'Torn strap' WHERE id = md5('i:pack')::uuid;
UPDATE items SET building = 'NDPD', specific_location = 'Locker 4' WHERE id = md5('i:pack')::uuid;
SELECT test.ok((SELECT string_agg(kind, ',' ORDER BY id) FROM item_events WHERE item_id = md5('i:pack')::uuid)
               = 'logged,handed_over,returned_to_desk,edited,moved', 'every step of an item is recorded in order',
               (SELECT string_agg(kind, ',' ORDER BY id) FROM item_events WHERE item_id = md5('i:pack')::uuid));
SELECT test.ok((SELECT actor_name FROM item_events WHERE kind = 'moved') = 'mia@nd.example', 'the record says who did it');
SELECT test.cannot('DELETE FROM item_events', 'staff erase history');
SELECT test.become('admin');
DELETE FROM items WHERE id = md5('i:pack')::uuid;
SELECT test.ok((SELECT detail->>'description' FROM item_events WHERE kind = 'deleted') = 'Navy blue backpack', 'history outlives a deleted item');

-- Student reports
SELECT test.become('manager');
SELECT accept_found_report(md5('r:1')::uuid, 'Silver water bottle', 'Water Bottle', '', false, false);
SELECT test.ok((SELECT count(*) FROM items i JOIN found_item_reports r ON r.accepted_item_id = i.id AND r.status = 'converted') = 1, 'accepting a report makes one item, linked both ways');
SELECT test.cannot($$SELECT accept_found_report(md5('r:1')::uuid, 'Silver water bottle', 'Water Bottle', '', false, false)$$, 'staff accept the same report twice');

-- Insights
SELECT test.become('admin');
SELECT test.ok(campus_overview()->'unmet_searches'->0->>'term' = 'trombone', 'insights list what students look for and do not find');
SELECT test.ok(jsonb_array_length(campus_overview(30)->'by_day') = 30, 'insights cover every day, including empty ones');
SELECT test.ok((SELECT sum((s->>'week')::int + (s->>'older')::int + (s->>'past')::int) FROM jsonb_array_elements(campus_overview()->'shelf') s) = (campus_overview()->>'on_shelf')::int
  AND (SELECT sum((s->>'past')::int) FROM jsonb_array_elements(campus_overview()->'shelf') s) = (campus_overview()->>'past_hold')::int, 'the waiting items by building add up to the whole shelf');
SELECT test.ok((SELECT sum(n::int) FROM jsonb_each_text(campus_overview(366)->'speed') AS e(k, n)) = (campus_overview(366)->>'returned')::int, 'every returned item is counted once by how long it waited');
SELECT test.become('gym');
SELECT test.ok((campus_overview()->>'logged')::int = 1, 'a manager''s insights cover their own building', campus_overview()->>'logged');
SELECT test.become('student');
SELECT test.cannot('SELECT campus_overview()', 'student read insights');
SELECT test.become(NULL);
SELECT test.cannot($$SELECT * FROM search_items('x')$$, 'signed-out visitor search');
SELECT test.cannot('SELECT * FROM claims', 'signed-out visitor read claims');
SELECT test.cannot('SELECT * FROM item_events', 'signed-out visitor read history');

-- What the functions do with full access: invite a colleague twice, and let someone new sign up.
RESET ROLE;
SELECT test.can($$INSERT INTO staff_invites (email, campus_slug, role, building_id, invited_by_user_id)
  VALUES ('kim@nd.example', 'nd', 'building_manager', md5('b:lib')::uuid, test.uid('admin'))
  ON CONFLICT (email, campus_slug) DO UPDATE SET role = excluded.role$$, 'admin invite a colleague');
SELECT test.can($$INSERT INTO staff_invites (email, campus_slug, role, building_id, invited_by_user_id)
  VALUES ('kim@nd.example', 'nd', 'campus_admin', NULL, test.uid('admin'))
  ON CONFLICT (email, campus_slug) DO UPDATE SET role = excluded.role, building_id = excluded.building_id$$, 'admin change that invitation');
SELECT test.can($$INSERT INTO auth.users (id, email) VALUES (test.uid('late'), 'late@mail.example')$$, 'someone new sign up');
SELECT test.ok(NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = test.uid('late')), 'signing up alone gives no campus');
