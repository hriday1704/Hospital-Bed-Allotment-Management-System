import { pool } from '../config/database.js';
const MAX_BEDS = 10;

// Single exported getWaitingQueue function
export const getWaitingQueue = async () => {
  const [waiting] = await pool.query(`
    SELECT * FROM waiting_queue 
    ORDER BY FIELD(emergencyPriority, 'High', 'Medium', 'Low'), allotmentDate
  `);
  return waiting;
};

export const getBeds = async (req, res) => {
  try {
    const [beds] = await pool.query(`
      SELECT 
        id,
        bedNumber,
        patientId,
        patientName,
        emergencyPriority,
        injuryType,
        DATE_FORMAT(allotmentDate, '%Y-%m-%d') as allotmentDate,
        DATE_FORMAT(dischargeDate, '%Y-%m-%d') as dischargeDate,
        status
      FROM beds
      WHERE status = 'Occupied'
      ORDER BY bedNumber
    `);
    
    const waiting = await getWaitingQueue();
    
    res.json({
      success: true,
      data: {
        beds: beds,
        waiting: waiting
      }
    });
  } catch (error) {
    console.error('Error getting beds:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching bed data'
    });
  }
};

export const allotBed = async (req, res) => {
  const { patientId, patientName, emergencyPriority, injuryType, allotmentDate } = req.body;
  
  if (!patientId || !patientName || !emergencyPriority || !injuryType || !allotmentDate) {
    return res.status(400).json({ 
      success: false,
      message: 'All fields are required' 
    });
  }

  try {
    const [existingBed] = await pool.query(
      'SELECT * FROM beds WHERE patientId = ? AND status = "Occupied"', 
      [patientId]
    );
    
    if (existingBed.length > 0) {
      return res.status(400).json({ 
        success: false,
        message: 'Patient already has a bed assigned' 
      });
    }

    const [beds] = await pool.query(
      'SELECT * FROM beds WHERE status = "Occupied"'
    );
    
    if (beds.length >= MAX_BEDS) {
      await pool.query(
        `INSERT INTO waiting_queue 
          (patientId, patientName, emergencyPriority, injuryType, allotmentDate) 
        VALUES (?, ?, ?, ?, ?)`,
        [patientId, patientName, emergencyPriority, injuryType, allotmentDate]
      );
      
      const [[{count}]] = await pool.query('SELECT COUNT(*) as count FROM waiting_queue');
      
      req.app.locals.io.emit('beds_updated', {
        beds: beds,
        waiting: await getWaitingQueue()
      });
      
      return res.json({ 
        success: true,
        message: 'No beds available. Patient added to waiting queue',
        data: {
          queuePosition: count
        }
      });
    }

    let bedNumber = 1;
    const occupiedBeds = beds.map(b => b.bedNumber);
    while (occupiedBeds.includes(bedNumber)) {
      bedNumber++;
      if (bedNumber > MAX_BEDS) break;
    }

    if (bedNumber > MAX_BEDS) {
      return res.status(400).json({
        success: false,
        message: 'No available beds found'
      });
    }

    await pool.query(
      `INSERT INTO beds 
        (bedNumber, patientId, patientName, emergencyPriority, injuryType, allotmentDate, status) 
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [bedNumber, patientId, patientName, emergencyPriority, injuryType, allotmentDate, 'Occupied']
    );

    const [[newBed]] = await pool.query(
      'SELECT * FROM beds WHERE bedNumber = ?', 
      [bedNumber]
    );
    
    const [updatedBeds] = await pool.query('SELECT * FROM beds WHERE status = "Occupied"');
    const waitingQueue = await getWaitingQueue();
    req.app.locals.io.emit('beds_updated', {
      beds: updatedBeds,
      waiting: waitingQueue
    });

    res.status(201).json({
      success: true,
      data: newBed
    });
  } catch (error) {
    console.error('Error allotting bed:', error);
    res.status(500).json({
      success: false,
      message: 'Error allotting bed'
    });
  }
};

export const getBedById = async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM beds WHERE bedNumber = ?', 
      [req.params.bedNumber]
    );
    
    const bed = rows[0];
    
    if (!bed) {
      return res.status(404).json({ 
        success: false,
        message: 'Bed not found' 
      });
    }
    
    res.json({
      success: true,
      data: bed
    });
  } catch (error) {
    console.error('Error getting bed by ID:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching bed'
    });
  }
};

export const dischargeBed = async (req, res) => {
  const { bedNumber } = req.params;
  const { dischargeDate } = req.body;
  
  try {
    const [bedRows] = await pool.query(
      'SELECT * FROM beds WHERE bedNumber = ? AND status = "Occupied"', 
      [bedNumber]
    );
    
    if (bedRows.length === 0) {
      return res.status(404).json({ 
        success: false,
        message: 'Occupied bed not found' 
      });
    }

    const bed = bedRows[0];
    
    await pool.query(
      `UPDATE beds SET 
        status = "Discharged", 
        dischargeDate = ? 
      WHERE bedNumber = ?`,
      [dischargeDate || new Date(), bedNumber]
    );

    const [waiting] = await pool.query(
      `SELECT * FROM waiting_queue 
      ORDER BY FIELD(emergencyPriority, 'High', 'Medium', 'Low'), allotmentDate 
      LIMIT 1`
    );

    if (waiting.length > 0) {
      const nextPatient = waiting[0];
      
      await pool.query(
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

      await pool.query(
        'DELETE FROM waiting_queue WHERE id = ?', 
        [nextPatient.id]
      );
    }

    const [[updatedBed]] = await pool.query(
      'SELECT * FROM beds WHERE bedNumber = ?', 
      [bedNumber]
    );
    
    const [beds] = await pool.query('SELECT * FROM beds WHERE status = "Occupied"');
    const updatedWaiting = await getWaitingQueue();
    req.app.locals.io.emit('beds_updated', {
      beds: beds,
      waiting: updatedWaiting
    });

    res.json({
      success: true,
      data: updatedBed
    });
  } catch (error) {
    console.error('Error discharging bed:', error);
    res.status(500).json({
      success: false,
      message: 'Error discharging bed'
    });
  }
};