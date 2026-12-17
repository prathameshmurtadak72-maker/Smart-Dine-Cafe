create table restaurants(id uuid primary key, name varchar(120) not null, slug varchar(140) not null unique,
 active boolean not null default true, created_at timestamptz not null default now());
create table users(id uuid primary key, restaurant_id uuid references restaurants(id), email varchar(160) not null unique,
 password_hash varchar(100) not null, role varchar(30) not null check(role in
 ('SUPER_ADMIN','RESTAURANT_OWNER','MANAGER','KITCHEN','WAITER','CASHIER')), created_at timestamptz not null default now());
create table dining_tables(id uuid primary key, restaurant_id uuid not null references restaurants(id),
 label varchar(30) not null, seats int not null check(seats>0), qr_token varchar(64) not null unique,
 unique(restaurant_id,label));
