document.addEventListener('DOMContentLoaded', function() {
    // DOM Elements
    const loginForm = document.getElementById('loginForm');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const loginError = document.getElementById('loginError');
    
    // Constants
    const API_BASE_URL = 'http://localhost:5000/api/auth/login';
    const TOKEN_KEY = 'token';
    const LOGGED_IN_KEY = 'loggedIn';
    const INDEX_PAGE = 'index.html';
  
    // Check authentication status
    function checkAuthStatus() {
      const token = localStorage.getItem(TOKEN_KEY);
      const isLoggedIn = localStorage.getItem(LOGGED_IN_KEY) === 'true';
      
      if (token && isLoggedIn && !window.location.pathname.includes('login.html')) {
        window.location.href = INDEX_PAGE;
        return true; // Already logged in
      }
      return false; // Not logged in
    }
  
    // Handle login form submission
    async function handleLogin(event) {
      event.preventDefault();
      
      // Clear previous errors
      loginError.textContent = '';
      
      // Get form values
      const username = usernameInput.value.trim();
      const password = passwordInput.value;
  
      // Basic client-side validation
      if (!username || !password) {
        loginError.textContent = 'Username and password are required';
        return;
      }
  
      try {
        const response = await fetch(API_BASE_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ username, password }),
        });
  
        const data = await response.json();
        
        if (response.ok) {
          // Store authentication data
          localStorage.setItem(TOKEN_KEY, data.accessToken);
          localStorage.setItem(LOGGED_IN_KEY, 'true');
          
          // Redirect to main page
          window.location.replace(INDEX_PAGE);
        } else {
          // Handle server-side validation errors
          loginError.textContent = data.message || 'Login failed. Please try again.';
        }
      } catch (error) {
        console.error('Login error:', error);
        loginError.textContent = 'Network error. Please try again later.';
      }
    }
  
    // Initialize the login page
    function initLoginPage() {
      // Skip initialization if already logged in
      if (checkAuthStatus()) return;
      
      // Add event listener to form
      loginForm.addEventListener('submit', handleLogin);
    }
  
    // Start the login page
    initLoginPage();
  });