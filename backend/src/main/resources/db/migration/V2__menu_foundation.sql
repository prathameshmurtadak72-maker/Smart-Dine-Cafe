CREATE TABLE menu_categories (
    id UUID PRIMARY KEY,
    restaurant_id UUID NOT NULL REFERENCES restaurants(id),
    name VARCHAR(100) NOT NULL,
    description VARCHAR(500),
    display_order INT NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_menu_category_restaurant_name
        UNIQUE (restaurant_id, name),

    CONSTRAINT uq_menu_category_id_restaurant
        UNIQUE (id, restaurant_id)
);

CREATE TABLE menu_items (
    id UUID PRIMARY KEY,
    restaurant_id UUID NOT NULL REFERENCES restaurants(id),
    category_id UUID NOT NULL,
    name VARCHAR(150) NOT NULL,
    description VARCHAR(1000),
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    image_url VARCHAR(1000),
    is_veg BOOLEAN NOT NULL DEFAULT TRUE,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_menu_item_category
        FOREIGN KEY (category_id, restaurant_id)
        REFERENCES menu_categories(id, restaurant_id)
        ON DELETE CASCADE
);

CREATE INDEX idx_menu_categories_restaurant
    ON menu_categories(restaurant_id, active, display_order);

CREATE INDEX idx_menu_items_restaurant_category
    ON menu_items(restaurant_id, category_id, is_available, display_order);
