import { pool } from '../config/database.js';

export const getAppointments = async (req, res) => {
  try {
    const [appointments] = await pool.query(`
      SELECT * FROM appointments 
      ORDER BY appointmentDate, appointmentTime
    `);
    res.status(200).json({ success: true, data: appointments });
  } catch (error) {
    console.error('Error getting appointments:', error);
    res.status(500).json({ success: false, message: 'Error fetching appointments' });
  }
};

export const createAppointment = async (req, res) => {
  const { patientId, patientName, age, gender, appointmentDate, appointmentTime } = req.body;

  // 1. Validate input format
  const timeFormatRegex = /^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/;
  if (!timeFormatRegex.test(appointmentTime)) {
    return res.status(400).json({
      success: false,
      message: 'Time must be in HH:MM:SS format (e.g., "14:30:00")'
    });
  }

  // 2. Convert to consistent time format
  const formattedTime = appointmentTime.includes(':') 
    ? appointmentTime 
    : `${appointmentTime.slice(0, 2)}:${appointmentTime.slice(2, 4)}:00`;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 3. Check for existing appointment with exact match
    const [existing] = await connection.query(
      `SELECT id FROM appointments 
       WHERE appointmentDate = ? 
       AND appointmentTime = ? 
       LIMIT 1 FOR UPDATE`,
      [appointmentDate, formattedTime]
    );

    if (existing.length > 0) {
      await connection.rollback();
      
      // 4. Find the next 3 available slots
      const [availableSlots] = await connection.query(
        `SELECT DISTINCT appointmentTime 
         FROM appointments 
         WHERE appointmentDate = ? 
         AND appointmentTime > ? 
         ORDER BY appointmentTime ASC 
         LIMIT 3`,
        [appointmentDate, formattedTime]
      );

      const suggestions = availableSlots.length > 0
        ? availableSlots.map(slot => slot.appointmentTime)
        : ['Tomorrow at 9:00 AM'];

      return res.status(409).json({
        success: false,
        message: 'This time slot is already booked',
        conflict: {
          requestedSlot: `${appointmentDate} ${formattedTime}`,
          availableSlots: suggestions,
          recommendation: suggestions[0]
        }
      });
    }

    // 5. Create new appointment
    const [result] = await connection.query(
      `INSERT INTO appointments 
       (patientId, patientName, age, gender, appointmentDate, appointmentTime) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [patientId, patientName, age, gender, appointmentDate, formattedTime]
    );

    await connection.commit();
    
    return res.status(201).json({ 
      success: true,
      data: { 
        id: result.insertId,
        appointment: `${appointmentDate} ${formattedTime}`
      } 
    });

  } catch (error) {
    await connection.rollback();
    console.error('Database Error:', error);

    // Handle specific MySQL errors
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Duplicate entry prevented by database constraint'
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      debug: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  } finally {
    connection.release();
  }
};

// Helper function with connection parameter
async function getNextAvailableSlot(connection, date, time) {
  const [nextSlot] = await connection.query(`
    SELECT appointmentTime FROM appointments 
    WHERE appointmentDate = ? 
    AND appointmentTime > ? 
    ORDER BY appointmentTime ASC 
    LIMIT 1`,
    [date, time]
  );
  
  return nextSlot[0]?.appointmentTime;
}


// 3. Update appointment (make sure this exists)
export const updateAppointment = async (req, res) => {
  const { id } = req.params;
  const { patientId, patientName, age, gender, appointmentDate, appointmentTime } = req.body;

  try {
    const [result] = await pool.query(
      `UPDATE appointments SET
       patientId = ?, patientName = ?, age = ?, gender = ?,
       appointmentDate = ?, appointmentTime = ?
       WHERE id = ?`,
      [patientId, patientName, age, gender, appointmentDate, appointmentTime, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found'
      });
    }

    const [updatedAppointment] = await pool.query(
      'SELECT * FROM appointments WHERE id = ?',
      [id]
    );

    res.status(200).json({
      success: true,
      data: updatedAppointment[0]
    });
  } catch (error) {
    console.error('Error updating appointment:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating appointment'
    });
  }
};

// 4. Delete appointment (only export once)
export const deleteAppointment = async (req, res) => {
  const { id } = req.params;
  
  try {
    const [result] = await pool.query('DELETE FROM appointments WHERE id = ?', [id]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found'
      });
    }
    
    res.status(200).json({
      success: true,
      message: 'Appointment deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting appointment:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting appointment'
    });
  }
};

// Remove the duplicate export statement at the bottom
// The individual export declarations above are sufficient