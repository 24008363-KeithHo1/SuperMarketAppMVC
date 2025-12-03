const User = require('../models/User');

/**
 * Controller for user CRUD operations.
 * Each method accepts Express req, res and uses the callback-style User model.
 */

function listAll(req, res) {
    User.getAll((err, users) => {
        if (err) return res.status(500).json({ error: err.message });
        return res.json(users);
    });
}

function getById(req, res) {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ error: 'Invalid user id' });

    User.getById(id, (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(404).json({ error: 'User not found' });
        return res.json(user);
    });
}

function add(req, res) {
    const userData = req.body || {};
    // minimal server-side sanity check
    if (!userData.email || !userData.password || !userData.username) {
        return res.status(400).json({ error: 'username, email and password are required' });
    }

    User.create(userData, (err, createdUser) => {
        if (err) {
            if (err.code === 'ER_DUP_ENTRY' || (err.message && err.message.toLowerCase().includes('email'))) {
                return res.status(409).json({ error: 'Email already in use' });
            }
            return res.status(500).json({ error: err.message });
        }
        return res.status(201).json(createdUser);
    });
}

function update(req, res) {
    const id = parseInt(req.params.id, 10);
    const userData = req.body || {};
    if (!id) return res.status(400).json({ error: 'Invalid user id' });

    User.update(id, userData, (err, updatedUser) => {
        if (err) {
            if (err.code === 'ER_DUP_ENTRY' || (err.message && err.message.toLowerCase().includes('email'))) {
                return res.status(409).json({ error: 'Email already in use' });
            }
            return res.status(500).json({ error: err.message });
        }
        if (!updatedUser) return res.status(404).json({ error: 'User not found' });
        return res.json(updatedUser);
    });
}

function remove(req, res) {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ error: 'Invalid user id' });

    User.delete(id, (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        // model returns { affectedRows } on success
        if (!result || result.affectedRows === 0) return res.status(404).json({ error: 'User not found' });
        return res.json({ success: true });
    });
}

module.exports = {
    listAll,
    getById,
    add,
    update,
    delete: remove
};