/**
 * Demo catalog for the POS Terminal (frontend phase).
 * Will be replaced by products/categories from Laravel. Prices are in the store currency.
 */
export const categories = [
    { id: 'grocery', name: 'Grocery', subs: ['Dairy', 'Bakery', 'Snacks'] },
    { id: 'beverages', name: 'Beverages', subs: ['Soft drinks', 'Juices', 'Tea & coffee'] },
    { id: 'household', name: 'Household', subs: ['Cleaning', 'Kitchen'] },
    { id: 'personal', name: 'Personal care', subs: ['Hair', 'Skin', 'Oral care'] },
    { id: 'stationery', name: 'Stationery', subs: ['Writing', 'Paper'] },
];

const slug = (name) =>
    name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
// Product photo: storage/app/public/products/<name-slug>.jpg (e.g. fresh-milk.jpg), served at /storage/products/. Missing files show a placeholder.
const p = (id, name, desc, price, stock, cat, sub) => ({
    id,
    name,
    desc,
    price,
    stock,
    cat,
    sub,
    sku: `SKU-${String(id).padStart(4, '0')}`,
    image: `/storage/products/${slug(name)}.jpg`,
});

export const products = [
    p(1, 'Fresh milk', '1 litre · full cream', 1.2, 48, 'grocery', 'Dairy'),
    p(2, 'Plain yogurt', '500 g cup', 0.9, 30, 'grocery', 'Dairy'),
    p(3, 'Cheddar slices', '10 slices', 2.5, 12, 'grocery', 'Dairy'),
    p(4, 'Butter', '200 g block', 1.8, 0, 'grocery', 'Dairy'),
    p(5, 'Brown bread', 'Large loaf', 1.5, 22, 'grocery', 'Bakery'),
    p(6, 'Croissant', 'Butter · single', 0.8, 18, 'grocery', 'Bakery'),
    p(7, 'Rusk', 'Pack of 12', 1.1, 40, 'grocery', 'Bakery'),
    p(8, 'Potato chips', 'Salted · 70 g', 0.5, 85, 'grocery', 'Snacks'),
    p(9, 'Chocolate bar', 'Milk · 45 g', 0.7, 64, 'grocery', 'Snacks'),
    p(10, 'Salted peanuts', '150 g pack', 0.9, 7, 'grocery', 'Snacks'),

    p(11, 'Cola', '500 ml bottle', 0.6, 120, 'beverages', 'Soft drinks'),
    p(12, 'Lemon soda', '330 ml can', 0.5, 90, 'beverages', 'Soft drinks'),
    p(13, 'Mineral water', '1.5 litre', 0.4, 150, 'beverages', 'Soft drinks'),
    p(14, 'Orange juice', '1 litre · no sugar', 1.6, 26, 'beverages', 'Juices'),
    p(15, 'Mango nectar', '250 ml pack', 0.5, 4, 'beverages', 'Juices'),
    p(16, 'Green tea', '25 bags', 1.4, 35, 'beverages', 'Tea & coffee'),
    p(17, 'Black tea', '450 g jar', 3.2, 20, 'beverages', 'Tea & coffee'),
    p(18, 'Instant coffee', '100 g jar', 4.5, 9, 'beverages', 'Tea & coffee'),

    p(19, 'Dish soap', '750 ml lemon', 1.3, 44, 'household', 'Cleaning'),
    p(20, 'Floor cleaner', '1 litre · pine', 2.1, 16, 'household', 'Cleaning'),
    p(21, 'Laundry powder', '1 kg', 2.8, 25, 'household', 'Cleaning'),
    p(22, 'Kitchen towels', '2 rolls', 1.6, 30, 'household', 'Kitchen'),
    p(23, 'Aluminium foil', '10 m roll', 1.2, 0, 'household', 'Kitchen'),
    p(24, 'Trash bags', '30 pcs · large', 1.0, 50, 'household', 'Kitchen'),

    p(25, 'Shampoo', '400 ml · anti-dandruff', 3.4, 18, 'personal', 'Hair'),
    p(26, 'Hair oil', '200 ml coconut', 1.7, 22, 'personal', 'Hair'),
    p(27, 'Face wash', '100 ml · neem', 2.2, 14, 'personal', 'Skin'),
    p(28, 'Body lotion', '250 ml', 2.9, 6, 'personal', 'Skin'),
    p(29, 'Bath soap', 'Pack of 3', 1.5, 60, 'personal', 'Skin'),
    p(30, 'Toothpaste', '150 g · mint', 1.3, 45, 'personal', 'Oral care'),
    p(31, 'Toothbrush', 'Soft · twin pack', 1.0, 38, 'personal', 'Oral care'),

    p(32, 'Ball pens', 'Blue · pack of 10', 1.0, 70, 'stationery', 'Writing'),
    p(33, 'Pencils', 'HB · pack of 12', 0.8, 55, 'stationery', 'Writing'),
    p(34, 'Marker', 'Permanent · black', 0.6, 3, 'stationery', 'Writing'),
    p(35, 'Notebook', 'A5 · 100 pages', 1.2, 40, 'stationery', 'Paper'),
    p(36, 'Printer paper', 'A4 · 500 sheets', 4.8, 12, 'stationery', 'Paper'),
];

export const productById = Object.fromEntries(products.map((x) => [x.id, x]));
export const categoryById = Object.fromEntries(categories.map((c) => [c.id, c]));
