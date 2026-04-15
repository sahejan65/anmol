const router  = require('express').Router();
const Product = require('../models/Product');
const { requireAdmin } = require('../middleware/auth');

// Attach io instance (set in server.js)
let io;
router.setIO = (socketIO) => { io = socketIO; };

// ── PUBLIC ─────────────────────────────────────────────────────────────────

// GET /api/products  — all active products for storefront
router.get('/', async (req, res) => {
  try {
    const products = await Product.find({ active: true }).sort({ createdAt: -1 });
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load products' });
  }
});

// GET /api/products/all  — all products (admin view, active+inactive)
router.get('/all', requireAdmin, async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load products' });
  }
});

// GET /api/products/:id
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  } catch {
    res.status(404).json({ error: 'Product not found' });
  }
});

// ── ADMIN ONLY ──────────────────────────────────────────────────────────────

// POST /api/products  — create new product
router.post('/', requireAdmin, async (req, res) => {
  try {
    const { name, en, emoji, price, cat, image, hot, active, stock } = req.body;
    if (!name || !en || !price || !cat)
      return res.status(400).json({ error: 'name, en, price, cat are required' });

    const product = await Product.create({ name, en, emoji, price, cat, image, hot, active, stock });

    // 🔴 REAL-TIME: broadcast new product to all connected clients
    if (io) io.emit('product:created', product);

    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/products/:id  — update product
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const allowed = ['name', 'en', 'emoji', 'price', 'cat', 'image', 'hot', 'active', 'stock'];
    const updates = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!product) return res.status(404).json({ error: 'Product not found' });

    // 🔴 REAL-TIME: push update to all clients instantly
    if (io) io.emit('product:updated', product);

    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/products/:id
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    // 🔴 REAL-TIME: notify all clients
    if (io) io.emit('product:deleted', { id: req.params.id });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/products/:id/toggle  — toggle active/inactive
router.patch('/:id/toggle', requireAdmin, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    product.active = !product.active;
    await product.save();

    if (io) io.emit('product:updated', product);
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
