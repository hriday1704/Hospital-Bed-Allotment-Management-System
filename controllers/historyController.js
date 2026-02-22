import { pool } from '../config/database.js';

// ✅ Get all history records
export const getHistory = async (req, res) => {
  try {
    const [history] = await pool.query('SELECT * FROM history');
    res.status(200).json({ success: true, data: history });
  } catch (error) {
    console.error('Error fetching history:', error);
    res.status(500).json({ success: false, message: 'Error fetching history' });
  }
};

// ✅ Generate CSV file from history records
export const generateCSV = async (req, res) => {
  try {
    const [history] = await pool.query('SELECT * FROM history');
    
    if (history.length === 0) {
      return res.status(404).json({ success: false, message: 'No history records found' });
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

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=patient_history.csv');
    res.status(200).send(csvContent);
  } catch (error) {
    console.error('Error generating CSV:', error);
    res.status(500).json({ success: false, message: 'Error generating CSV' });
  }
};

// ✅ Insert or Update history record
export const updateHistory = async (req, res) => {
  const { patientId, patientName, age, gender, appointmentDate, appointmentTime, emergencyPriority, bedNumber, injuryType, allotmentDate, dischargeDate, status } = req.body;

  if (!patientId || !patientName) {
    return res.status(400).json({ success: false, message: 'Patient ID and Name are required' });
  }

  try {
    const [existing] = await pool.query('SELECT * FROM history WHERE patientId = ?', [patientId]);

    if (existing.length > 0) {
      // ✅ Update existing record
      await pool.query(
        `UPDATE history SET 
          patientName = ?, 
          age = COALESCE(?, age), 
          gender = COALESCE(?, gender),
          appointmentDate = COALESCE(?, appointmentDate),
          appointmentTime = COALESCE(?, appointmentTime),
          emergencyPriority = COALESCE(?, emergencyPriority),
          bedNumber = COALESCE(?, bedNumber),
          injuryType = COALESCE(?, injuryType),
          allotmentDate = COALESCE(?, allotmentDate),
          dischargeDate = COALESCE(?, dischargeDate),
          status = COALESCE(?, status)
        WHERE patientId = ?`,
        [patientName, age, gender, appointmentDate, appointmentTime, emergencyPriority, bedNumber, injuryType, allotmentDate, dischargeDate, status, patientId]
      );

      return res.status(200).json({ success: true, message: 'History record updated successfully' });
    } else {
      // ✅ Insert new record
      await pool.query(
        `INSERT INTO history (
          patientId, patientName, age, gender, 
          appointmentDate, appointmentTime, 
          emergencyPriority, bedNumber, injuryType,
          allotmentDate, dischargeDate, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [patientId, patientName, age || null, gender || null, appointmentDate || null, appointmentTime || null, emergencyPriority || null, bedNumber || null, injuryType || null, allotmentDate || null, dischargeDate || null, status || null]
      );

      return res.status(201).json({ success: true, message: 'New history record added successfully' });
    }
  } catch (error) {
    console.error('Error updating history:', error);
    res.status(500).json({ success: false, message: 'Error updating history' });
  }
};
