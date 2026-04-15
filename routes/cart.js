const router  = require('express').Router();
const Cart    = require('../models/Cart');
const Product = require('../models/Product');

// Helper: populate cart items with current product data
async function populateCart(cart) {
  if (!cart || !cart.items.length) return { items: [], total: 0, count: 0 };

  const productIds = cart.items.map(i => i.productId);
  const products   = await Product.find({ _id: { $in: productIds } });
  const productMap = {};
  products.forEach(p => { productMap[p._id.toHexString()] = p; });

  let total = 0;
  let count = 0;
  const items = cart.items
    .map(item => {
      const p = productMap[item.productId.toHexString()];
      if (!p) return null;  // product deleted — skip
      const lineTotal = p.price * item.qty;
      total += lineTotal;
      count += item.qty;
      return {
        productId:   p._id,
        id:          p._id,           // alias for frontend
        name:        p.name,
        en:          p.en,
        emoji:       p.emoji,
        price:       p.price,         // always current price
        priceAtAdd:  item.priceAtAdd,
        image:       p.image,
        cat:         p.cat,
        qty:         item.qty,
        lineTotal,
      };
    })
    .filter(Boolean);                 // remove nulls (deleted products)

  return { items, total, count };
}

// GET /api/cart/:sessionId
router.get('/:sessionId', async (req, res) => {
  try {
    const cart = await Cart.findOne({ sessionId: req.params.sessionId });
    if (!cart) return res.json({ items: [], total: 0, count: 0 });
    const populated = await populateCart(cart);
    res.json(populated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load cart' });
  }
});

// POST /api/cart/:sessionId/add
// Body: { productId, qty? }
router.post('/:sessionId/add', async (req, res) => {
  try {
    const { productId, qty = 1 } = req.body;
    if (!productId) return res.status(400).json({ error: 'productId is required' });

    // Validate product exists and is active
    const product = await Product.findOne({ _id: productId, active: true });
    if (!product) return res.status(404).json({ error: 'Product not found or inactive' });

    let cart = await Cart.findOne({ sessionId: req.params.sessionId });
    if (!cart) {
      cart = new Cart({ sessionId: req.params.sessionId, items: [] });
    }

    const existingIdx = cart.items.findIndex(
      i => i.productId.toHexString() === productId
    );

    if (existingIdx >= 0) {
      cart.items[existingIdx].qty += qty;
    } else {
      cart.items.push({ productId, qty, priceAtAdd: product.price });
    }

    cart.updatedAt = new Date();
    await cart.save();

    const populated = await populateCart(cart);
    res.json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/cart/:sessionId/item/:productId
// Body: { qty }  — set exact quantity (0 = remove)
router.put('/:sessionId/item/:productId', async (req, res) => {
  try {
    const { qty } = req.body;
    if (qty === undefined) return res.status(400).json({ error: 'qty is required' });

    const cart = await Cart.findOne({ sessionId: req.params.sessionId });
    if (!cart) return res.status(404).json({ error: 'Cart not found' });

    const idx = cart.items.findIndex(
      i => i.productId.toHexString() === req.params.productId
    );

    if (idx < 0) return res.status(404).json({ error: 'Item not in cart' });

    if (qty <= 0) {
      cart.items.splice(idx, 1);    // remove item
    } else {
      cart.items[idx].qty = qty;    // update qty
    }

    cart.updatedAt = new Date();
    await cart.save();

    const populated = await populateCart(cart);
    res.json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/cart/:sessionId/item/:productId  — remove one item
router.delete('/:sessionId/item/:productId', async (req, res) => {
  try {
    const cart = await Cart.findOne({ sessionId: req.params.sessionId });
    if (!cart) return res.status(404).json({ error: 'Cart not found' });

    cart.items = cart.items.filter(
      i => i.productId.toHexString() !== req.params.productId
    );
    cart.updatedAt = new Date();
    await cart.save();

    const populated = await populateCart(cart);
    res.json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/cart/:sessionId  — clear entire cart
router.delete('/:sessionId', async (req, res) => {
  try {
    await Cart.findOneAndDelete({ sessionId: req.params.sessionId });
    res.json({ items: [], total: 0, count: 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to clear cart' });
  }
});

module.exports = router;
