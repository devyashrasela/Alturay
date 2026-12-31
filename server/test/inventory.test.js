require('dotenv').config();
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');

const config = require('../src/config');
const app = require('../src/app');
const {
  sequelize,
  User,
  Business,
  BusinessMember,
  Warehouse,
  Product,
  StockLevel,
  StockMovement,
  StockTransfer,
  StockTransferItem,
  Invoice,
  InvoiceItem,
} = require('../src/models');
const { ensureDefaultWarehouse } = require('../src/services/warehouseService');

describe('Inventory Management Module — Comprehensive Integration Suite', () => {
  let server;
  let baseUrl;
  let userA;
  let userB;
  let tokenA;
  let tokenB;
  let bizA;
  let bizB;
  let whA1;
  let whA2;
  let whAInactive;
  let whB1;

  const request = async (token, method, path, body) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, json };
  };

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    userA = await User.create({
      name: 'Inv Test Owner A',
      email: `inv-a-${suffix}@example.com`,
      password_hash: 'hash_not_used_directly',
    });
    userB = await User.create({
      name: 'Inv Test Owner B',
      email: `inv-b-${suffix}@example.com`,
      password_hash: 'hash_not_used_directly',
    });

    tokenA = jwt.sign({ id: userA.id, email: userA.email }, config.jwt.secret, { expiresIn: '15m' });
    tokenB = jwt.sign({ id: userB.id, email: userB.email }, config.jwt.secret, { expiresIn: '15m' });

    bizA = await Business.create({ name: 'Test Biz A', qr_prefix: `ta-${suffix}` });
    bizB = await Business.create({ name: 'Test Biz B', qr_prefix: `tb-${suffix}` });

    await BusinessMember.create({ user_id: userA.id, business_id: bizA.id, role: 'owner' });
    await BusinessMember.create({ user_id: userB.id, business_id: bizB.id, role: 'owner' });

    whA1 = (await ensureDefaultWarehouse(bizA.id)).warehouse;
    whB1 = (await ensureDefaultWarehouse(bizB.id)).warehouse;
    whA2 = await Warehouse.create({
      business_id: bizA.id,
      name: 'Branch Warehouse A2',
      code: 'BR-A2',
      is_active: true,
    });
    whAInactive = await Warehouse.create({
      business_id: bizA.id,
      name: 'Inactive Warehouse',
      code: 'INACT-A',
      is_active: false,
    });
  });

  after(async () => {
    const bizIds = [bizA?.id, bizB?.id].filter(Boolean);
    if (bizIds.length > 0) {
      await StockMovement.destroy({ where: { business_id: bizIds }, force: true });
      const transfers = await StockTransfer.findAll({ where: { business_id: bizIds }, attributes: ['id'] });
      if (transfers.length > 0) {
        await StockTransferItem.destroy({ where: { transfer_id: transfers.map((t) => t.id) } });
        await StockTransfer.destroy({ where: { business_id: bizIds } });
      }
      const invoices = await Invoice.findAll({ where: { business_id: bizIds }, attributes: ['id'] });
      if (invoices.length > 0) {
        await InvoiceItem.destroy({ where: { invoice_id: invoices.map((i) => i.id) } });
        await Invoice.destroy({ where: { business_id: bizIds } });
      }
      await StockLevel.destroy({ where: { business_id: bizIds } });
      await Product.destroy({ where: { business_id: bizIds }, force: true });
      await Warehouse.destroy({ where: { business_id: bizIds } });
      await BusinessMember.destroy({ where: { business_id: bizIds } });
      await Business.destroy({ where: { id: bizIds } });
    }
    const userIds = [userA?.id, userB?.id].filter(Boolean);
    if (userIds.length > 0) {
      await User.destroy({ where: { id: userIds } });
    }
    if (server) server.close();
    await sequelize.close();
  });

  it('1 & 2. Enforces business-level and warehouse-level stock isolation', async () => {
    const prodA = await Product.create({ business_id: bizA.id, name: 'BizA Item', selling_price: 100, track_inventory: true });
    await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/in`, {
      warehouse_id: whA1.id,
      product_id: prodA.id,
      quantity: 12,
    });

    // User B cannot access Biz A warehouses, stock, or use Biz A warehouse in Biz B
    const crossWh = await request(tokenB, 'GET', `/businesses/${bizA.id}/warehouses`);
    assert.equal(crossWh.status, 403);

    const crossStock = await request(tokenB, 'GET', `/businesses/${bizA.id}/stock`);
    assert.equal(crossStock.status, 403);

    // Warehouse A2 has 0 stock while Warehouse A1 has 12
    const whA2Stock = await request(tokenA, 'GET', `/businesses/${bizA.id}/stock/warehouses/${whA2.id}`);
    assert.equal(whA2Stock.status, 200);
    assert.equal(whA2Stock.json.data.stock.length, 0);

    const whA1Stock = await request(tokenA, 'GET', `/businesses/${bizA.id}/stock/warehouses/${whA1.id}`);
    assert.equal(whA1Stock.status, 200);
    assert.equal(whA1Stock.json.data.stock[0].available_quantity, 12);
  });

  it('3 & 4. Records opening stock and prevents duplicate opening stock', async () => {
    const prod = await Product.create({ business_id: bizA.id, name: 'Opening Prod', selling_price: 50, track_inventory: true });

    const r1 = await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/opening`, {
      warehouse_id: whA1.id,
      product_id: prod.id,
      quantity: 20,
      unit_cost: 30,
    });
    assert.equal(r1.status, 201);
    assert.equal(Number(r1.json.data.stockLevel.quantity), 20);
    assert.equal(r1.json.data.movement.movement_type, 'opening_stock');

    const rDup = await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/opening`, {
      warehouse_id: whA1.id,
      product_id: prod.id,
      quantity: 10,
    });
    assert.equal(rDup.status, 409);
    assert.equal(rDup.json.error.code, 'DUPLICATE_OPENING_STOCK');
  });

  it('5, 6, 7 & 16. Supports stock in, stock out, adjustments, and fractional quantities', async () => {
    const prod = await Product.create({ business_id: bizA.id, name: 'Bulk Sugar', unit: 'kg', selling_price: 60, track_inventory: true });

    const rIn = await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/in`, {
      warehouse_id: whA1.id,
      product_id: prod.id,
      quantity: 10.75,
      unit_cost: 40,
    });
    assert.equal(rIn.status, 201);
    assert.equal(Number(rIn.json.data.stockLevel.quantity), 10.75);

    const rOut = await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/out`, {
      warehouse_id: whA1.id,
      product_id: prod.id,
      quantity: 3.25,
    });
    assert.equal(rOut.status, 201);
    assert.equal(Number(rOut.json.data.stockLevel.quantity), 7.5);

    const rAdjInc = await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/adjustments`, {
      warehouse_id: whA1.id,
      product_id: prod.id,
      quantity: 2.5,
      reason: 'Cycle count surplus',
    });
    assert.equal(rAdjInc.status, 201);
    assert.equal(Number(rAdjInc.json.data.stockLevel.quantity), 10);

    const rAdjDec = await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/adjustments`, {
      warehouse_id: whA1.id,
      product_id: prod.id,
      quantity: -1.5,
      reason: 'Spillage',
    });
    assert.equal(rAdjDec.status, 201);
    assert.equal(Number(rAdjDec.json.data.stockLevel.quantity), 8.5);
  });

  it('8, 9 & 10. Handles warehouse transfers, partial receiving, and transfer cancellation', async () => {
    const prod = await Product.create({ business_id: bizA.id, name: 'Transfer Item', selling_price: 80, track_inventory: true });
    await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/in`, {
      warehouse_id: whA1.id,
      product_id: prod.id,
      quantity: 20,
    });

    // Transfer 1: create -> dispatch -> partial receive -> complete
    const t1 = (await request(tokenA, 'POST', `/businesses/${bizA.id}/transfers`, {
      source_warehouse_id: whA1.id,
      destination_warehouse_id: whA2.id,
      items: [{ product_id: prod.id, quantity: 10 }],
    })).json.data.transfer;
    assert.equal(t1.status, 'draft');

    const d1 = await request(tokenA, 'POST', `/businesses/${bizA.id}/transfers/${t1.id}/dispatch`);
    assert.equal(d1.status, 200);
    assert.equal(d1.json.data.transfer.status, 'in_transit');

    const p1 = await request(tokenA, 'POST', `/businesses/${bizA.id}/transfers/${t1.id}/receive`, {
      items: [{ product_id: prod.id, received_quantity: 4 }],
    });
    assert.equal(p1.status, 200);
    assert.equal(p1.json.data.transfer.status, 'partially_received');

    // Cancel remaining 6 in-transit units -> restores 6 back to whA1 (10 + 6 = 16)
    const c1 = await request(tokenA, 'POST', `/businesses/${bizA.id}/transfers/${t1.id}/cancel`, {
      reason: 'Remaining cancelled',
    });
    assert.equal(c1.status, 200);
    assert.equal(c1.json.data.transfer.status, 'cancelled');

    const prodStock = await request(tokenA, 'GET', `/businesses/${bizA.id}/stock/products/${prod.id}`);
    const sWh1 = prodStock.json.data.warehouses.find((w) => w.warehouse_id === whA1.id);
    const sWh2 = prodStock.json.data.warehouses.find((w) => w.warehouse_id === whA2.id);
    assert.equal(sWh1.quantity, 16);
    assert.equal(sWh2.quantity, 4);
  });

  it('11, 12, 13, 14 & 15. Handles invoice issuance, cancellation, idempotency, concurrency, and overselling', async () => {
    const prod = await Product.create({ business_id: bizA.id, name: 'Invoice Race Item', selling_price: 100, track_inventory: true });
    await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/in`, {
      warehouse_id: whA1.id,
      product_id: prod.id,
      quantity: 10,
    });

    const inv1 = (await request(tokenA, 'POST', `/businesses/${bizA.id}/invoices`, {
      type: 'invoice',
      customer_name: 'Buyer 1',
      issue_date: '2026-12-30',
      warehouse_id: whA1.id,
      items: [{ product_id: prod.id, item_name: prod.name, unit_price: 100, quantity: 6 }],
    })).json.data.invoice;

    const inv2 = (await request(tokenA, 'POST', `/businesses/${bizA.id}/invoices`, {
      type: 'invoice',
      customer_name: 'Buyer 2',
      issue_date: '2026-12-30',
      warehouse_id: whA1.id,
      items: [{ product_id: prod.id, item_name: prod.name, unit_price: 100, quantity: 6 }],
    })).json.data.invoice;

    // Concurrent issuance of 6 + 6 against 10 available -> exactly 1 succeeds, 1 fails
    const [iss1, iss2] = await Promise.all([
      request(tokenA, 'PATCH', `/businesses/${bizA.id}/invoices/${inv1.id}/status`, { status: 'issued' }),
      request(tokenA, 'PATCH', `/businesses/${bizA.id}/invoices/${inv2.id}/status`, { status: 'issued' }),
    ]);
    const sortedStatuses = [iss1.status, iss2.status].sort();
    assert.deepEqual(sortedStatuses, [200, 400]);

    const winnerId = iss1.status === 200 ? inv1.id : inv2.id;

    // Duplicate issued request is idempotent
    const dupIssue = await request(tokenA, 'PATCH', `/businesses/${bizA.id}/invoices/${winnerId}/status`, { status: 'issued' });
    assert.equal(dupIssue.status, 200);

    // Cancel winner -> restores 6 back to 10
    const cancelRes = await request(tokenA, 'PATCH', `/businesses/${bizA.id}/invoices/${winnerId}/status`, { status: 'cancelled' });
    assert.equal(cancelRes.status, 200);

    // Duplicate cancel is idempotent
    const dupCancel = await request(tokenA, 'PATCH', `/businesses/${bizA.id}/invoices/${winnerId}/status`, { status: 'cancelled' });
    assert.equal(dupCancel.status, 200);

    const stockAfter = await request(tokenA, 'GET', `/businesses/${bizA.id}/stock/products/${prod.id}`);
    assert.equal(stockAfter.json.data.total_quantity, 10);
  });

  it('17 & 18. Rejects inactive warehouses and preserves historical stock for deleted/inactive products', async () => {
    const prod = await Product.create({ business_id: bizA.id, name: 'SoftDelete Prod', selling_price: 40, track_inventory: true });

    const rInact = await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/in`, {
      warehouse_id: whAInactive.id,
      product_id: prod.id,
      quantity: 5,
    });
    assert.equal(rInact.status, 400);
    assert.equal(rInact.json.error.code, 'INACTIVE_WAREHOUSE');

    await request(tokenA, 'POST', `/businesses/${bizA.id}/stock/in`, {
      warehouse_id: whA1.id,
      product_id: prod.id,
      quantity: 5,
    });

    // Soft-delete product via API -> historical movements remain intact
    const delRes = await request(tokenA, 'DELETE', `/businesses/${bizA.id}/products/${prod.id}`);
    assert.equal(delRes.status, 200);

    const mvCount = await StockMovement.count({ where: { business_id: bizA.id, product_id: prod.id } });
    assert.equal(mvCount, 1);
  });

  it('19 & 20. Preserves existing untracked product and invoice functionality', async () => {
    const prodRes = await request(tokenA, 'POST', `/businesses/${bizA.id}/products`, {
      name: 'Consulting Service',
      sku: '',
      selling_price: 500,
      cost_price: 300,
      tax_rate: 18,
    });
    assert.equal(prodRes.status, 201);
    assert.equal(prodRes.json.data.product.track_inventory, false);
    assert.equal(prodRes.json.data.product.sku, null);

    const invRes = await request(tokenA, 'POST', `/businesses/${bizA.id}/invoices`, {
      type: 'invoice',
      customer_name: 'Service Client',
      issue_date: '2026-12-30',
      items: [{ product_id: prodRes.json.data.product.id, item_name: 'Consulting Service', unit_price: 500, quantity: 1.5, tax_rate: 18 }],
    });
    assert.equal(invRes.status, 201);

    const issueRes = await request(tokenA, 'PATCH', `/businesses/${bizA.id}/invoices/${invRes.json.data.invoice.id}/status`, {
      status: 'issued',
    });
    assert.equal(issueRes.status, 200);
  });
});
