CREATE TABLE reminder_devices (
  device_id uuid PRIMARY KEY REFERENCES device_sessions ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,channel text NOT NULL,target jsonb NOT NULL,
  classes text[] NOT NULL, zone text NOT NULL,quiet_start integer NOT NULL,quiet_end integer NOT NULL,
  primary_device boolean NOT NULL DEFAULT true, active boolean NOT NULL DEFAULT true,next_check timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX primary_reminder_device ON reminder_devices(owner_id) WHERE primary_device AND active;
CREATE TABLE notification_deliveries (
  device_id uuid REFERENCES reminder_devices ON DELETE CASCADE,event_key text NOT NULL,state text NOT NULL,
  receipt text,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(device_id,event_key)
);
CREATE TABLE device_events (
  owner_id uuid REFERENCES accounts ON DELETE CASCADE,device_id uuid REFERENCES device_sessions ON DELETE CASCADE,
  kind text NOT NULL,entity uuid NOT NULL,expires_at timestamptz NOT NULL,PRIMARY KEY(device_id,kind,entity)
);
