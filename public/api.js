const API_BASE = process.env.REACT_APP_API_BASE || 'http://localhost:5000/api';

export async function fetchWithAuth(url, options = {}) {
  const token = localStorage.getItem('token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` }),  // Changed to standard Bearer token
    ...options.headers
  };

  try {
    const response = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers,
      credentials: 'include'  // Important for cookies/sessions
    });

    // Handle unauthorized (401) responses
    if (response.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
      throw new Error('Session expired - please login again');
    }

    // Handle no content responses (204)
    if (response.status === 204) {
      return { success: true };
    }

    const data = await response.json();
    
    if (!response.ok || (data.success === false)) {
      throw new Error(data.message || `Request failed with status ${response.status}`);
    }

    return data;
  } catch (error) {
    console.error(`API call to ${url} failed:`, error);
    throw error;  // Re-throw to allow calling code to handle
  }
}

// Auth API - Special case that doesn't use fetchWithAuth
export const login = async (credentials) => {
  try {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(credentials)
    });

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.message || 'Login failed');
    }

    // Store token if login successful
    if (data.token) {
      localStorage.setItem('token', data.token);
    }

    return data;
  } catch (error) {
    console.error('Login failed:', error);
    throw error;
  }
};

// Appointment API
export const getAppointments = () => fetchWithAuth('/appointments');

export const createAppointment = (data) => 
  fetchWithAuth('/appointments', {
    method: 'POST',
    body: JSON.stringify(data)
  });

export const deleteAppointment = (id) => 
  fetchWithAuth(`/appointments/${id}`, {
    method: 'DELETE'
  });

// Bed API
export const getBeds = () => fetchWithAuth('/beds');

// Add this to handle token refresh if needed
export const refreshToken = async () => {
  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include'
    });
    const data = await response.json();
    
    if (data.token) {
      localStorage.setItem('token', data.token);
    }
    
    return data;
  } catch (error) {
    console.error('Token refresh failed:', error);
    throw error;
  }
};