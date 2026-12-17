ALTER TABLE restaurants
    ADD COLUMN wifi_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN wifi_ssid VARCHAR(80),
    ADD COLUMN wifi_password VARCHAR(128);
