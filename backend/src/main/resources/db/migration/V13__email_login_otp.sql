-- Short-lived hashed email OTP challenges; existing account data is untouched.
CREATE TABLE email_login_otps (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    otp_hash VARCHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_email_login_otps_user_created
    ON email_login_otps(user_id, created_at DESC);
CREATE INDEX idx_email_login_otps_expiry
    ON email_login_otps(expires_at);
