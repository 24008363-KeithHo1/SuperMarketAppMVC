const db = require('../db');

const Order = {
    create: (userId, totalAmount, callback) => {
        const sql = 'INSERT INTO orders (user_id, total_amount) VALUES (?, ?)';
        db.query(sql, [userId, totalAmount], (err, result) => {
            if (err) return callback(err);
            callback(null, result.insertId);
        });
    },

    addOrderItem: (orderId, productId, quantity, price, callback) => {
        const sql = 'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)';
        db.query(sql, [orderId, productId, quantity, price], callback);
    },

    getByUserId: (userId, callback) => {
        const sql = 'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC';
        db.query(sql, [userId], callback);
    },

    getOrderItems: (orderId, callback) => {
        const sql = `
            SELECT 
                oi.id, oi.order_id, oi.product_id, oi.quantity, oi.price,
                p.productName, p.productName AS product_name,
                p.image AS image
            FROM order_items oi
            LEFT JOIN products p ON oi.product_id = p.id
            WHERE oi.order_id = ?
        `;
        db.query(sql, [orderId], (err, results) => {
            if (err) return callback(err);
            const items = (results || []).map(r => ({
                id: r.id,
                product_id: r.product_id,
                productName: r.productName || r.product_name || 'Item',
                price: Number(r.price || 0),
                quantity: Number(r.quantity || 0),
                image: r.image || null
            }));
            return callback(null, items);
        });
    },

    getById: (orderId, callback) => {
        const sql = 'SELECT * FROM orders WHERE id = ? LIMIT 1';
        db.query(sql, [orderId], (err, results) => {
            if (err) return callback(err);
            if (!results || results.length === 0) return callback(null, null);
            const order = results[0];
            // leave attaching items to caller (or call getOrderItems here if desired)
            return callback(null, order);
        });
    }
};

module.exports = Order;
