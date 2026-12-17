ALTER TABLE orders
    ADD COLUMN customer_name VARCHAR(100),
    ADD COLUMN customer_phone VARCHAR(20),
    ADD COLUMN customer_key UUID;

CREATE INDEX idx_orders_customer_history
    ON orders (restaurant_id, customer_key, created_at DESC);

CREATE INDEX idx_orders_customer_phone
    ON orders (restaurant_id, customer_phone);