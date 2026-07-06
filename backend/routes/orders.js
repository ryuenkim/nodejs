const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');
const db = require('../models');
const { isAuthenticatedUser } = require('../middlewares/auth');

const Order = db.Order;
const OrderItem = db.OrderItem;
const Item = db.Item;

function formatShippingAddress(shippingAddress) {
  if (!shippingAddress) return '';
  if (typeof shippingAddress === 'string') {
    return shippingAddress.trim();
  }
  if (typeof shippingAddress === 'object') {
    const lines = [
      shippingAddress.addressLine1,
      shippingAddress.addressLine2,
      shippingAddress.city,
      shippingAddress.state,
      shippingAddress.zip,
      shippingAddress.country
    ].filter(Boolean);
    return lines.join(', ');
  }
  return String(shippingAddress).trim();
}

async function generateReceiptPdf(order, items) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const buffers = [];

    doc.on('data', (chunk) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    doc.font('Helvetica-Bold').fontSize(20).text('MysteryPopShop Receipt', { underline: true });
    doc.moveDown();
    doc.font('Helvetica').fontSize(12);
    doc.text(`Order #: ${order.id}`);
    doc.text(`Date: ${order.createdAt ? new Date(order.createdAt).toLocaleString() : new Date().toLocaleString()}`);
    doc.text(`Customer: ${order.customer_name}`);
    doc.text(`Email: ${order.email}`);
    doc.moveDown();

    doc.text('Shipping Address:', { underline: true });
    doc.font('Helvetica').text(order.shipping_address || 'N/A');
    doc.moveDown();

    doc.text('Order items:', { underline: true });
    items.forEach((item) => {
      const itemLine = `${item.quantity} × ${item.item_name} @ $${Number(item.price).toFixed(2)} = $${(item.quantity * Number(item.price)).toFixed(2)}`;
      doc.text(itemLine);
    });
    doc.moveDown();

    doc.font('Helvetica-Bold').text(`Total Amount: $${Number(order.total_amount).toFixed(2)}`);
    doc.moveDown();
    doc.font('Helvetica').text('Thank you for your purchase from MysteryPopShop!');
    doc.end();
  });
}

function createMailTransporter() {
  const host = process.env.MAILTRAP_HOST || 'sandbox.smtp.mailtrap.io';
  const port = Number(process.env.MAILTRAP_PORT || 2525);
  const user = process.env.MAILTRAP_USER;
  const pass = process.env.MAILTRAP_PASS;

  if (!user || !pass) {
    console.warn('Mailtrap credentials not configured. Please define MAILTRAP_USER and MAILTRAP_PASS in your .env file to enable transactional email notifications.');
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: false,
    auth: {
      user,
      pass
    }
  });
}

async function sendReceiptEmail(user, order, orderItems) {
  const transporter = createMailTransporter();
  if (!transporter) {
    return { sent: false, reason: 'Mailtrap not configured' };
  }

  const pdfBuffer = await generateReceiptPdf(order, orderItems);
  const mailOptions = {
    from: process.env.MAIL_FROM || 'MysteryPopShop <no-reply@mysterypopshop.com>',
    to: user.email || order.email,
    subject: `Your MysteryPopShop receipt for order #${order.id}`,
    text: `Hi ${user.name},\n\nThank you for your order. Your receipt is attached as a PDF.\n\nOrder #${order.id}\nTotal: $${Number(order.total_amount).toFixed(2)}\n\nRegards,\nMysteryPopShop`,
    html: `<p>Hi ${user.name},</p><p>Thank you for your order. Your receipt is attached as a PDF.</p><p>Order #${order.id}<br/>Total: $${Number(order.total_amount).toFixed(2)}</p><p>Regards,<br/>MysteryPopShop</p>`,
    attachments: [
      {
        filename: `receipt-order-${order.id}.pdf`,
        content: pdfBuffer,
        contentType: 'application/pdf'
      }
    ]
  };

  await transporter.sendMail(mailOptions);
  return { sent: true };
}

router.post('/checkout', isAuthenticatedUser, async (req, res) => {
  try {
    const { cart, shippingAddress, contactPhone, paymentMethod, notes } = req.body;
    const items = Array.isArray(cart) ? cart : [];

    if (!items.length) {
      return res.status(400).json({ success: false, message: 'Cart is empty' });
    }

    const totalAmount = items.reduce((sum, item) => {
      const price = Number(item.price || 0);
      const qty = Number(item.qty || 1);
      return sum + price * qty;
    }, 0);

    const shippingText = formatShippingAddress(shippingAddress);
    const noteParts = [];
    if (contactPhone) noteParts.push(`Contact: ${contactPhone}`);
    if (paymentMethod) noteParts.push(`Payment: ${paymentMethod}`);
    if (notes) noteParts.push(`Note: ${notes}`);

    const order = await Order.create({
      user_id: req.user.id,
      customer_name: req.user.name,
      email: req.user.email,
      total_amount: totalAmount,
      status: 'pending',
      payment_status: 'paid',
      shipping_address: shippingText || null,
      notes: noteParts.length ? noteParts.join(' | ') : null
    });

    const orderItems = [];

    for (const item of items) {
      const itemId = Number(item.id);
      const product = await Item.findByPk(itemId);
      if (!product) {
        continue;
      }

      const quantity = Math.max(1, Number(item.qty || 1));
      const unitPrice = Number(item.price || product.price || 0);

      orderItems.push({
        order_id: order.id,
        item_id: product.id,
        item_name: product.name,
        quantity,
        price: unitPrice
      });

      if (Number(product.stock) >= 0) {
        await product.update({ stock: Math.max(0, Number(product.stock) - quantity) });
      }
    }

    if (orderItems.length) {
      await OrderItem.bulkCreate(orderItems);
    }

    let receiptEmailSent = false;
    let emailError = null;
    try {
      const receiptResult = await sendReceiptEmail(req.user, order, orderItems);
      receiptEmailSent = Boolean(receiptResult.sent);
      if (!receiptResult.sent) {
        emailError = receiptResult.reason || 'Receipt email was not sent';
      }
    } catch (emailErr) {
      emailError = emailErr.message;
      console.warn('Receipt email could not be sent:', emailErr);
    }

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: {
        order,
        items: orderItems,
        receiptEmailSent,
        emailError
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.get('/orders', isAuthenticatedUser, async (req, res) => {
  try {
    const orders = await Order.findAll({
      where: { user_id: req.user.id },
      order: [['created_at', 'DESC']],
      include: [{ model: db.OrderItem, as: 'items' }]
    });

    res.json({ success: true, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

async function sendOrderUpdateEmail(order, orderItems) {
  const transporter = createMailTransporter();
  if (!transporter) {
    return { sent: false, reason: 'Mailtrap not configured' };
  }

  const pdfBuffer = await generateReceiptPdf(order, orderItems);
  const mailOptions = {
    from: process.env.MAIL_FROM || 'MysteryPopShop <no-reply@mysterypopshop.com>',
    to: order.email,
    subject: `MysteryPopShop: Order #${order.id} status updated to ${order.status}`,
    text: `Hi ${order.customer_name || 'Customer'},\n\nWe have updated your order #${order.id} status.\n\nNew Status: ${order.status}\nPayment Status: ${order.payment_status}\nTotal: $${Number(order.total_amount).toFixed(2)}\n\nYour receipt is attached to this email as a PDF.\n\nRegards,\nMysteryPopShop`,
    html: `<p>Hi ${order.customer_name || 'Customer'},</p><p>We have updated your order <strong>#${order.id}</strong> status.</p><p><strong>New Status:</strong> ${order.status}<br/><strong>Payment Status:</strong> ${order.payment_status}<br/><strong>Total:</strong> $${Number(order.total_amount).toFixed(2)}</p><p>Your receipt is attached to this email as a PDF.</p><p>Regards,<br/>MysteryPopShop</p>`,
    attachments: [
      {
        filename: `receipt-order-${order.id}.pdf`,
        content: pdfBuffer,
        contentType: 'application/pdf'
      }
    ]
  };

  await transporter.sendMail(mailOptions);
  return { sent: true };
}

router.sendOrderUpdateEmail = sendOrderUpdateEmail;

module.exports = router;
