const db = require('../db');
const bcrypt = require('bcryptjs');
const saltRounds = 10;

/**
 * Remove password property before returning user objects
 */
function stripPassword(user) {
    if (!user) return user;
    const copy = Object.assign({}, user);
    delete copy.password;
    return copy;
}

/**
 * getAll(callback)
 * Returns array of users (password excluded)
 */
function getAll(callback) {
    db.query('SELECT * FROM users', (err, results) => {
        if (err) return callback(err);
        const users = results.map(stripPassword);
        return callback(null, users);
    });
}

/**
 * getById(id, callback)
 * Returns single user (password excluded)
 */
function getById(id, callback) {
    db.query('SELECT * FROM users WHERE id = ?', [id], (err, results) => {
        if (err) return callback(err);
        if (!results || results.length === 0) return callback(null, null);
        return callback(null, stripPassword(results[0]));
    });
}

/**
 * getByEmailWithPassword(email, callback)
 * Returns full user row including password (for auth)
 */
function getByEmailWithPassword(email, callback) {
    db.query('SELECT * FROM users WHERE email = ?', [email], (err, results) => {
        if (err) return callback(err);
        if (!results || results.length === 0) return callback(null, null);
        return callback(null, results[0]);
    });
}

/**
 * create(userData, callback)
 * Hashes password and inserts user, returns created user (without password)
 */
function create(userData, callback) {
    if (!userData || !userData.password) {
        return callback(new Error('Password is required'));
    }

    bcrypt.hash(userData.password, saltRounds, (hashErr, hash) => {
        if (hashErr) return callback(hashErr);

        const sql = 'INSERT INTO users (username, email, password, address, contact, role) VALUES (?, ?, ?, ?, ?, ?)';
        const params = [
            userData.username || null,
            userData.email || null,
            hash,
            userData.address || null,
            userData.contact || null,
            userData.role || 'user'
        ];

        db.query(sql, params, (err, result) => {
            if (err) {
                // duplicate email handling
                if (err.code === 'ER_DUP_ENTRY') return callback(new Error('Email already in use'));
                return callback(err);
            }
            getById(result.insertId, callback);
        });
    });
}

/**
 * update(id, userData, callback)
 * Updates allowed fields; hashes new password if provided.
 */
function update(id, userData, callback) {
    // Build dynamic query
    const fields = [];
    const params = [];

    if (userData.username !== undefined) { fields.push('username = ?'); params.push(userData.username); }
    if (userData.email !== undefined) { fields.push('email = ?'); params.push(userData.email); }
    if (userData.address !== undefined) { fields.push('address = ?'); params.push(userData.address); }
    if (userData.contact !== undefined) { fields.push('contact = ?'); params.push(userData.contact); }
    if (userData.role !== undefined) { fields.push('role = ?'); params.push(userData.role); }

    function runUpdate() {
        if (fields.length === 0) return callback(null, null);
        const sql = `UPDATE users SET ${fields.join(', ')} WHERE id = ?`;
        params.push(id);
        db.query(sql, params, (err, result) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') return callback(new Error('Email already in use'));
                return callback(err);
            }
            if (result.affectedRows === 0) return callback(null, null);
            getById(id, callback);
        });
    }

    if (userData.password !== undefined && userData.password !== '') {
        bcrypt.hash(userData.password, saltRounds, (hashErr, hash) => {
            if (hashErr) return callback(hashErr);
            fields.push('password = ?');
            params.push(hash);
            runUpdate();
        });
    } else {
        runUpdate();
    }
}

/**
 * delete(id, callback)
 */
function remove(id, callback) {
    db.query('DELETE FROM users WHERE id = ?', [id], (err, result) => {
        if (err) return callback(err);
        return callback(null, result);
    });
}

module.exports = {
    stripPassword,
    getAll,
    getById,
    getByEmailWithPassword,
    create,
    update,
    delete: remove
};