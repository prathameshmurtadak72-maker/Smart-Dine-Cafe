ALTER TABLE orders
    ADD COLUMN payment_method VARCHAR(20) NOT NULL DEFAULT 'CASH',
    ADD COLUMN payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID';

ALTER TABLE orders
    ADD CONSTRAINT chk_orders_payment_method CHECK (payment_method IN ('CASH', 'ONLINE')),
    ADD CONSTRAINT chk_orders_payment_status CHECK (payment_status IN ('UNPAID', 'PAID'));
