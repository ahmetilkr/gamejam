-- Düzeltme ve denetim geçmişi yalnızca eklenir: satırlar değiştirilemez ve silinemez.
CREATE FUNCTION reject_row_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER earning_adjustments_append_only BEFORE UPDATE OR DELETE ON "earning_adjustments"
  FOR EACH ROW EXECUTE FUNCTION reject_row_change();
--> statement-breakpoint
CREATE TRIGGER attendance_changes_append_only BEFORE UPDATE OR DELETE ON "attendance_changes"
  FOR EACH ROW EXECUTE FUNCTION reject_row_change();
--> statement-breakpoint
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION reject_row_change();
