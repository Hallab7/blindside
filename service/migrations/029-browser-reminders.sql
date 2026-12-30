-- Retire legacy registrations while retaining delivery history.
UPDATE reminder_devices SET active = false WHERE channel <> 'web' AND active;
