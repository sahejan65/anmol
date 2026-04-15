const router = require('express').Router();
const Order  = require('../models/Order');
const Cart   = require('../models/Cart');
const { requireAdmin } = require('../middleware/auth');

let io;
router.setIO = (socketIO) => { io = socketIO; };

// POST /api/orders  — place order (clears cart after)
router.post('/', async (req, res) => {
  try {
    const { sessionId, customerName, customerPhone, customerAddress, paymentMethod, items, total } = req.body;

    if (!sessionId || !customerName || !customerPhone || !items?.length)
      return res.status(400).json({ error: 'Missing required order fields' });

    if (customerPhone.replace(/\D/g, '').length < 10)
      return res.status(400).json({ error: 'Invalid phone number' });

    const order = await Order.create({
      sessionId, customerName, customerPhone, customerAddress,
      paymentMethod, items, total,
    });

    // Clear the cart after successful order
    await Cart.findOneAndDelete({ sessionId });

    // Notify admin in real-time
    if (io) io.emit('order:new', order);

    res.status(201).json({ success: true, orderId: order._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orders  — admin: list all orders
router.get('/', requireAdmin, async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 }).limit(200);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load orders' });
  }
});

// PATCH /api/orders/:id/status  — admin: update status
router.patch('/:id/status', requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (io) io.emit('order:updated', order);
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
