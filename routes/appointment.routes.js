import express from 'express';
import { 
  getAppointments, 
  createAppointment,
  updateAppointment,
  deleteAppointment 
} from '../controllers/appointmentController.js';

const router = express.Router();

// GET all appointments
router.get('/', getAppointments);

// POST new appointment
router.post('/', createAppointment);

// PUT update appointment
router.put('/:id', updateAppointment);

// DELETE appointment
router.delete('/:id', deleteAppointment);

export default router;