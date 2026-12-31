-- What the live database had before 26 December 2026 that the migrations do not: tables and triggers made by hand.
-- Applied by run.sh with SHAPE=live, so the last migration is tested against both.
DROP TABLE staff_invites;
CREATE TABLE staff_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  campus_slug text NOT NULL REFERENCES campuses(slug),
  role text NOT NULL,
  building_id uuid REFERENCES buildings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campus_slug, email, role, building_id)
);

CREATE FUNCTION public.mark_item_picked_up() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE items SET status = 'picked_up' WHERE id = NEW.item_id;
  RETURN NEW;
END $$;
CREATE TRIGGER on_pickup_created AFTER INSERT ON pickups FOR EACH ROW EXECUTE FUNCTION public.mark_item_picked_up();

ALTER TABLE items ADD COLUMN IF NOT EXISTS picked_up_at timestamptz;
CREATE FUNCTION public.set_picked_up_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'picked_up' AND NEW.picked_up_at IS NULL THEN NEW.picked_up_at := now(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_set_picked_up_at BEFORE UPDATE ON items FOR EACH ROW EXECUTE FUNCTION public.set_picked_up_at();

CREATE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email, role, campus_slug) VALUES (NEW.id, NEW.email, 'student', 'nd');
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
