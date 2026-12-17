import axios from 'axios';

// Use tunnel URL so the admin panel works from any device on any network.
// Falls back to localhost for local dev.
const BASE = 'https://explicitly-assumed-nowhere-simultaneously.trycloudflare.com/api';

const api = axios.create({
  baseURL: BASE,
  headers: { 'Content-Type': 'application/json' },
});

// Attach Bearer token to every request when present.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// On 401 from any admin endpoint, clear credentials and redirect to /login.
// Skip the redirect for the admin-login request itself so a failed login shows
// an error instead of looping back to /login.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const url = error.config && error.config.url ? error.config.url : '';
      if (!url.endsWith('/auth/admin-login')) {
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
