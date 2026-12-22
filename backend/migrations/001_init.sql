create table settings (
  key   text primary key,
  value jsonb not null
);

create table media (
  id         uuid primary key default gen_random_uuid(),
  mime       text not null,
  bytes      bytea not null,
  created_at timestamptz not null default now()
);

-- Svi iznosi su u feninzima (cijeli brojevi), da nema grešaka zaokruživanja.
create table products (
  id          serial primary key,
  slug        text not null unique,
  name        text not null,
  brand       text not null,
  category    text not null check (category in ('okviri','suncane','sociva','oprema')),
  gender      text not null default 'unisex' check (gender in ('zenske','muske','unisex','djecije')),
  shape       text,
  material    text,
  lens_width  int,
  bridge      int,
  temple      int,
  price       int not null check (price >= 0),
  old_price   int check (old_price is null or old_price > price),
  description text not null default '',
  attrs       jsonb not null default '{}',
  featured    boolean not null default false,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table variants (
  id         serial primary key,
  product_id int not null references products(id) on delete cascade,
  name       text not null,
  color      text not null,
  color2     text,
  pattern    text not null default 'puna',
  tint       text,
  stock      int not null default 0 check (stock >= 0),
  media_id   uuid references media(id) on delete set null,
  sort       int not null default 0
);
create index variants_product_idx on variants(product_id);

create table services (
  id          serial primary key,
  slug        text not null unique,
  name        text not null,
  summary     text not null,
  description text not null default '',
  duration    int not null check (duration between 5 and 240),
  price       int not null check (price >= 0),
  bookable    boolean not null default true,
  active      boolean not null default true,
  sort        int not null default 0
);

create table appointments (
  id           serial primary key,
  service_id   int not null references services(id),
  service_name text not null,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  name         text not null,
  phone        text not null,
  email        text,
  note         text,
  status       text not null default 'zakazan' check (status in ('zakazan','zavrsen','nije_dosao','otkazan')),
  created_at   timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Baza garantuje da se dva termina nikad ne preklope, i kad dvoje kliknu istovremeno.
  constraint appointments_no_overlap exclude using gist (tstzrange(starts_at, ends_at) with &&) where (status <> 'otkazan')
);

create sequence order_number_seq start 1001;

create table orders (
  id           serial primary key,
  number       text not null unique,
  status       text not null default 'nova' check (status in ('nova','potvrdjena','u_izradi','spremna','poslana','zavrsena','otkazana')),
  name         text not null,
  phone        text not null,
  email        text,
  delivery     text not null check (delivery in ('dostava','preuzimanje')),
  address      text,
  city         text,
  zip          text,
  note         text,
  subtotal     int not null,
  delivery_fee int not null,
  total        int not null,
  created_at   timestamptz not null default now()
);
create index orders_created_idx on orders(created_at desc);

create table order_items (
  id           serial primary key,
  order_id     int not null references orders(id) on delete cascade,
  product_id   int references products(id) on delete set null,
  variant_id   int references variants(id) on delete set null,
  name         text not null,
  variant_name text not null,
  qty          int not null check (qty > 0),
  unit_price   int not null,
  config       jsonb not null default '{}'
);
create index order_items_order_idx on order_items(order_id);

create table messages (
  id         serial primary key,
  name       text not null,
  contact    text not null,
  body       text not null,
  handled    boolean not null default false,
  created_at timestamptz not null default now()
);
