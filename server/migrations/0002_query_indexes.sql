CREATE INDEX IF NOT EXISTS idx_audit_log_user_id_id ON audit_log (user_id, id);

CREATE INDEX IF NOT EXISTS idx_savings_snapshot_user_id_at ON savings_snapshot (user_id, at);

CREATE INDEX IF NOT EXISTS idx_tx_category_id ON tx (category_id);

CREATE INDEX IF NOT EXISTS idx_tx_account_id ON tx (account_id);
