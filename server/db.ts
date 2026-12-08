import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve('data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'house_of_rashid.db'));
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      address TEXT DEFAULT '',
      city TEXT DEFAULT '',
      province TEXT DEFAULT '',
      reset_token_hash TEXT,
      reset_expires_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'super_admin',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      banner_image TEXT DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      brand TEXT NOT NULL DEFAULT 'House of Rashid',
      sku TEXT NOT NULL UNIQUE,
      price REAL NOT NULL,
      old_price REAL,
      discount_percent INTEGER NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 25,
      gender TEXT NOT NULL DEFAULT 'Unisex',
      sub_collection TEXT DEFAULT '',
      fragrance_family TEXT DEFAULT '',
      watch_style TEXT DEFAULT '',
      bag_type TEXT DEFAULT '',
      color TEXT DEFAULT '',
      scent_notes TEXT DEFAULT '',
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      featured INTEGER NOT NULL DEFAULT 0,
      is_best_seller INTEGER NOT NULL DEFAULT 0,
      is_new_arrival INTEGER NOT NULL DEFAULT 0,
      rating_avg REAL NOT NULL DEFAULT 4.9,
      review_count INTEGER NOT NULL DEFAULT 0,
      is_sample INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS product_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewer_name TEXT NOT NULL,
      reviewer_city TEXT DEFAULT 'Lahore',
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      is_approved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS wishlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      province TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery',
      payment_status TEXT NOT NULL DEFAULT 'Pending',
      order_status TEXT NOT NULL DEFAULT 'Order Placed',
      subtotal REAL NOT NULL,
      shipping_fee REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT DEFAULT '',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Unread',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS website_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      setting_key TEXT NOT NULL UNIQUE,
      setting_value TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      subject_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);

  const catCount = db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number };
  if (catCount.c === 0) {
    const insertCat = db.prepare(
      'INSERT INTO categories (id, name, slug, description, banner_image, display_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertCat.run(1, 'Perfumes', 'perfumes', 'Extrait and Eau de Parfum creations crafted around rare oud, ambergris, damask rose, and sunlit citrus.', '/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.15_PM_0f10c382.jpeg', 1);
    insertCat.run(2, 'Watches', 'watches', 'Precision dress and chronograph timepieces forged in brushed steel, rose gold PVD, and sapphire crystal.', '/assets/images/showcase-watch-banner.jpg', 2);
    insertCat.run(3, 'Bags', 'bags', 'Structured top-handle satchels, Saffiano leather totes, and evening clutches finished with gold-plated clasps.', '/assets/images/showcase-bag-banner.jpg', 3);
  }

  const prodCount = db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number };
  if (prodCount.c === 0) {
    const insertProd = db.prepare(`
      INSERT INTO products (
        id, category_id, name, slug, brand, sku, price, old_price, discount_percent,
        stock, gender, sub_collection, fragrance_family, watch_style, bag_type, color,
        scent_notes, short_description, description, featured, is_best_seller, is_new_arrival,
        rating_avg, review_count, is_sample
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertImg = db.prepare(
      'INSERT INTO product_images (product_id, image_url, is_primary, sort_order) VALUES (?, ?, ?, ?)'
    );

    const seedProducts: Array<[
      number, number, string, string, string, string, number, number | null, number,
      number, string, string, string, string, string, string,
      string, string, string, number, number, number, number, number, number, string[]
    ]> = [
      [1, 1, 'Deep Ember', 'deep-ember', 'House of Rashid', 'HR-PRF-001', 19999, 24999, 20, 42, 'Men', 'Signature Extrait', 'Amber', '', '', 'Burgundy', 'Amber Resin · Smoked Oud · Warm Spice', 'Rich crimson-glass extrait blending smoked agarwood, spiced cardamom, and glowing amber.', 'Deep Ember opens with warm cardamom and roasted pink pepper before unfolding into smoked oud, cedarwood, and deep amber resin. Presented in our signature burgundy keepsake cylinder.', 1, 1, 1, 4.96, 124, 0, ['/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.15_PM__1__cff3bc6e.jpeg', '/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.15_PM_0f10c382.jpeg']],
      [2, 1, 'Sharp Horizon', 'sharp-horizon', 'House of Rashid', 'HR-PRF-002', 18999, 22500, 16, 35, 'Men', 'Signature Extrait', 'Woody', '', '', 'Obsidian', 'Black Pepper · Cedarwood · Crisp Vetiver', 'Bold nocturnal obsidian-glass fragrance crafted for crisp, commanding presence.', 'Sharp Horizon pairs crisp Calabrian bergamot and cracked black pepper with dry Atlas cedar and Haitian vetiver. Presented in our gloss black cylinder.', 1, 1, 0, 4.93, 98, 0, ['/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.15_PM_0f10c382.jpeg']],
      [3, 1, 'Roseveil', 'roseveil', 'House of Rashid', 'HR-PRF-003', 17999, 21000, 14, 28, 'Women', 'Atelier Privé', 'Floral', '', '', 'Emerald', 'Damask Rose · Green Fig · Velvet Musk', 'Lush damask rose and crushed green botanicals veiled in soft cashmere musk.', 'Roseveil balances dew-fresh emerald fig leaf and crimson damask rose over creamy sandalwood and soft skin musk. Presented in our emerald cylinder.', 1, 1, 1, 4.91, 86, 0, ['/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.16_PM__1__22b25d38.jpeg']],
      [4, 1, 'Prism Dew', 'prism-dew', 'House of Rashid', 'HR-PRF-004', 16999, 19999, 15, 50, 'Women', 'Atelier Privé', 'Fresh', '', '', 'Blush', 'Pink Peony · White Tea · Luminous Musk', 'Airy pink peony petals, white tea blossom, and delicate sunlit musk.', 'Prism Dew captures effortless daytime grace with radiant pink peony, white tea mist, and crystalline musk. Presented in our blush rose cylinder.', 1, 1, 1, 4.90, 72, 0, ['/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.16_PM__2__095c3990.jpeg']],
      [5, 1, 'Royal Ridge', 'royal-ridge', 'House of Rashid', 'HR-PRF-005', 19499, 22999, 15, 31, 'Unisex', 'Royal Reserve', 'Oriental', '', '', 'Royal Navy', 'Kashmiri Saffron · Royal Oud · Tonka', 'Regal sapphire-blue extrait weaving saffron threads through warm oud and tonka.', 'Royal Ridge layers golden saffron and lavender over aged royal oud, roasted tonka bean, and warm ambergris. Presented in our royal navy cylinder.', 1, 1, 0, 4.95, 64, 0, ['/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.16_PM_30258c7b.jpeg']],
      [17, 2, 'Azure Integrated Steel Watch', 'azure-integrated-steel-watch', 'House of Rashid Horology', 'HR-WTC-006', 54999, 64999, 15, 20, 'Men', 'Premium Watches', '', 'Dress', '', 'Blue', 'Sunburst Blue Dial · Integrated Steel Bracelet · Date', 'Brushed 316L integrated steel bracelet watch with deep sunburst blue dial.', 'Precision everyday luxury featuring an integrated brushed stainless steel bracelet, luminous baton indices, and a crisp date aperture at 3 o’clock.', 1, 0, 1, 4.95, 31, 0, ['/assets/aistudio/image_8f37d043.png']],
      [18, 2, 'Sveston Pulsate Obsidian Steel', 'sveston-pulsate-obsidian-steel', 'Sveston Heritage', 'HR-WTC-007', 49999, 58999, 15, 22, 'Men', 'Premium Watches', '', 'Automatic', '', 'Silver', 'Presidential Link · Cyclops Date · 50m WR', 'Silver presidential-link timepiece with obsidian black dial and cyclops date.', 'Classic architectural proportions pairing a rich jet-black dial, luminous bar markers, and a fluted bezel aesthetic on brushed presidential steel links.', 1, 0, 1, 4.94, 42, 0, ['/assets/aistudio/image_cddb0e95.png']],
      [19, 2, 'Ebony & Gold Ceramic Dress Watch', 'ebony-gold-ceramic-watch', 'House of Rashid Horology', 'HR-WTC-008', 44999, 52000, 13, 24, 'Unisex', 'Casual Watches', '', 'Dress', '', 'Black Gold', 'High-Gloss Black Ceramic · Gold Trim · Crystal Markers', 'Ultra-sleek black ceramic dress timepiece framed in warm gold links.', 'Sculpted in mirror-black ceramic with warm gold accents and diamond-cut quarter-hour indices for refined evening wear.', 1, 0, 1, 4.92, 28, 0, ['/assets/aistudio/image_672af5d2.png']],
      [20, 2, 'Matte Noir Arabic Edition', 'matte-noir-arabic-watch', 'House of Rashid Horology', 'HR-WTC-009', 42999, null, 0, 26, 'Unisex', 'Casual Watches', '', 'Minimalist', '', 'Matte Black', 'Matte Octagonal Case · Eastern Arabic Numerals', 'Stealth matte-black octagonal watch featuring raised Eastern Arabic numerals.', 'Minimalist monochrome horology crafted with an octagonal matte bezel, tonal Eastern Arabic hour markers, and an integrated stealth bracelet.', 1, 0, 1, 4.97, 53, 0, ['/assets/aistudio/image_ba302107.png']],
      [21, 3, 'Ivory Structured Satchel', 'ivory-structured-satchel', 'House of Rashid Atelier', 'HR-BAG-006', 23999, 28500, 16, 20, 'Women', 'Handbags', '', '', 'Handbags', 'Cream', 'Warm Ivory Leather · Gold Clasps · Crossbody Strap', 'Tailored ivory top-handle satchel with detachable crossbody strap and gold hardware.', 'Clean trapeze silhouette crafted in supple cream-ivory leather with rolled twin handles, reinforced stitching, and versatile shoulder carry.', 1, 0, 1, 4.94, 37, 0, ['/assets/aistudio/image_965e6cba.png']],
      [22, 3, 'Cognac Atelier Tote & Pouch Set', 'cognac-atelier-tote-set', 'House of Rashid Atelier', 'HR-BAG-007', 26999, 31999, 16, 18, 'Women', 'Tote Bags', '', '', 'Tote Bags', 'Cognac', 'Smooth Cognac Leather · Matching Zip Pouch', 'Generous cognac leather tote accompanied by a matching zippered cosmetic pouch.', 'Designed for effortless work-to-weekend transitions with tall flat shoulder straps, structured side gussets, and a coordinated zip pouch.', 1, 0, 1, 4.93, 44, 0, ['/assets/aistudio/image_445a9ec5.png']],
      [23, 3, 'Noir Trio Leather Handbag Set', 'noir-trio-handbag-set', 'House of Rashid Atelier', 'HR-BAG-008', 32999, 38999, 15, 15, 'Women', 'Handbags', '', '', 'Handbags', 'Black', '3-Piece Pebbled Black Leather · Tote, Crossbody & Clutch', 'Coordinated 3-piece black leather collection: structured handbag, crossbody, and clutch.', 'A complete wardrobe ensemble in fine-grain obsidian leather featuring a roomy top-handle tote, zip crossbody bag, and slim envelope clutch.', 1, 0, 1, 4.96, 58, 0, ['/assets/aistudio/image_2c6e1fe5.png']],
      [24, 3, 'Espresso Pleated Bucket Bag', 'espresso-pleated-bucket-bag', 'House of Rashid Atelier', 'HR-BAG-009', 25499, 29999, 15, 22, 'Women', 'Shoulder Bags', '', '', 'Shoulder Bags', 'Espresso', 'Deep Espresso Calfskin · Pleated Silhouette · Gold Grommets', 'Sculpted deep espresso bucket bag with soft pleats and brushed gold hardware.', 'Artisanal pleated folds gather effortlessly around polished gold grommets, completed with a short shoulder handle and adjustable crossbody strap.', 1, 0, 1, 4.91, 29, 0, ['/assets/aistudio/image_506c7f77.png']]
    ];

    for (const p of seedProducts) {
      const imgs = p[25];
      insertProd.run(
        p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8],
        p[9], p[10], p[11], p[12], p[13], p[14], p[15],
        p[16], p[17], p[18], p[19], p[20], p[21], p[22], p[23], p[24]
      );
      imgs.forEach((url, idx) => {
        insertImg.run(p[0], url, idx === 0 ? 1 : 0, idx + 1);
      });
    }

    const insertRev = db.prepare(
      'INSERT INTO product_reviews (product_id, reviewer_name, reviewer_city, rating, comment, is_approved) VALUES (?, ?, ?, ?, ?, 1)'
    );
    insertRev.run(1, 'Ayesha Khan', 'Lahore', 5, 'Absolutely loved the quality! Fast delivery and a deeply memorable oud signature.');
    insertRev.run(1, 'Hamza Tariq', 'Islamabad', 5, 'Lasts easily over 10 hours on fabric. Packaging feels genuinely royal.');
    insertRev.run(17, 'Zainab Raza', 'Karachi', 5, 'Gifted the Azure Integrated Steel Watch to my husband — the sunburst dial is exquisite.');
    insertRev.run(21, 'Mehreen Siddiqui', 'Lahore', 5, 'The Ivory Structured Satchel leather finish and gold clasps look even richer in person.');
  }

  // Upgrade existing sample perfume rows (ids 1..5) cleanly
  const legacyCheck = db.prepare("SELECT id FROM products WHERE id = 1 AND slug = 'rashid-noir'").get();
  if (legacyCheck) {
    const sampleUpdates: Array<[number, string, string, string, string, string, string, string, string]> = [
      [1, 'Deep Ember', 'deep-ember', 'Amber', 'Men', 'Amber Resin · Smoked Oud · Warm Spice', 'Rich crimson-glass extrait blending smoked agarwood, spiced cardamom, and glowing amber.', 'Deep Ember opens with warm cardamom and roasted pink pepper before unfolding into smoked oud, cedarwood, and deep amber resin.', '/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.15_PM__1__cff3bc6e.jpeg'],
      [2, 'Sharp Horizon', 'sharp-horizon', 'Woody', 'Men', 'Black Pepper · Cedarwood · Crisp Vetiver', 'Bold nocturnal obsidian-glass fragrance crafted for crisp, commanding presence.', 'Sharp Horizon pairs crisp Calabrian bergamot and cracked black pepper with dry Atlas cedar and Haitian vetiver.', '/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.15_PM_0f10c382.jpeg'],
      [3, 'Roseveil', 'roseveil', 'Floral', 'Women', 'Damask Rose · Green Fig · Velvet Musk', 'Lush damask rose and crushed green botanicals veiled in soft cashmere musk.', 'Roseveil balances dew-fresh emerald fig leaf and crimson damask rose over creamy sandalwood and soft skin musk.', '/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.16_PM__1__22b25d38.jpeg'],
      [4, 'Prism Dew', 'prism-dew', 'Fresh', 'Women', 'Pink Peony · White Tea · Luminous Musk', 'Airy pink peony petals, white tea blossom, and delicate sunlit musk.', 'Prism Dew captures effortless daytime grace with radiant pink peony, white tea mist, and crystalline musk.', '/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.16_PM__2__095c3990.jpeg'],
      [5, 'Royal Ridge', 'royal-ridge', 'Oriental', 'Unisex', 'Kashmiri Saffron · Royal Oud · Tonka', 'Regal sapphire-blue extrait weaving saffron threads through warm oud and tonka.', 'Royal Ridge layers golden saffron and lavender over aged royal oud, roasted tonka bean, and warm ambergris.', '/assets/aistudio/WhatsApp_Image_2026-12-07_at_6.39.16_PM_30258c7b.jpeg'],
    ];
    const updP = db.prepare('UPDATE products SET name = ?, slug = ?, fragrance_family = ?, gender = ?, scent_notes = ?, short_description = ?, description = ?, is_sample = 0 WHERE id = ?');
    const delImg = db.prepare('DELETE FROM product_images WHERE product_id = ?');
    const insImg = db.prepare('INSERT INTO product_images (product_id, image_url, is_primary, sort_order) VALUES (?, ?, 1, 1)');
    for (const [id, name, slug, fam, gen, notes, shortDesc, desc, img] of sampleUpdates) {
      updP.run(name, slug, fam, gen, notes, shortDesc, desc, id);
      delImg.run(id);
      insImg.run(id, img);
    }
  }

  // Incrementally ensure newly added Watches (17..20) and Bags (21..24) exist in persisted SQLite databases
  const newAdditions: Array<[
    number, number, string, string, string, string, number, number | null, number,
    number, string, string, string, string, string, string,
    string, string, string, number, number, number, number, number, number, string
  ]> = [
    [17, 2, 'Azure Integrated Steel Watch', 'azure-integrated-steel-watch', 'House of Rashid Horology', 'HR-WTC-006', 54999, 64999, 15, 20, 'Men', 'Premium Watches', '', 'Dress', '', 'Blue', 'Sunburst Blue Dial · Integrated Steel Bracelet · Date', 'Brushed 316L integrated steel bracelet watch with deep sunburst blue dial.', 'Precision everyday luxury featuring an integrated brushed stainless steel bracelet, luminous baton indices, and a crisp date aperture at 3 o’clock.', 1, 0, 1, 4.95, 31, 0, '/assets/aistudio/image_8f37d043.png'],
    [18, 2, 'Sveston Pulsate Obsidian Steel', 'sveston-pulsate-obsidian-steel', 'Sveston Heritage', 'HR-WTC-007', 49999, 58999, 15, 22, 'Men', 'Premium Watches', '', 'Automatic', '', 'Silver', 'Presidential Link · Cyclops Date · 50m WR', 'Silver presidential-link timepiece with obsidian black dial and cyclops date.', 'Classic architectural proportions pairing a rich jet-black dial, luminous bar markers, and a fluted bezel aesthetic on brushed presidential steel links.', 1, 0, 1, 4.94, 42, 0, '/assets/aistudio/image_cddb0e95.png'],
    [19, 2, 'Ebony & Gold Ceramic Dress Watch', 'ebony-gold-ceramic-watch', 'House of Rashid Horology', 'HR-WTC-008', 44999, 52000, 13, 24, 'Unisex', 'Casual Watches', '', 'Dress', '', 'Black Gold', 'High-Gloss Black Ceramic · Gold Trim · Crystal Markers', 'Ultra-sleek black ceramic dress timepiece framed in warm gold links.', 'Sculpted in mirror-black ceramic with warm gold accents and diamond-cut quarter-hour indices for refined evening wear.', 1, 0, 1, 4.92, 28, 0, '/assets/aistudio/image_672af5d2.png'],
    [20, 2, 'Matte Noir Arabic Edition', 'matte-noir-arabic-watch', 'House of Rashid Horology', 'HR-WTC-009', 42999, null, 0, 26, 'Unisex', 'Casual Watches', '', 'Minimalist', '', 'Matte Black', 'Matte Octagonal Case · Eastern Arabic Numerals', 'Stealth matte-black octagonal watch featuring raised Eastern Arabic numerals.', 'Minimalist monochrome horology crafted with an octagonal matte bezel, tonal Eastern Arabic hour markers, and an integrated stealth bracelet.', 1, 0, 1, 4.97, 53, 0, '/assets/aistudio/image_ba302107.png'],
    [21, 3, 'Ivory Structured Satchel', 'ivory-structured-satchel', 'House of Rashid Atelier', 'HR-BAG-006', 23999, 28500, 16, 20, 'Women', 'Handbags', '', '', 'Handbags', 'Cream', 'Warm Ivory Leather · Gold Clasps · Crossbody Strap', 'Tailored ivory top-handle satchel with detachable crossbody strap and gold hardware.', 'Clean trapeze silhouette crafted in supple cream-ivory leather with rolled twin handles, reinforced stitching, and versatile shoulder carry.', 1, 0, 1, 4.94, 37, 0, '/assets/aistudio/image_965e6cba.png'],
    [22, 3, 'Cognac Atelier Tote & Pouch Set', 'cognac-atelier-tote-set', 'House of Rashid Atelier', 'HR-BAG-007', 26999, 31999, 16, 18, 'Women', 'Tote Bags', '', '', 'Tote Bags', 'Cognac', 'Smooth Cognac Leather · Matching Zip Pouch', 'Generous cognac leather tote accompanied by a matching zippered cosmetic pouch.', 'Designed for effortless work-to-weekend transitions with tall flat shoulder straps, structured side gussets, and a coordinated zip pouch.', 1, 0, 1, 4.93, 44, 0, '/assets/aistudio/image_445a9ec5.png'],
    [23, 3, 'Noir Trio Leather Handbag Set', 'noir-trio-handbag-set', 'House of Rashid Atelier', 'HR-BAG-008', 32999, 38999, 15, 15, 'Women', 'Handbags', '', '', 'Handbags', 'Black', '3-Piece Pebbled Black Leather · Tote, Crossbody & Clutch', 'Coordinated 3-piece black leather collection: structured handbag, crossbody, and clutch.', 'A complete wardrobe ensemble in fine-grain obsidian leather featuring a roomy top-handle tote, zip crossbody bag, and slim envelope clutch.', 1, 0, 1, 4.96, 58, 0, '/assets/aistudio/image_2c6e1fe5.png'],
    [24, 3, 'Espresso Pleated Bucket Bag', 'espresso-pleated-bucket-bag', 'House of Rashid Atelier', 'HR-BAG-009', 25499, 29999, 15, 22, 'Women', 'Shoulder Bags', '', '', 'Shoulder Bags', 'Espresso', 'Deep Espresso Calfskin · Pleated Silhouette · Gold Grommets', 'Sculpted deep espresso bucket bag with soft pleats and brushed gold hardware.', 'Artisanal pleated folds gather effortlessly around polished gold grommets, completed with a short shoulder handle and adjustable crossbody strap.', 1, 0, 1, 4.91, 29, 0, '/assets/aistudio/image_506c7f77.png']
  ];

  const checkExistingProd = db.prepare('SELECT id FROM products WHERE id = ? OR slug = ?');
  const insertExtraProd = db.prepare(`
    INSERT INTO products (
      id, category_id, name, slug, brand, sku, price, old_price, discount_percent,
      stock, gender, sub_collection, fragrance_family, watch_style, bag_type, color,
      scent_notes, short_description, description, featured, is_best_seller, is_new_arrival,
      rating_avg, review_count, is_sample
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertExtraImg = db.prepare(
    'INSERT INTO product_images (product_id, image_url, is_primary, sort_order) VALUES (?, ?, 1, 1)'
  );
  for (const p of newAdditions) {
    const exists = checkExistingProd.get(p[0], p[3]);
    if (!exists) {
      insertExtraProd.run(
        p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8],
        p[9], p[10], p[11], p[12], p[13], p[14], p[15],
        p[16], p[17], p[18], p[19], p[20], p[21], p[22], p[23], p[24]
      );
      insertExtraImg.run(p[0], p[25]);
    }
  }

  // Remove any previously seeded placeholder/non-user-image products (IDs 6..16) from existing SQLite DBs
  const removedSampleIds = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
  const countOrdersRef = db.prepare('SELECT COUNT(*) as c FROM order_items WHERE product_id = ?');
  const remCart = db.prepare('DELETE FROM cart_items WHERE product_id = ?');
  const remWish = db.prepare('DELETE FROM wishlist WHERE product_id = ?');
  const remRev = db.prepare('DELETE FROM product_reviews WHERE product_id = ?');
  const remImgs = db.prepare('DELETE FROM product_images WHERE product_id = ?');
  const remProd = db.prepare('DELETE FROM products WHERE id = ?');
  for (const rid of removedSampleIds) {
    const existingRow = db.prepare('SELECT id FROM products WHERE id = ?').get(rid);
    if (!existingRow) continue;
    remCart.run(rid);
    remWish.run(rid);
    remRev.run(rid);
    const orderRef = countOrdersRef.get(rid) as { c: number };
    if (orderRef.c === 0) {
      remImgs.run(rid);
      remProd.run(rid);
    }
  }

  // Strip "(Sample)" suffix from the 5 user-image perfumes in existing SQLite DBs
  db.prepare("UPDATE products SET name = REPLACE(name, ' (Sample)', ''), is_sample = 0 WHERE id IN (1, 2, 3, 4, 5)").run();

  const settingsCount = db.prepare('SELECT COUNT(*) as c FROM website_settings').get() as { c: number };
  if (settingsCount.c === 0) {
    const insertSet = db.prepare('INSERT INTO website_settings (setting_key, setting_value) VALUES (?, ?)');
    const defaults: Array<[string, string]> = [
      ['site_name', 'House of Rashid'],
      ['announcement_text', 'Free Shipping Across Pakistan | Easy Returns Within 7 Days'],
      ['hero_headline', 'Discover the Art of Fragrance'],
      ['hero_subtitle', 'Premium Perfumes. Timeless Elegance.'],
      ['contact_phone', 'Set store phone in Admin Settings'],
      ['contact_whatsapp', 'Set WhatsApp number in Admin Settings'],
      ['contact_email', 'concierge@houseofrashid.example'],
      ['contact_address', 'Flagship Boutique Address (Editable in Admin Panel)'],
      ['social_instagram', 'https://instagram.com'],
      ['social_facebook', 'https://facebook.com'],
      ['social_tiktok', 'https://tiktok.com'],
      ['shipping_fee_pkr', '0'],
      ['bank_transfer_instructions', 'Configure Bank IBAN, JazzCash, and Easypaisa details in Admin Settings before enabling manual transfers.']
    ];
    for (const [k, v] of defaults) {
      insertSet.run(k, v);
    }
  }
}
