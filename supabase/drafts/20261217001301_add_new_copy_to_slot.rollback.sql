-- Rollback for 20261217001301_add_new_copy_to_slot.sql. Removes the function only; copies it created stay.
DROP FUNCTION IF EXISTS public.add_new_copy_to_slot(uuid, integer, text, text, text);
