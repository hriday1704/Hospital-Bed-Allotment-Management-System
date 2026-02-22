import express from 'express';
import { pool } from '../config/database.js';
import { verifyToken } from '../middleware/authJwt.js';

const router = express.Router();

// Get all history records
router.get('/', verifyToken, async (req, res) => {
  try {
    const [history] = await pool.query(`
      SELECT 
        id,
        patientId,
        patientName,
        age,
        gender,
        DATE_FORMAT(appointmentDate, '%Y-%m-%d') as appointmentDate,
        appointmentTime,
        emergencyPriority,
        bedNumber,
        injuryType,
        DATE_FORMAT(allotmentDate, '%Y-%m-%d %H:%i:%s') as allotmentDate,
        DATE_FORMAT(dischargeDate, '%Y-%m-%d %H:%i:%s') as dischargeDate,
        status,
        DATE_FORMAT(createdAt, '%Y-%m-%d %H:%i:%s') as createdAt
      FROM patient_history
      ORDER BY createdAt DESC
    `);
    
    res.status(200).json({ 
      success: true, 
      data: history 
    });
  } catch (error) {
    console.error('Error fetching history:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error fetching history' 
    });
  }
});

// Generate CSV
router.get('/csv', verifyToken, async (req, res) => {
  try {
    const [history] = await pool.query('SELECT * FROM patient_history');
    
    if (history.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'No history records found' 
      });
    }

    const headers = [
      'Patient ID', 'Patient Name', 'Age', 'Gender',
      'Appointment Date', 'Appointment Time',
      'Emergency Priority', 'Bed Number', 'Injury Type',
      'Allotment Date', 'Discharge Date', 'Status'
    ];

    let csvContent = headers.join(',') + '\n';

    history.forEach(record => {
      const row = [
        record.patientId,
        record.patientName,
        record.age || 'N/A',
        record.gender || 'N/A',
        record.appointmentDate || 'N/A',
        record.appointmentTime || 'N/A',
        record.emergencyPriority || 'N/A',
        record.bedNumber || 'N/A',
        record.injuryType || 'N/A',
        record.allotmentDate || 'N/A',
        record.dischargeDate || 'N/A',
        record.status || 'N/A'
      ].map(field => `"${String(field).replace(/"/g, '""')}"`).join(',');

      csvContent += row + '\n';
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=patient_history.csv');
    res.status(200).send(csvContent);
  } catch (error) {
    console.error('Error generating CSV:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error generating CSV' 
    });
  }
});

export default router;