const Product = require('../models/Product');

const ProductController = {
    // Admin: List all products (Inventory)
    inventory: (req, res) => {
        Product.getAll((err, products) => {
            if (err) {
                console.error(err);
                return res.status(500).send('Server Error');
            }
            res.render('inventory', { products, user: req.session.user });
        });
    },

    // Admin: Show Add Product Form
    showAddProduct: (req, res) => {
        res.render('addProduct', { user: req.session.user });
    },

    // Admin: Handle Add Product
    addProduct: (req, res) => {
        const { name, quantity, price } = req.body;
        let image = req.file ? req.file.filename : null;

        const productData = {
            productName: name,
            quantity,
            price,
            image
        };

        Product.create(productData, (err, result) => {
            if (err) {
                console.error("Error adding product:", err);
                return res.status(500).send('Error adding product');
            }
            res.redirect('/inventory');
        });
    },

    // Admin: Show Update Product Form
    showUpdateProduct: (req, res) => {
        const productId = req.params.id;
        Product.getById(productId, (err, product) => {
            if (err) throw err;
            if (product) {
                res.render('updateProduct', { product, user: req.session.user });
            } else {
                res.status(404).send('Product not found');
            }
        });
    },

    // Admin: Handle Update Product
    updateProduct: (req, res) => {
        const productId = req.params.id;
        const { name, quantity, price } = req.body;
        let image = req.body.currentImage;
        if (req.file) {
            image = req.file.filename;
        }

        const productData = {
            productName: name,
            quantity,
            price,
            image
        };

        Product.update(productId, productData, (err, result) => {
            if (err) {
                console.error("Error updating product:", err);
                return res.status(500).send('Error updating product');
            }
            res.redirect('/inventory');
        });
    },

    // Admin: Delete Product
    deleteProduct: (req, res) => {
        const productId = req.params.id;
        Product.delete(productId, (err, result) => {
            if (err) {
                console.error("Error deleting product:", err);
                return res.status(500).send('Error deleting product');
            }
            res.redirect('/inventory');
        });
    },

    // User: List all products (Shopping)
    shopping: (req, res) => {
        Product.getAll((err, products) => {
            if (err) throw err;
            res.render('shopping', { user: req.session.user, products });
        });
    },

    // User: View Single Product
    getProduct: (req, res) => {
        const productId = req.params.id;
        Product.getById(productId, (err, product) => {
            if (err) throw err;
            if (product) {
                res.render('product', { product, user: req.session.user });
            } else {
                res.status(404).send('Product not found');
            }
        });
    }
};

module.exports = ProductController;
