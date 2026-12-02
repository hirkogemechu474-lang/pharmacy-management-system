/**
 * Pharmacy Seed Data Script
 * Populates the database with test/demo data.
 *
 * Run with: npm run seed
 */

const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const fs = require('fs');
const path = require('path');

const envFilePath = path.join(__dirname, '.env');
if (fs.existsSync(envFilePath)) {
  const contents = fs.readFileSync(envFilePath, 'utf8');
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const separatorIndex = line.indexOf('=');
    if (separatorIndex !== -1) {
      const key = line.slice(0, separatorIndex).trim();
      const value = line.slice(separatorIndex + 1).trim();
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  }
}

const databaseUrl = process.env.DATABASE_URL?.trim();
const pool = new Pool(databaseUrl
  ? {
      connectionString: databaseUrl,
      ...(process.env.DATABASE_SSL === 'true'
        ? { ssl: { rejectUnauthorized: false } }
        : {}),
    }
  : {
      host: process.env.DATABASE_HOST,
      port: Number(process.env.DATABASE_PORT || 5432),
      user: process.env.DATABASE_USER,
      password: process.env.DATABASE_PASSWORD,
      database: process.env.DATABASE_NAME,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
    });

const SALT_ROUNDS = 12;
const SEED_KEY = 'pharmacy-demo-v1';

function assertSeedConfiguration() {
  if (!databaseUrl && (!process.env.DATABASE_HOST || !process.env.DATABASE_USER || !process.env.DATABASE_NAME || !process.env.DATABASE_PASSWORD)) {
    throw new Error('Set DATABASE_URL or DATABASE_HOST, DATABASE_USER, DATABASE_NAME and DATABASE_PASSWORD.');
  }
  if (process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Seeding is opt-in. Set ALLOW_DEMO_SEED=true after confirming the target database.');
  }
  if (!process.env.DEMO_PASSWORD || process.env.DEMO_PASSWORD.length < 12) {
    throw new Error('Set DEMO_PASSWORD to a value of at least 12 characters; no shared default password is used.');
  }
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_SEED !== 'true') {
    throw new Error('Production database seeding is disabled. Set ALLOW_PRODUCTION_SEED=true only when explicitly intended.');
  }
}

async function main() {
  assertSeedConfiguration();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [SEED_KEY]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS demo_seed_runs (
        seed_key varchar PRIMARY KEY,
        seeded_at timestamptz NOT NULL DEFAULT NOW()
      )
    `);
    const seedRun = await client.query(
      'SELECT seed_key FROM demo_seed_runs WHERE seed_key = $1',
      [SEED_KEY],
    );
    if (seedRun.rowCount > 0) {
      await client.query('COMMIT');
      console.log('Demo data is already seeded; no changes made.');
      return;
    }

    const legacySeedData = await client.query(
      `SELECT EXISTS (
         SELECT 1 FROM users WHERE email IN ('admin@pharmacy.com', 'employee@pharmacy.com', 'customer@pharmacy.com')
       ) OR EXISTS (
         SELECT 1 FROM purchases WHERE "invoiceNumber" LIKE 'INV-2025-%'
       ) AS found`,
    );
    if (legacySeedData.rows[0].found) {
      throw new Error('Unmarked demo records already exist. Refusing to duplicate them; inspect the database before seeding.');
    }

    console.log('Starting demo seed...\n');

    // ── 1. USERS ──────────────────────────────────────────────────────────
    const hashedPassword = await bcrypt.hash(process.env.DEMO_PASSWORD, SALT_ROUNDS);

    const insertedAccounts = await client.query(
      `INSERT INTO users (email, password, "firstName", "lastName", role, "isEmailVerified", "isTotpEnabled", "createdAt", "updatedAt")
       VALUES
          ($1, $2, 'Admin', 'User', 'admin', true, false, NOW(), NOW()),
          ($3, $2, 'Jane', 'Employee', 'employee', true, false, NOW(), NOW()),
          ($4, $2, 'Alex', 'Employee', 'employee', true, false, NOW(), NOW()),
          ($5, $2, 'Customer', 'One', 'customer', true, false, NOW(), NOW()),
          ($6, $2, 'Customer', 'Two', 'customer', true, false, NOW(), NOW()),
          ($7, $2, 'Customer', 'Three', 'customer', true, false, NOW(), NOW())
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, role`,
      [
        'admin@pharmacy.com',
        hashedPassword,
        'employee@pharmacy.com',
        'employee2@pharmacy.com',
        'customer@pharmacy.com',
        'customer2@pharmacy.com',
        'customer3@pharmacy.com',
      ]
    );
    if (insertedAccounts.rowCount !== 6) {
      throw new Error('One or more demo email addresses already exist; refusing to reuse or overwrite those accounts.');
    }

    const accountResult = await client.query(
      `SELECT id, email, role FROM users
       WHERE email = ANY($1::varchar[])`,
      [[
        'admin@pharmacy.com',
        'employee@pharmacy.com',
        'employee2@pharmacy.com',
        'customer@pharmacy.com',
        'customer2@pharmacy.com',
        'customer3@pharmacy.com',
      ]],
    );
    if (accountResult.rowCount !== 6) {
      throw new Error('Could not resolve all demo accounts; check for conflicting existing users.');
    }
    const users = accountResult.rows;
    const userByEmail = Object.fromEntries(users.map((u) => [u.email, u]));
    const expectedRoles = {
      'admin@pharmacy.com': 'admin',
      'employee@pharmacy.com': 'employee',
      'employee2@pharmacy.com': 'employee',
      'customer@pharmacy.com': 'customer',
      'customer2@pharmacy.com': 'customer',
      'customer3@pharmacy.com': 'customer',
    };
    if (users.some((user) => expectedRoles[user.email] !== user.role)) {
      throw new Error('A demo email is already registered with a different role; refusing to modify that account.');
    }
    const adminUser = userByEmail['admin@pharmacy.com'];
    const employeeUser = userByEmail['employee@pharmacy.com'];
    const customerUser = userByEmail['customer@pharmacy.com'];

    console.log(`✅ Created ${users.length} users`);

    // ── 2. CATEGORIES ─────────────────────────────────────────────────────
    const categoryResult = await client.query(
      `INSERT INTO categories (name, description, "createdAt", "updatedAt")
       VALUES
          ('Pain Relief', 'Analgesics and pain management medications', NOW(), NOW()),
          ('Antibiotics', 'Antibacterial and antimicrobial medications', NOW(), NOW()),
          ('Vitamins & Supplements', 'Dietary supplements and vitamins', NOW(), NOW()),
          ('Cold & Flu', 'Cold, flu, and respiratory relief', NOW(), NOW()),
          ('First Aid', 'Wound care and first aid supplies', NOW(), NOW()),
          ('Skin Care', 'Dermatological and skin care products', NOW(), NOW()),
          ('Digestive Health', 'Antacids and digestive aids', NOW(), NOW()),
          ('Pediatrics', 'Children''s medications and care', NOW(), NOW())
       ON CONFLICT (name) DO UPDATE SET
          description = EXCLUDED.description,
          "updatedAt" = NOW()
       RETURNING id, name`
    );

    const categories = categoryResult.rows;
    const catByName = {};
    categories.forEach((c) => { catByName[c.name] = c.id; });

    console.log(`✅ Created ${categories.length} categories`);

    // ── 3. SUPPLIERS ──────────────────────────────────────────────────────
    const supplierResult = await client.query(
      `INSERT INTO suppliers (name, "contactName", email, phone, address, "createdAt", "updatedAt")
       VALUES
          ('MediSupply Co.', 'Robert Chen', 'robert@medisupply.com', '555-0101', '123 Industrial Blvd, Suite 100', NOW(), NOW()),
          ('PharmaDirect', 'Sarah Williams', 'sarah@pharmadirect.com', '555-0102', '456 Wholesale Ave, Unit 5', NOW(), NOW()),
          ('HealthCare Distributors', 'Michael Torres', 'michael@healthcaredist.com', '555-0103', '789 Distribution Center Rd', NOW(), NOW()),
          ('Wellness Wholesale', 'Emily Davis', 'emily@wellnesswholesale.com', '555-0104', '321 Wellness Way', NOW(), NOW())
       ON CONFLICT (name) DO UPDATE SET
          "contactName" = EXCLUDED."contactName",
          email = EXCLUDED.email,
          phone = EXCLUDED.phone,
          address = EXCLUDED.address,
          "updatedAt" = NOW()
       RETURNING id, name`
    );

    const suppliers = supplierResult.rows;
    const supByName = {};
    suppliers.forEach((s) => { supByName[s.name] = s.id; });

    console.log(`✅ Created ${suppliers.length} suppliers`);

    // ── 4. PRODUCTS ───────────────────────────────────────────────────────
    const products = [
      { sku: 'IBU-200-001', name: 'Ibuprofen 200mg Tablets', barcode: '8901234567890', description: 'Pain relief and anti-inflammatory tablets', unit: 'tablet', salePrice: 8.99, category: 'Pain Relief', doesNotExpire: false },
      { sku: 'ACM-500-002', name: 'Acetaminophen 500mg Caplets', barcode: '8901234567891', description: 'Fever reducer and pain reliever', unit: 'caplet', salePrice: 6.50, category: 'Pain Relief', doesNotExpire: false },
      { sku: 'AMX-250-003', name: 'Amoxicillin 250mg Capsules', barcode: '8901234567892', description: 'Antibiotic for bacterial infections', unit: 'capsule', salePrice: 15.75, category: 'Antibiotics', doesNotExpire: false },
      { sku: 'VITC-500-004', name: 'Vitamin C 500mg Chewable', barcode: '8901234567893', description: 'Immune support supplement', unit: 'tablet', salePrice: 12.00, category: 'Vitamins & Supplements', doesNotExpire: true },
      { sku: 'CFR-001-005', name: 'Cold & Flu Relief Syrup', barcode: '8901234567894', description: 'Multi-symptom cold and flu relief', unit: 'bottle', salePrice: 9.99, category: 'Cold & Flu', doesNotExpire: false },
      { sku: 'BND-001-006', name: 'Adhesive Bandages Assorted', barcode: '8901234567895', description: 'Sterile adhesive bandages various sizes', unit: 'box', salePrice: 4.50, category: 'First Aid', doesNotExpire: true },
      { sku: 'ANT-001-007', name: 'Antacid Chewable Tablets', barcode: '8901234567896', description: 'Fast-acting heartburn relief', unit: 'tablet', salePrice: 5.75, category: 'Digestive Health', doesNotExpire: false },
      { sku: 'CPD-100-008', name: "Children's Pain Relief 100mg", barcode: '8901234567897', description: 'Pediatric pain and fever relief', unit: 'ml', salePrice: 7.25, category: 'Pediatrics', doesNotExpire: false },
      { sku: 'ALV-001-009', name: 'Aloe Vera Gel', barcode: '8901234567898', description: 'Soothing aloe vera skin gel', unit: 'tube', salePrice: 6.99, category: 'Skin Care', doesNotExpire: false },
      { sku: 'MVI-001-010', name: 'Multivitamin Daily', barcode: '8901234567899', description: 'Complete daily multivitamin', unit: 'tablet', salePrice: 14.50, category: 'Vitamins & Supplements', doesNotExpire: true },
    ];

    const productIds = [];
    for (const p of products) {
      const res = await client.query(
        `INSERT INTO products (sku, name, barcode, description, unit, "salePrice", "isActive", "doesNotExpire", "categoryId", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, true, $7, $8, NOW(), NOW())
         ON CONFLICT (sku) DO UPDATE SET
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            "salePrice" = EXCLUDED."salePrice",
            "categoryId" = EXCLUDED."categoryId",
            "updatedAt" = NOW()
         RETURNING id`,
        [p.sku, p.name, p.barcode, p.description, p.unit, p.salePrice, p.doesNotExpire, catByName[p.category]]
      );
      productIds.push({ id: res.rows[0].id, ...p });
    }

    console.log(`✅ Created ${productIds.length} products`);

    // ── 5. BATCHES ────────────────────────────────────────────────────────
    const now = new Date();
    const addDays = (date, days) => {
      const d = new Date(date);
      d.setDate(d.getDate() + days);
      return d;
    };

    const batches = [
      { productSku: 'IBU-200-001', batchNumber: 'IBU200-2025-001', expiry: addDays(now, 180), receivedQty: 500, onHand: 480, unitCost: 3.50, supplier: 'MediSupply Co.' },
      { productSku: 'IBU-200-001', batchNumber: 'IBU200-2025-002', expiry: addDays(now, 300), receivedQty: 300, onHand: 300, unitCost: 3.60, supplier: 'PharmaDirect' },
      { productSku: 'ACM-500-002', batchNumber: 'ACM500-2025-001', expiry: addDays(now, 200), receivedQty: 400, onHand: 385, unitCost: 2.80, supplier: 'MediSupply Co.' },
      { productSku: 'AMX-250-003', batchNumber: 'AMX250-2025-001', expiry: addDays(now, 90), receivedQty: 150, onHand: 145, unitCost: 8.20, supplier: 'HealthCare Distributors' },
      { productSku: 'AMX-250-003', batchNumber: 'AMX250-2025-002', expiry: addDays(now, 45), receivedQty: 80, onHand: 75, unitCost: 8.10, supplier: 'Wellness Wholesale' },
      { productSku: 'VITC-500-004', batchNumber: 'VITC500-2025-001', expiry: addDays(now, 500), receivedQty: 250, onHand: 250, unitCost: 5.00, supplier: 'PharmaDirect' },
      { productSku: 'CFR-001-005', batchNumber: 'CFR001-2025-001', expiry: addDays(now, 120), receivedQty: 120, onHand: 110, unitCost: 4.50, supplier: 'MediSupply Co.' },
      { productSku: 'BND-001-006', batchNumber: 'BND001-2025-001', expiry: addDays(now, 700), receivedQty: 200, onHand: 195, unitCost: 2.00, supplier: 'HealthCare Distributors' },
      { productSku: 'ANT-001-007', batchNumber: 'ANT001-2025-001', expiry: addDays(now, 400), receivedQty: 180, onHand: 170, unitCost: 2.50, supplier: 'Wellness Wholesale' },
      { productSku: 'CPD-100-008', batchNumber: 'CPD100-2025-001', expiry: addDays(now, 150), receivedQty: 90, onHand: 85, unitCost: 3.20, supplier: 'PharmaDirect' },
      { productSku: 'ALV-001-009', batchNumber: 'ALV001-2025-001', expiry: addDays(now, 550), receivedQty: 100, onHand: 98, unitCost: 3.50, supplier: 'MediSupply Co.' },
      { productSku: 'MVI-001-010', batchNumber: 'MVI001-2025-001', expiry: addDays(now, 600), receivedQty: 160, onHand: 160, unitCost: 6.00, supplier: 'PharmaDirect' },
    ];

    const batchIds = [];
    for (const b of batches) {
      const product = productIds.find((p) => p.sku === b.productSku);
      const supplier = suppliers.find((s) => s.name === b.supplier);
      const res = await client.query(
        `INSERT INTO batches ("productId", "supplierId", "batchNumber", "expiryDate", "receivedQuantity", "quantityOnHand", "quantityReserved", "unitCost", "receivedAt", notes, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $8, 'Seed batch', NOW(), NOW())
         ON CONFLICT ("productId", "batchNumber", (COALESCE("expiryDate", DATE '9999-12-31'))) DO UPDATE SET
            "quantityOnHand" = EXCLUDED."quantityOnHand",
            "updatedAt" = NOW()
         RETURNING id`,
        [product.id, supplier.id, b.batchNumber, b.expiry, b.receivedQty, b.onHand, b.unitCost, now]
      );
      batchIds.push({ id: res.rows[0].id, ...b, productId: product.id });
    }

    console.log(`✅ Created ${batchIds.length} batches`);

    // ── 6. PURCHASES ──────────────────────────────────────────────────────
    const purchases = [
      { supplier: 'MediSupply Co.', invoiceNumber: 'INV-2025-001', receivedBy: adminUser.id, notes: 'Quarterly restock order', items: [
        { productSku: 'IBU-200-001', batchNumber: 'IBU200-2025-001', quantity: 500, unitCost: 3.50 },
        { productSku: 'ACM-500-002', batchNumber: 'ACM500-2025-001', quantity: 400, unitCost: 2.80 },
        { productSku: 'BND-001-006', batchNumber: 'BND001-2025-001', quantity: 200, unitCost: 2.00 },
      ]},
      { supplier: 'PharmaDirect', invoiceNumber: 'INV-2025-002', receivedBy: employeeUser.id, notes: 'Monthly medication order', items: [
        { productSku: 'AMX-250-003', batchNumber: 'AMX250-2025-001', quantity: 150, unitCost: 8.20 },
        { productSku: 'VITC-500-004', batchNumber: 'VITC500-2025-001', quantity: 250, unitCost: 5.00 },
        { productSku: 'CPD-100-008', batchNumber: 'CPD100-2025-001', quantity: 90, unitCost: 3.20 },
      ]},
      { supplier: 'HealthCare Distributors', invoiceNumber: 'INV-2025-003', receivedBy: adminUser.id, notes: 'Antibiotic and first aid supplies', items: [
        { productSku: 'AMX-250-003', batchNumber: 'AMX250-2025-002', quantity: 80, unitCost: 8.10 },
        { productSku: 'CFR-001-005', batchNumber: 'CFR001-2025-001', quantity: 120, unitCost: 4.50 },
      ]},
      { supplier: 'Wellness Wholesale', invoiceNumber: 'INV-2025-004', receivedBy: employeeUser.id, notes: 'Digestive and skin care', items: [
        { productSku: 'ANT-001-007', batchNumber: 'ANT001-2025-001', quantity: 180, unitCost: 2.50 },
        { productSku: 'ALV-001-009', batchNumber: 'ALV001-2025-001', quantity: 100, unitCost: 3.50 },
        { productSku: 'MVI-001-010', batchNumber: 'MVI001-2025-001', quantity: 160, unitCost: 6.00 },
      ]},
    ];

    const purchaseIds = [];
    for (const p of purchases) {
      const supplier = suppliers.find((s) => s.name === p.supplier);
      const totalCost = p.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);

      const purchaseRes = await client.query(
        `INSERT INTO purchases ("supplierId", "receivedById", "invoiceNumber", notes, "receivedAt", "totalCost", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
         RETURNING id`,
        [supplier.id, p.receivedBy, p.invoiceNumber, p.notes, now, totalCost]
      );
      const purchaseId = purchaseRes.rows[0].id;
      purchaseIds.push(purchaseId);

      for (const item of p.items) {
        const product = productIds.find((pr) => pr.sku === item.productSku);
        const batch = batchIds.find((b) => b.batchNumber === item.batchNumber);
        const lineTotal = item.quantity * item.unitCost;

        await client.query(
          `INSERT INTO purchase_items ("purchaseId", "productId", "batchId", quantity, "unitCost", "lineTotal", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
          [purchaseId, product.id, batch.id, item.quantity, item.unitCost, lineTotal]
        );

        await client.query(
          `INSERT INTO stock_movements ("movementType", "referenceType", "productId", "batchId", "purchaseId", "purchaseItemId", quantity, "unitCost", "occurredAt", note, "createdAt")
           VALUES ('stock_in', 'purchase', $1, $2, $3, $4, $5, $6, $7, 'Purchase receipt', NOW())`,
          [product.id, batch.id, purchaseId, undefined, item.quantity, item.unitCost, now]
        );
      }
    }

    console.log(`✅ Created ${purchaseIds.length} purchases with items`);

    // ── 7. SALES ──────────────────────────────────────────────────────────
    const sales = [
      { soldBy: employeeUser.id, notes: 'Customer purchase - cash', items: [
        { productSku: 'IBU-200-001', quantity: 2, unitPrice: 8.99 },
        { productSku: 'VITC-500-004', quantity: 1, unitPrice: 12.00 },
      ]},
      { soldBy: employeeUser.id, notes: 'Customer purchase - card', items: [
        { productSku: 'ACM-500-002', quantity: 3, unitPrice: 6.50 },
        { productSku: 'BND-001-006', quantity: 1, unitPrice: 4.50 },
      ]},
      { soldBy: adminUser.id, notes: 'Pharmacy sale - insurance', items: [
        { productSku: 'AMX-250-003', quantity: 10, unitPrice: 15.75 },
        { productSku: 'ANT-001-007', quantity: 2, unitPrice: 5.75 },
      ]},
    ];

    const saleIds = [];
    for (const s of sales) {
      const totalAmount = s.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

      const saleRes = await client.query(
        `INSERT INTO sales ("soldById", notes, "soldAt", "totalAmount", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, NOW(), NOW())
         RETURNING id`,
        [s.soldBy, s.notes, now, totalAmount]
      );
      const saleId = saleRes.rows[0].id;
      saleIds.push(saleId);

      for (const item of s.items) {
        const product = productIds.find((pr) => pr.sku === item.productSku);
        const lineTotal = item.quantity * item.unitPrice;

        const availableBatch = batchIds.find((b) => b.productId === product.id && b.onHand >= item.quantity);
        if (!availableBatch) {
          console.warn(`⚠️  No batch with enough stock for ${product.name}, skipping sale item`);
          continue;
        }

        const saleItemRes = await client.query(
          `INSERT INTO sale_items ("saleId", "productId", quantity, "unitPrice", "lineTotal", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
           RETURNING id`,
          [saleId, product.id, item.quantity, item.unitPrice, lineTotal]
        );
        const saleItemId = saleItemRes.rows[0].id;

        await client.query(
          `INSERT INTO sale_item_allocations ("saleItemId", "batchId", quantity, "unitCost", "createdAt")
           VALUES ($1, $2, $3, $4, NOW())`,
          [saleItemId, availableBatch.id, item.quantity, availableBatch.unitCost]
        );

        await client.query(
          `UPDATE batches SET "quantityOnHand" = "quantityOnHand" - $1 WHERE id = $2`,
          [item.quantity, availableBatch.id]
        );

        await client.query(
          `INSERT INTO stock_movements ("movementType", "referenceType", "productId", "batchId", "saleId", "saleItemId", quantity, "unitPrice", "occurredAt", note, "createdAt")
           VALUES ('stock_out', 'sale', $1, $2, $3, $4, $5, $6, $7, 'Sale fulfillment', NOW())`,
          [product.id, availableBatch.id, saleId, saleItemId, item.quantity, item.unitPrice, now]
        );
      }
    }

    console.log(`✅ Created ${saleIds.length} sales with items`);

    // ── 8. SALE RETURNS ───────────────────────────────────────────────────
    const returns = [
      { saleId: saleIds[0], processedBy: employeeUser.id, reason: 'Customer returned unopened item', items: [
        { productSku: 'VITC-500-004', quantity: 1, unitPrice: 12.00 },
      ]},
    ];

    const returnIds = [];
    for (const r of returns) {
      const totalRefund = r.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

      const returnRes = await client.query(
        `INSERT INTO sale_returns ("saleId", "processedById", reason, "returnedAt", "totalRefund", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
         RETURNING id`,
        [r.saleId, r.processedBy, r.reason, now, totalRefund]
      );
      const returnId = returnRes.rows[0].id;
      returnIds.push(returnId);

      for (const item of r.items) {
        const product = productIds.find((pr) => pr.sku === item.productSku);
        const lineTotal = item.quantity * item.unitPrice;

        const saleItem = await client.query(
          `SELECT si.* FROM sale_items si WHERE si."saleId" = $1 AND si."productId" = $2 LIMIT 1`,
          [r.saleId, product.id]
        );

        if (saleItem.rows.length > 0) {
          await client.query(
            `INSERT INTO return_items ("returnId", "saleItemId", "productId", quantity, "unitPrice", "lineTotal", "createdAt", "updatedAt")
             VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
            [returnId, saleItem.rows[0].id, product.id, item.quantity, item.unitPrice, lineTotal]
          );

          const availableBatch = batchIds.find((b) => b.productId === product.id);
          if (availableBatch) {
            await client.query(
              `UPDATE batches SET "quantityOnHand" = "quantityOnHand" + $1 WHERE id = $2`,
              [item.quantity, availableBatch.id]
            );

            await client.query(
              `INSERT INTO stock_movements ("movementType", "referenceType", "productId", "batchId", "returnId", quantity, "unitPrice", "occurredAt", note, "createdAt")
               VALUES ('stock_in', 'return', $1, $2, $3, $4, $5, $6, 'Return restock', NOW())`,
              [product.id, availableBatch.id, returnId, item.quantity, item.unitPrice, now]
            );
          }
        }
      }
    }

    console.log(`✅ Created ${returnIds.length} sale returns`);

    // ── 9. CATALOG ORDERS AND DELIVERY ────────────────────────────────────
    await client.query(
      `INSERT INTO delivery_drivers (name, phone, email, "vehicleDescription", "isActive", notes, "createdAt", "updatedAt")
       VALUES ('Demo Driver', '555-0199', 'driver@example.com', 'Bicycle', true, 'Demo account', NOW(), NOW())
       ON CONFLICT (name) DO UPDATE SET
         phone = EXCLUDED.phone,
         email = EXCLUDED.email,
         "vehicleDescription" = EXCLUDED."vehicleDescription",
         "isActive" = EXCLUDED."isActive",
         "updatedAt" = NOW()
       RETURNING id`,
    );
    const orderProduct = productIds.find((product) => product.sku === 'IBU-200-001');
    const orderTotal = orderProduct.salePrice * 2;
    const orderResult = await client.query(
      `INSERT INTO catalog_orders (
         "orderNumber", "clientId", "assignedEmployeeId", "deliveryDriverId",
         status, notes, "paymentMethod", "totalAmount", "createdAt", "updatedAt"
       )
       VALUES ('DEMO-ORDER-001', $1, NULL, NULL, 'pending_assignment', 'Demo web order', 'cash', $2, NOW(), NOW())
       ON CONFLICT ("orderNumber") DO UPDATE SET
         "clientId" = EXCLUDED."clientId",
         "assignedEmployeeId" = NULL,
         "deliveryDriverId" = NULL,
         status = EXCLUDED.status,
         notes = EXCLUDED.notes,
         "paymentMethod" = EXCLUDED."paymentMethod",
         "totalAmount" = EXCLUDED."totalAmount",
         "updatedAt" = NOW()
       RETURNING id`,
      [customerUser.id, orderTotal],
    );
    await client.query(
      `INSERT INTO catalog_order_items ("orderId", "productId", quantity, "unitPrice", "lineTotal", "createdAt", "updatedAt")
       SELECT $1, $2, 2, $3, $4, NOW(), NOW()
       WHERE NOT EXISTS (
         SELECT 1 FROM catalog_order_items WHERE "orderId" = $1 AND "productId" = $2
       )`,
      [orderResult.rows[0].id, orderProduct.id, orderProduct.salePrice, orderTotal],
    );

    // ── 10. MESSAGES AND NOTIFICATIONS ───────────────────────────────────
    await client.query(
      `INSERT INTO chat_messages ("senderId", "recipientId", body, "createdAt")
       VALUES
         ($1, $2, 'Welcome! How can we help with your order?', NOW()),
         ($3, $1, 'I would like to ask about my order.', NOW())`,
      [employeeUser.id, customerUser.id, customerUser.id],
    );
    await client.query(
      `INSERT INTO broadcast_messages ("senderId", title, body, "audienceRoles", "createdAt")
       VALUES ($1, 'Welcome to the pharmacy workspace', 'Demo announcement for the pharmacy team.', $2, NOW())`,
      [adminUser.id, ['admin', 'employee']],
    );
    await client.query(
      `INSERT INTO notifications ("userId", type, severity, title, body, metadata, "dedupeKey", "isRead", "isResolved", "createdAt")
       VALUES
         ($1, 'order', 'info', 'Order received', 'Your demo order has been received.', $2, 'demo:customer-order', false, false, NOW()),
         ($3, 'system', 'success', 'Demo data is ready', 'The sample pharmacy workspace is ready to explore.', $4, 'demo:staff-ready', false, false, NOW()),
         ($5, 'low_stock', 'warning', 'Sample low-stock alert', 'Review the inventory dashboard for the demo alert.', $6, 'demo:low-stock', false, false, NOW())`,
      [
        customerUser.id,
        JSON.stringify({ orderNumber: 'DEMO-ORDER-001' }),
        employeeUser.id,
        JSON.stringify({ source: 'demo-seed' }),
        adminUser.id,
        JSON.stringify({ source: 'demo-seed' }),
      ],
    );

    // ── 11. MEETINGS AND CALL HISTORY ─────────────────────────────────────
    const meetingResult = await client.query(
      `INSERT INTO meetings (title, agenda, "scheduledStartAt", "durationMinutes", state, "hostId", "createdAt", "updatedAt")
       VALUES ('Demo team check-in', 'Review inventory and customer orders.', NOW() + INTERVAL '1 day', 30, 'scheduled', $1, NOW(), NOW())
       RETURNING id`,
      [adminUser.id],
    );
    const meetingId = meetingResult.rows[0].id;
    await client.query(
      `INSERT INTO meeting_participants ("meetingId", "userId", role, status, "invitedById", "createdAt", "updatedAt")
       VALUES
         ($1, $2, 'host', 'accepted', $2, NOW(), NOW()),
         ($1, $3, 'invitee', 'invited', $2, NOW(), NOW())`,
      [meetingId, adminUser.id, employeeUser.id],
    );
    await client.query(
      `INSERT INTO meeting_notes ("meetingId", "authorId", content, "createdAt", "updatedAt")
       VALUES ($1, $2, 'Demo agenda: review stock levels, incoming purchases, and customer orders.', NOW(), NOW())`,
      [meetingId, adminUser.id],
    );

    const callResult = await client.query(
      `INSERT INTO call_sessions (type, status, "callerId", "receiverId", "startedAt", "endedAt", "durationSeconds", "endedReason", "createdAt", "updatedAt")
       VALUES ('voice', 'ended', $1, $2, NOW() - INTERVAL '10 minutes', NOW() - INTERVAL '9 minutes', 60, 'completed', NOW(), NOW())
       RETURNING id`,
      [employeeUser.id, adminUser.id],
    );
    await client.query(
      `INSERT INTO call_participants ("callId", "userId", role, "joinedAt", "leftAt", "microphoneMuted", "cameraEnabled", "createdAt", "updatedAt")
       VALUES
         ($1, $2, 'caller', NOW() - INTERVAL '10 minutes', NOW() - INTERVAL '9 minutes', false, false, NOW(), NOW()),
         ($1, $3, 'receiver', NOW() - INTERVAL '10 minutes', NOW() - INTERVAL '9 minutes', false, false, NOW(), NOW())`,
      [callResult.rows[0].id, employeeUser.id, adminUser.id],
    );

    await client.query(
      'INSERT INTO demo_seed_runs (seed_key) VALUES ($1)',
      [SEED_KEY],
    );
    await client.query('COMMIT');

    console.log('\n🎉 Seed data created successfully!');
    console.log('Demo accounts: admin@pharmacy.com, employee@pharmacy.com, employee2@pharmacy.com, customer@pharmacy.com, customer2@pharmacy.com, customer3@pharmacy.com');
    console.log('Use the DEMO_PASSWORD value supplied to this command for each demo account.');

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Seed failed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('❌ Seed script failed:', err);
  process.exit(1);
});
