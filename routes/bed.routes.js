import express from 'express';
import { pool } from '../config/database.js';
import { verifyToken } from '../middleware/authJwt.js';

const router = express.Router();

// Get all beds with waiting queue
router.get('/', verifyToken, async (req, res) => {
  try {
    // Get all beds
    const [beds] = await pool.query(`
      SELECT 
        bedNumber,
        patientId,
        patientName,
        emergencyPriority,
        injuryType,
        DATE_FORMAT(allotmentDate, '%Y-%m-%d %H:%i:%s') as allotmentDate,
        DATE_FORMAT(dischargeDate, '%Y-%m-%d %H:%i:%s') as dischargeDate,
        status
      FROM beds
      ORDER BY bedNumber
    `);

    // Get waiting queue
    const [waiting] = await pool.query(`
      SELECT 
        id,
        patientId,
        patientName,
        emergencyPriority,
        injuryType,
        DATE_FORMAT(allotmentDate, '%Y-%m-%d %H:%i:%s') as allotmentDate,
        isDisplaced
      FROM waiting_queue
      ORDER BY FIELD(emergencyPriority, 'High', 'Medium', 'Low'), allotmentDate
    `);

    res.json({
      success: true,
      data: {
        beds: beds,
        waiting: waiting
      }
    });

  } catch (error) {
    console.error('Error fetching beds:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching bed data'
    });
  }
});

// Allot a bed
router.post('/', verifyToken, async (req, res) => {
  const { patientId, patientName, emergencyPriority, injuryType, allotmentDate } = req.body;
  
  if (!patientId || !patientName || !emergencyPriority || !injuryType || !allotmentDate) {
    return res.status(400).json({ 
      success: false,
      message: 'All fields are required' 
    });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Check if patient already has a bed
    const [existingBed] = await connection.query(
      'SELECT * FROM beds WHERE patientId = ? AND status = "Occupied"', 
      [patientId]
    );
    
    if (existingBed.length > 0) {
      await connection.rollback();
      return res.status(400).json({ 
        success: false,
        message: 'Patient already has a bed assigned' 
      });
    }

    // Check available beds
    const [occupiedBeds] = await connection.query(
      'SELECT * FROM beds WHERE status = "Occupied"'
    );
    
    if (occupiedBeds.length >= 10) {
      // Add to waiting queue
      await connection.query(
        `INSERT INTO waiting_queue 
          (patientId, patientName, emergencyPriority, injuryType, allotmentDate) 
        VALUES (?, ?, ?, ?, ?)`,
        [patientId, patientName, emergencyPriority, injuryType, allotmentDate]
      );
      
      const [[{count}]] = await connection.query('SELECT COUNT(*) as count FROM waiting_queue');
      
      await connection.commit();
      
      // Emit update event
      req.app.locals.io.emit('beds_updated');
      
      return res.json({ 
        success: true,
        message: 'No beds available. Patient added to waiting queue',
        data: {
          queuePosition: count
        }
      });
    }

    // Find first available bed
    let bedNumber = 1;
    const occupiedBedNumbers = occupiedBeds.map(b => b.bedNumber);
    while (occupiedBedNumbers.includes(bedNumber)) {
      bedNumber++;
      if (bedNumber > 10) break;
    }

    if (bedNumber > 10) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'No available beds found'
      });
    }

    // Allot the bed
    await connection.query(
      `INSERT INTO beds 
        (bedNumber, patientId, patientName, emergencyPriority, injuryType, allotmentDate, status) 
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [bedNumber, patientId, patientName, emergencyPriority, injuryType, allotmentDate, 'Occupied']
    );

    await connection.commit();
    
    // Emit update event
    req.app.locals.io.emit('beds_updated');
    
    res.status(201).json({
      success: true,
      message: `Bed ${bedNumber} allotted successfully`
    });

  } catch (error) {
    await connection.rollback();
    console.error('Error allotting bed:', error);
    res.status(500).json({
      success: false,
      message: 'Error allotting bed'
    });
  } finally {
    connection.release();
  }
});

// Discharge a bed
router.put('/:bedNumber/discharge', verifyToken, async (req, res) => {
  const { bedNumber } = req.params;
  const { dischargeDate } = req.body;
  
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Check if bed is occupied
    const [bedRows] = await connection.query(
      'SELECT * FROM beds WHERE bedNumber = ? AND status = "Occupied"', 
      [bedNumber]
    );
    
    if (bedRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ 
        success: false,
        message: 'Occupied bed not found' 
      });
    }

    const bed = bedRows[0];
    
    // Update bed status
    await connection.query(
      `UPDATE beds SET 
        status = "Available", 
        patientId = NULL,
        patientName = NULL,
        emergencyPriority = NULL,
        injuryType = NULL,
        dischargeDate = ? 
      WHERE bedNumber = ?`,
      [dischargeDate || new Date(), bedNumber]
    );

    // Check waiting queue
    const [waiting] = await connection.query(
      `SELECT * FROM waiting_queue 
      ORDER BY FIELD(emergencyPriority, 'High', 'Medium', 'Low'), allotmentDate 
      LIMIT 1`
    );

    if (waiting.length > 0) {
      const nextPatient = waiting[0];
      
      // Assign bed to next patient
      await connection.query(
        `UPDATE beds SET 
          patientId = ?, 
          patientName = ?, 
          emergencyPriority = ?, 
          injuryType = ?, 
          allotmentDate = ?, 
          status = "Occupied", 
          dischargeDate = NULL 
        WHERE bedNumber = ?`,
        [
          nextPatient.patientId, 
          nextPatient.patientName, 
          nextPatient.emergencyPriority, 
          nextPatient.injuryType, 
          new Date(), 
          bedNumber
        ]
      );

      // Remove from waiting queue
      await connection.query(
        'DELETE FROM waiting_queue WHERE id = ?', 
        [nextPatient.id]
      );

      // Add to history
      await connection.query(
        `INSERT INTO patient_history (
          patientId, patientName, emergencyPriority, bedNumber, 
          injuryType, allotmentDate, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          bed.patientId,
          bed.patientName,
          bed.emergencyPriority,
          bed.bedNumber,
          bed.injuryType,
          bed.allotmentDate,
          'Discharged'
        ]
      );
    }

    await connection.commit();
    
    // Emit update event
    req.app.locals.io.emit('beds_updated');
    
    res.json({
      success: true,
      message: `Bed ${bedNumber} discharged successfully`
    });

  } catch (error) {
    await connection.rollback();
    console.error('Error discharging bed:', error);
    res.status(500).json({
      success: false,
      message: 'Error discharging bed'
    });
  } finally {
    connection.release();
  }
});

export default router;