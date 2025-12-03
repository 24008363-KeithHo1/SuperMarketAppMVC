const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const path = require('path'); // added
const app = express();

// Set up multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'public/images'); // Directory to save uploaded files
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname); // Unique filename
    }
});
const upload = multer({ storage: storage });

// Replace inline mysql connection with shared db module
const db = require('./db');

// Import Controllers
const UserController = require('./controllers/UserController');
const ProductController = require('./controllers/ProductController');
const OrderController = require('./controllers/OrderController');
const User = require('./models/User');
const Product = require('./models/Product'); // <-- added
const Order = require('./models/Order'); // <-- add this line

// Set up view engine
app.set('view engine', 'ejs');
// add JSON body parsing for APIs
app.use(express.json());
//  enable static files
app.use(express.static(path.join(__dirname, 'public')));
// enable form processing
app.use(express.urlencoded({
    extended: false
}));

// Session middleware
app.use(session({
    secret: 'secret',
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 }
}));
app.use(flash());

// expose user and flash messages to all templates
app.use((req, res, next) => {
    res.locals.user = req.session && req.session.user ? req.session.user : null;
    // do not leave previous names that callers might re-read; expose as successMessages/errorMessages for views
    res.locals.successMessages = req.flash('success') || [];
    res.locals.errorMessages = req.flash('error') || [];
    next();
});

// Middleware to check if user is logged in
const checkAuthenticated = (req, res, next) => {
    if (req.session.user) {
        return next();
    } else {
        req.flash('error', 'Please log in to view this resource');
        res.redirect('/login');
    }
};

// Middleware to check if user is admin
const checkAdmin = (req, res, next) => {
    if (req.session.user && req.session.user.role === 'admin') {
        return next();
    } else {
        req.flash('error', 'Access denied');
        res.redirect('/shopping');
    }
};

// Middleware for form validation
const validateRegistration = (req, res, next) => {
    const { username, email, password, address, contact, role } = req.body;
    if (!username || !email || !password || !address || !contact || !role) {
        return res.status(400).send('All fields are required.');
    }
    if (password.length < 6) {
        req.flash('error', 'Password should be at least 6 or more characters long');
        req.flash('formData', req.body);
        return res.redirect('/register');
    }
    next();
};

// Routes
app.get('/', (req, res) => {
    res.render('index', { user: req.session.user });
});

// Auth Routes
app.get('/register', (req, res) => {
    res.render('register', { messages: req.flash('error'), formData: req.flash('formData')[0] });
});

app.post('/register', validateRegistration, (req, res) => {
    const { username, email, password, address, contact, role } = req.body;
    const userData = { username, email, password, address, contact, role };

    User.create(userData, (err, createdUser) => {
        if (err) {
            req.flash('error', err.message || 'Registration failed');
            req.flash('formData', req.body);
            return res.redirect('/register');
        }
        req.flash('success', 'Registration successful! Please log in.');
        return res.redirect('/login');
    });
});

app.get('/login', (req, res) => {
    res.render('login', { messages: req.flash('success'), errors: req.flash('error') });
});

app.post('/login', (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        req.flash('error', 'All fields are required.');
        return res.redirect('/login');
    }

    User.getByEmailWithPassword(email, (err, user) => {
        if (err) {
            console.error('Login error:', err);
            req.flash('error', 'Server error during login');
            return res.redirect('/login');
        }
        if (!user) {
            req.flash('error', 'Invalid email or password.');
            return res.redirect('/login');
        }

        // try bcrypt first
        bcrypt.compare(password, user.password, (cmpErr, isMatch) => {
            if (cmpErr) {
                console.error('Bcrypt compare error:', cmpErr);
                req.flash('error', 'Server error during login');
                return res.redirect('/login');
            }
            if (isMatch) {
                const safeUser = Object.assign({}, user);
                delete safeUser.password;
                req.session.user = safeUser;
                req.flash('success', 'Login successful!');
                if (req.session.user.role == 'user') return res.redirect('/shopping');
                return res.redirect('/inventory');
            }

            // fallback: support legacy SHA1 hashes from seed data
            try {
                const crypto = require('crypto');
                const sha1 = crypto.createHash('sha1').update(password).digest('hex');
                if (user.password === sha1) {
                    // upgrade password to bcrypt asynchronously (do not block response)
                    User.update(user.id, { password }, (updateErr) => {
                        if (updateErr) console.warn('Password upgrade failed:', updateErr);
                    });

                    const safeUser = Object.assign({}, user);
                    delete safeUser.password;
                    req.session.user = safeUser;
                    req.flash('success', 'Login successful! (password upgraded)');
                    if (req.session.user.role == 'user') return res.redirect('/shopping');
                    return res.redirect('/inventory');
                }
            } catch (e) {
                console.error('SHA1 fallback error:', e);
            }

            req.flash('error', 'Invalid email or password.');
            return res.redirect('/login');
        });
    });
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

// Product Routes (Admin)
app.get('/inventory', checkAuthenticated, checkAdmin, ProductController.inventory);
app.get('/addProduct', checkAuthenticated, checkAdmin, ProductController.showAddProduct);
app.post('/addProduct', checkAuthenticated, checkAdmin, upload.single('image'), ProductController.addProduct);
app.get('/updateProduct/:id', checkAuthenticated, checkAdmin, ProductController.showUpdateProduct);
app.post('/updateProduct/:id', checkAuthenticated, checkAdmin, upload.single('image'), ProductController.updateProduct);
app.get('/deleteProduct/:id', checkAuthenticated, checkAdmin, ProductController.deleteProduct);

// Shopping Routes (User)
app.get('/shopping', checkAuthenticated, (req, res) => {
    db.query('SELECT * FROM products', (error, results) => {
        if (error) {
            console.error('DB error fetching products:', error);
            return res.status(500).send('Server error');
        }
        // do not call req.flash here (already read into res.locals); just render
        res.render('shopping', {
            user: req.session.user,
            products: results
        });
    });
});
app.get('/product/:id', checkAuthenticated, ProductController.getProduct);

// Cart Routes
app.post('/add-to-cart/:id', checkAuthenticated, (req, res) => {
    const productId = parseInt(req.params.id, 10);
    const quantity = parseInt(req.body.quantity, 10) || 1;

    Product.getById(productId, (err, product) => {
        if (err) {
            console.error('Product lookup error:', err);
            return res.status(500).send('Server error');
        }

        if (product) {
            if (!req.session.cart) req.session.cart = [];

            const existingItem = req.session.cart.find(item => item.productId === productId);
            if (existingItem) {
                existingItem.quantity += quantity;
            } else {
                req.session.cart.push({
                    productId: product.id,
                    productName: product.productName,
                    price: product.price,
                    quantity: quantity,
                    image: product.image
                });
            }
            return res.redirect('/cart');
        } else {
            return res.status(404).send("Product not found");
        }
    });
});

app.get('/cart', checkAuthenticated, (req, res) => {
    const cart = req.session.cart || [];
    res.render('cart', { cart, user: req.session.user, messages: req.flash('error') });
});

// Update cart route — use productId key consistently
app.post('/update-cart', checkAuthenticated, (req, res) => {
    const { productId, quantity } = req.body;
    const cart = req.session.cart || [];
    const item = cart.find(i => i.productId == productId);
    if (item) {
        if (parseInt(quantity, 10) > 0) {
            item.quantity = parseInt(quantity, 10);
        } else {
            const index = cart.indexOf(item);
            if (index > -1) cart.splice(index, 1);
        }
    }
    res.redirect('/cart');
});

app.get('/remove-from-cart/:id', checkAuthenticated, (req, res) => {
    const productId = req.params.id;
    if (req.session.cart) {
        req.session.cart = req.session.cart.filter(item => item.productId != productId);
    }
    res.redirect('/cart');
});

app.get('/clear-cart', checkAuthenticated, (req, res) => {
    req.session.cart = [];
    res.redirect('/cart');
});

// POST /checkout — use transactional controller to persist order and update stock
app.post('/checkout', checkAuthenticated, (req, res) => {
    return OrderController.checkout(req, res);
});

app.get('/invoice', checkAuthenticated, (req, res) => {
    const order = req.session.order || null;
    const items = Array.isArray(req.session.orderItems) && req.session.orderItems.length ? req.session.orderItems : (Array.isArray(req.session.cart) ? req.session.cart : []);
    // If there is no order/items to render, redirect to cart with message
    if (!order || !items || items.length === 0) {
        req.flash('error', 'No order found');
        return res.redirect('/cart');
    }
    res.render('invoice', { order, items, user: req.session.user, cart: req.session.cart });
});

// View invoice for a DB order id
app.get('/invoice/:id', checkAuthenticated, OrderController.showInvoice);

// Add order history route
app.get('/orderHistory', checkAuthenticated, (req, res) => {
    const sessionOrder = req.session.order || null;
    const sessionItems = Array.isArray(req.session.orderItems) ? req.session.orderItems : [];

    const userId = req.session.user?.id || 0;
    db.query('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [userId], (err, orders) => {
        if (err) {
            console.error('Error fetching orders for user', userId, err);
            req.flash('error', 'Unable to load your orders right now');
            orders = [];
        }

        res.render('orderHistory', {
            user: req.session.user,
            order: sessionOrder,
            items: sessionItems,
            orders: Array.isArray(orders) ? orders : []
        });
    });
});

// aliases for links that use different paths
app.get('/order-history', checkAuthenticated, (req, res) => res.redirect('/orderHistory'));
app.get('/my-orders', checkAuthenticated, (req, res) => res.redirect('/orderHistory'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server started on http://localhost:${PORT}`));


