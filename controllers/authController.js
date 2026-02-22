import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { secret } from '../config/auth.config.js';
import { pool } from '../config/database.js';

// DEBUGGING HELPER: Log the hashed password for verification
async function debugHash(password) {
  const salt = await bcrypt.genSalt(8);
  const hash = await bcrypt.hash(password, salt);
  console.log(`DEBUG HASH FOR "${password}":`, hash);
  return hash;
}

export const login = async (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).send({ 
      success: false,
      message: 'Username and password are required' 
    });
  }

  try {
    console.log('Login attempt for user:', username);
    
    // 1. Find user in database
    const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
    
    if (rows.length === 0) {
      console.log('User not found:', username);
      return res.status(404).send({ 
        success: false,
        message: 'User Not found.' 
      });
    }

    const user = rows[0];
    console.log('Found user:', user.username);
    console.log('Stored hash:', user.password);
    
    // 2. DEBUG: Generate hash for comparison
    const debugHashResult = await debugHash(password);
    
    // 3. Compare passwords
    const passwordIsValid = await bcrypt.compare(password, user.password);
    console.log('Password comparison result:', passwordIsValid);
    
    if (!passwordIsValid) {
      console.log('Invalid password for user:', username);
      return res.status(401).send({ 
        success: false,
        accessToken: null, 
        message: 'Invalid Password!' 
      });
    }

    // 4. Create token
    const token = jwt.sign({ id: user.id }, secret, { expiresIn: 86400 });
    console.log('Login successful for user:', username);
    
    // 5. Send success response
    res.status(200).send({
      success: true,
      id: user.id,
      username: user.username, 
      accessToken: token
    });
    
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).send({ 
      success: false,
      message: 'Internal server error' 
    });
  }
};

// Function to ensure admin user exists with correct password
export const initializeAdminUser = async () => {
  try {
    const adminUsername = 'admin';
    const adminPassword = '12345'; // Default password
    
    // Check if admin exists
    const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [adminUsername]);
    
    if (rows.length === 0) {
      // Create admin user if doesn't exist
      const hashedPassword = await bcrypt.hash(adminPassword, 8);
      await pool.query(
        'INSERT INTO users (username, password) VALUES (?, ?)',
        [adminUsername, hashedPassword]
      );
      console.log('Admin user created');
    } else {
      // Verify admin password is correct
      const admin = rows[0];
      const passwordValid = await bcrypt.compare(adminPassword, admin.password);
      
      if (!passwordValid) {
        // Reset admin password if invalid
        const newHash = await bcrypt.hash(adminPassword, 8);
        await pool.query(
          'UPDATE users SET password = ? WHERE username = ?',
          [newHash, adminUsername]
        );
        console.log('Admin password reset');
      }
    }
  } catch (error) {
    console.error('Error initializing admin user:', error);
  }
};

// Call this when your server starts
initializeAdminUser();