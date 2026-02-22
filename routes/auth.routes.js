import express from 'express';
import { login } from '../controllers/authController.js';

const router = express.Router();

// Login route with input validation
router.post('/login', (req, res, next) => {
  if (!req.body.username || !req.body.password) {
    return res.status(400).json({
      success: false,
      message: 'Username and password are required'
    });
  }
  next();
}, login);

// Simple health check route
router.get('/status', async (req, res) => {
  try {
    const [result] = await pool.query('SELECT 1');
    res.json({
      success: true,
      message: 'Auth service is running',
      database: result ? 'Connected' : 'Disconnected'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Database connection failed',
      error: err.message
    });
  }
});

// Admin check route (for testing)
router.get('/verify-admin', async (req, res) => {
  try {
    const [users] = await pool.query('SELECT username FROM users');
    res.json({
      success: true,
      adminExists: users.length > 0
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to check admin status',
      error: err.message
    });
  }
});

export default router;