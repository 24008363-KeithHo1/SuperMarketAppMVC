const db = require('./db');

const createOrdersTable = `
CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);
`;

const createOrderItemsTable = `
CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);
`;

db.query(createOrdersTable, (err, result) => {
    if (err) {
        console.error('Error creating orders table:', err);
        process.exit(1);
    }
    console.log('Orders table created or already exists.');

    db.query(createOrderItemsTable, (err, result) => {
        if (err) {
            console.error('Error creating order_items table:', err);
            process.exit(1);
        }
        console.log('Order_items table created or already exists.');
        process.exit(0);
    });
});
