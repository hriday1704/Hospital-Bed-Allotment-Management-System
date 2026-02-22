// config/database.js
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'hospital_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

async function testConnection() {
  try {
    const [rows] = await pool.query('SELECT 1 + 1 AS solution');
    console.log('✅ Database connection test successful');
    return true;
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    return false;
  }
}

async function createTables() {
  const tables = [
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(50) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS appointments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      patientId VARCHAR(50) NOT NULL,
      patientName VARCHAR(100) NOT NULL,
      age INT NOT NULL,
      gender ENUM('Male', 'Female', 'Other') NOT NULL,
      appointmentDate DATE NOT NULL,
      appointmentTime TIME NOT NULL,
      createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY unique_appointment (appointmentDate, appointmentTime)
    )`,
    `CREATE TABLE IF NOT EXISTS beds (
      bedNumber INT PRIMARY KEY,
      patientId VARCHAR(50),
      patientName VARCHAR(100),
      emergencyPriority ENUM('High', 'Medium', 'Low'),
      injuryType VARCHAR(100),
      allotmentDate DATETIME,
      dischargeDate DATETIME,
      status ENUM('Occupied', 'Discharged', 'Available') DEFAULT 'Available',
      hasAppointment BOOLEAN DEFAULT FALSE,
      createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS waiting_queue (
      id INT AUTO_INCREMENT PRIMARY KEY,
      patientId VARCHAR(50) NOT NULL,
      patientName VARCHAR(100) NOT NULL,
      emergencyPriority ENUM('High', 'Medium', 'Low') NOT NULL,
      injuryType VARCHAR(100) NOT NULL,
      allotmentDate DATETIME NOT NULL,
      isDisplaced BOOLEAN DEFAULT FALSE,
      createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS patient_history (
      id INT AUTO_INCREMENT PRIMARY KEY,
      patientId VARCHAR(50) NOT NULL,
      patientName VARCHAR(100) NOT NULL,
      age INT,
      gender ENUM('Male', 'Female', 'Other'),
      appointmentDate DATE,
      appointmentTime TIME,
      emergencyPriority ENUM('High', 'Medium', 'Low'),
      bedNumber INT,
      injuryType VARCHAR(100),
      allotmentDate DATETIME,
      dischargeDate DATETIME,
      status VARCHAR(50),
      createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`
  ];

  try {
    for (const table of tables) {
      await pool.query(table);
    }
    console.log('✅ Database tables created successfully');
    return true;
  } catch (error) {
    console.error('❌ Error creating tables:', error);
    throw error;
  }
}

async function initializeAdminUser() {
  try {
    const adminPassword = await bcrypt.hash('12345', 10);
    await pool.query(
      `INSERT INTO users (username, password) 
       VALUES (?, ?) 
       ON DUPLICATE KEY UPDATE password = VALUES(password)`,
      ['admin', adminPassword]
    );
    console.log('✅ Admin user initialized');
  } catch (error) {
    console.error('❌ Error initializing admin user:', error);
    throw error;
  }
}

async function initializeBeds() {
  try {
    for (let i = 1; i <= 10; i++) {
      await pool.query(
        `INSERT INTO beds (bedNumber, status) 
         VALUES (?, ?) 
         ON DUPLICATE KEY UPDATE status = VALUES(status)`,
        [i, 'Available']
      );
    }
    console.log('✅ 10 beds initialized');
  } catch (error) {
    console.error('❌ Error initializing beds:', error);
    throw error;
  }
}

async function verifyDatabase() {
  try {
    const [users] = await pool.query('SELECT * FROM users LIMIT 1');
    const [appointments] = await pool.query('SELECT * FROM appointments LIMIT 1');
    const [beds] = await pool.query('SELECT * FROM beds');
    
    console.log('🔍 Database verification:');
    console.log(`- Users table: ${users.length > 0 ? '✅ OK' : '⚠️ Empty'}`);
    console.log(`- Appointments table: ${appointments.length > 0 ? '✅ OK' : '⚠️ Empty'}`);
    console.log(`- Beds table: ${beds.length} beds (${beds.filter(b => b.status === 'Available').length} available)`);
    
    return true;
  } catch (error) {
    console.error('❌ Database verification failed:', error);
    return false;
  }
}

export async function initializeDatabase() {
  try {
    await testConnection();
    await createTables();
    await initializeAdminUser();
    await initializeBeds();
    await verifyDatabase();
    console.log('🏁 Database initialization complete');
    return true;
  } catch (error) {
    console.error('🔥 Failed to initialize database:', error);
    process.exit(1);
  }
}

// Initialize immediately when imported
initializeDatabase();

export { pool };