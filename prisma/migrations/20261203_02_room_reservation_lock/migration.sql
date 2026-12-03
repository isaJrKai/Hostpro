-- Guard room reservation overlaps even when a writer bypasses the API.
-- The key matches the API transaction lock in /api/rooms/reservations.
CREATE OR REPLACE FUNCTION hostpro_enforce_room_reservation_no_overlap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."status" IN ('CONFIRMED', 'CHECKED_IN') THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('room:' || NEW."businessId" || ':' || NEW."roomId", 0));
    IF EXISTS (
      SELECT 1 FROM "RoomReservation" existing
      WHERE existing."businessId" = NEW."businessId"
        AND existing."roomId" = NEW."roomId"
        AND existing."id" <> NEW."id"
        AND existing."status" IN ('CONFIRMED', 'CHECKED_IN')
        AND existing."checkIn" < NEW."checkOut"
        AND existing."checkOut" > NEW."checkIn"
    ) THEN
      RAISE EXCEPTION 'Room dates overlap another active reservation'
        USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "RoomReservation_no_overlap"
BEFORE INSERT OR UPDATE OF "businessId", "roomId", "checkIn", "checkOut", "status"
ON "RoomReservation"
FOR EACH ROW EXECUTE FUNCTION hostpro_enforce_room_reservation_no_overlap();
