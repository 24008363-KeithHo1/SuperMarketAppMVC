const db = require('../db');

const Product = {
    getAll: (callback) => {
        db.query('SELECT * FROM products', callback);
    },

    getById: (id, callback) => {
        db.query('SELECT * FROM products WHERE id = ?', [id], (err, results) => {
            if (err) return callback(err);
            callback(null, results[0]);
        });
    },

    create: (data, callback) => {
        const { productName, quantity, price, image } = data;
        const sql = 'INSERT INTO products (productName, quantity, price, image) VALUES (?, ?, ?, ?)';
        db.query(sql, [productName, quantity, price, image], callback);
    },

    update: (id, data, callback) => {
        const { productName, quantity, price, image } = data;
        const sql = 'UPDATE products SET productName = ?, quantity = ?, price = ?, image = ? WHERE id = ?';
        db.query(sql, [productName, quantity, price, image, id], callback);
    },

    delete: (id, callback) => {
        db.query('DELETE FROM products WHERE id = ?', [id], callback);
    }

    ,

    // reduce quantity by amount; ensure it never becomes negative
    reduceQuantity: (id, amount, callback) => {
        const sql = 'UPDATE products SET quantity = GREATEST(quantity - ?, 0) WHERE id = ?';
        db.query(sql, [amount, id], callback);
    }
};

module.exports = Product;
