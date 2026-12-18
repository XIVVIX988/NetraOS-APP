-- A rejected opt-in can be recorded before its device row exists.
-- Keep the account ownership cascade, but do not require a device row for
-- idempotency records describing rejected or not-yet-provisioned operations.
alter table netra_private.push_device_operations
  drop constraint if exists push_device_operations_device_fk;
