-- Passkey credential storage. Existing user and password records are not modified.
CREATE TABLE webauthn_credentials (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credential_id BYTEA NOT NULL UNIQUE,
    public_key_cose BYTEA NOT NULL,
    signature_count BIGINT NOT NULL DEFAULT 0,
    transports VARCHAR(255),
    display_name VARCHAR(80) NOT NULL DEFAULT 'This device',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMPTZ
);

CREATE INDEX idx_webauthn_credentials_user_id
    ON webauthn_credentials(user_id);

-- Short-lived server-side ceremony state; challenges are never trusted from the client.
CREATE TABLE webauthn_challenges (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    ceremony_type VARCHAR(20) NOT NULL CHECK (ceremony_type IN ('REGISTRATION', 'AUTHENTICATION')),
    challenge BYTEA NOT NULL,
    request_json TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_webauthn_challenges_expiry
    ON webauthn_challenges(expires_at);
