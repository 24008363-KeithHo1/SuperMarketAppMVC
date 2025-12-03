const Order = require('../models/Order');
const Product = require('../models/Product');
const db = require('../db');

const OrderController = {
    checkout: (req, res) => {
        const cart = req.session.cart;
        const user = req.session.user;

        if (!cart || cart.length === 0) {
            req.flash('error', 'Your cart is empty');
            return res.redirect('/cart');
        }

        // Calculate total
        const totalAmount = cart.reduce((total, item) => total + (item.price * item.quantity), 0);

        // Acquire a connection from the pool for this transaction
        db.getConnection((err, connection) => {
            if (err) {
                console.error('Error getting DB connection from pool:', err);
                req.flash('error', 'Error processing order');
                return res.redirect('/cart');
            }

            connection.beginTransaction((err) => {
                if (err) {
                    connection.release();
                    console.error('Error starting DB transaction:', err);
                    req.flash('error', 'Error processing order');
                    return res.redirect('/cart');
                }

                // insert order
                connection.query('INSERT INTO orders (user_id, total_amount) VALUES (?, ?)', [user.id, totalAmount], (err, result) => {
                    if (err) {
                        return connection.rollback(() => {
                            connection.release();
                            console.error('Error creating order:', err);
                            req.flash('error', 'Error processing order');
                            return res.redirect('/cart');
                        });
                    }

                    const orderId = result.insertId;

                    // process items sequentially
                    let idx = 0;
                    const processNext = () => {
                        if (idx >= cart.length) {
                            // commit
                            return connection.commit((errCommit) => {
                                if (errCommit) {
                                    return connection.rollback(() => {
                                        connection.release();
                                        console.error('Error committing transaction:', errCommit);
                                        req.flash('error', 'Error finalizing order');
                                        return res.redirect('/cart');
                                    });
                                }

                                connection.release();
                                // Clear cart and redirect to invoice
                                req.session.cart = [];
                                return res.redirect(`/invoice/${orderId}`);
                            });
                        }

                        const item = cart[idx++];
                        const productId = item.productId || item.id || item.product_id || null;
                        if (!productId) {
                            return connection.rollback(() => {
                                connection.release();
                                console.error('Invalid product id for cart item', item);
                                req.flash('error', 'Invalid product in cart');
                                return res.redirect('/cart');
                            });
                        }

                        // lock product row and check availability
                        connection.query('SELECT quantity FROM products WHERE id = ? FOR UPDATE', [productId], (errSel, results) => {
                            if (errSel) {
                                return connection.rollback(() => {
                                    connection.release();
                                    console.error('Error selecting product for update:', errSel);
                                    req.flash('error', 'Error processing order');
                                    return res.redirect('/cart');
                                });
                            }

                            const available = (results && results[0]) ? Number(results[0].quantity || 0) : 0;
                            if (available < item.quantity) {
                                return connection.rollback(() => {
                                    connection.release();
                                    req.flash('error', `Insufficient stock for ${item.productName || 'an item'}`);
                                    return res.redirect('/cart');
                                });
                            }

                            // insert order item
                            connection.query('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)', [orderId, productId, item.quantity, item.price], (errItem) => {
                                if (errItem) {
                                    return connection.rollback(() => {
                                        connection.release();
                                        console.error('Error adding order item:', errItem);
                                        req.flash('error', 'Error processing order items');
                                        return res.redirect('/cart');
                                    });
                                }

                                // decrement stock
                                connection.query('UPDATE products SET quantity = GREATEST(quantity - ?, 0) WHERE id = ?', [item.quantity, productId], (errUpd) => {
                                    if (errUpd) {
                                        return connection.rollback(() => {
                                            connection.release();
                                            console.error('Error reducing product quantity:', errUpd);
                                            req.flash('error', 'Error updating stock');
                                            return res.redirect('/cart');
                                        });
                                    }

                                    // next item
                                    return processNext();
                                });
                            });
                        });
                    };

                    processNext();
                });
            });
        });
    },

    showInvoice: (req, res, next) => {
        const orderId = parseInt(req.params.id, 10);
        if (!orderId || isNaN(orderId)) {
            req.flash('error', 'Invalid order id');
            return res.redirect('/order-history');
        }

        const userId = req.session.user && req.session.user.id;
        if (!userId) {
            req.flash('error', 'Please log in');
            return res.redirect('/login');
        }

        Order.getById(orderId, (err, order) => {
            if (err) {
                console.error('Error loading order:', err);
                req.flash('error', 'Unable to load order');
                return res.redirect('/order-history');
            }
            if (!order) {
                req.flash('error', 'Order not found');
                return res.redirect('/order-history');
            }

            // ensure the order belongs to the logged-in user
            if (Number(order.user_id) !== Number(userId)) {
                req.flash('error', 'You are not authorized to view this invoice');
                return res.redirect('/order-history');
            }

            // Load items for the order (getOrderItems returns image via COALESCE)
            Order.getOrderItems(orderId, (err2, items) => {
                if (err2) {
                    console.error('Error loading order items:', err2);
                    req.flash('error', 'Unable to load invoice items');
                    return res.redirect('/order-history');
                }

                order.items = Array.isArray(items) ? items : [];
                return res.render('invoice', { order, items: order.items, user: req.session.user });
            });
        });
    },

    history: (req, res) => {
        const userId = req.session.user.id;
        Order.getByUserId(userId, (err, orders) => {
            if (err) {
                console.error(err);
                return res.status(500).send('Server Error');
            }
            res.render('orderHistory', { orders, user: req.session.user });
        });
    }
};

module.exports = OrderController;
