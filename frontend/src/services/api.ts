import axios from 'axios';
import { useAuthStore } from '../store/auth';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;

// Auth API
export const authApi = {
  register: (username: string, password: string) =>
    api.post('/auth/register', { username, password }),

  login: (username: string, password: string) =>
    api.post('/auth/login', { username, password }),

  getCurrentUser: () => api.get('/users/me'),

  updateProfile: (data: {
    nickname?: string;
    grade?: string;
    major?: string;
    mbti?: string;
    life_goal?: string;
    phase?: string;
  }) => api.put('/users/profile', data),
};

// Schedule API
export const scheduleApi = {
  upload: (type: string, date: string, content: string) =>
    api.post('/schedules/upload', { type, date, content }),

  getTomorrow: () => api.get('/schedules/tomorrow'),

  update: (scheduleId: string, data: any) =>
    api.put(`/schedules/${scheduleId}`, data),

  addEvent: (scheduleId: string, event: any) =>
    api.post(`/schedules/${scheduleId}/event`, event),

  deleteEvent: (scheduleId: string, eventIndex: number) =>
    api.delete(`/schedules/${scheduleId}/event/${eventIndex}`),

  updateEvent: (scheduleId: string, eventIndex: number, data: any) =>
    api.put(`/schedules/${scheduleId}/event/${eventIndex}`, data),

  getHistory: (limit = 10) => api.get('/schedules/history', { params: { limit } }),
};

// Simulation API
export const simulateApi = {
  start: (scheduleId: string, scenarioId: string, optionSelected: string) =>
    api.post('/simulate/start', { schedule_id: scheduleId, scenario_id: scenarioId, option_selected: optionSelected }),

  get: (simulationId: string) => api.get(`/simulate/${simulationId}`),

  getHistory: (limit = 10) => api.get('/simulate/history', { params: { limit } }),

  recordInterventionResponse: (simulationId: string, response: string) =>
    api.post(`/simulate/${simulationId}/intervention_response`, { response }),
};

// Review API
export const reviewApi = {
  submit: (simulationId: string, data: any) =>
    api.post(`/reviews/${simulationId}`, { reality: data }),

  getHistory: (limit = 20) => api.get('/reviews/history', { params: { limit } }),

  get: (reviewId: string) => api.get(`/reviews/${reviewId}`),
};

// Wisdom API
export const wisdomApi = {
  getGlobal: (simulationId: string) => api.get(`/wisdom/global/${simulationId}`),

  getScene: (sceneTag: string) => api.get(`/wisdom/scene/${sceneTag}`),

  getInterventionSuccess: () => api.get('/wisdom/intervention_success'),

  getInterventionAnalytics: (days = 30) =>
    api.get('/wisdom/intervention_analytics', { params: { days } }),
};

// Rank API
export const rankApi = {
  get: (type: string, period = 'weekly', limit = 20) =>
    api.get(`/rankings/${type}`, { params: { period, limit } }),

  getMyRank: (type: string, period = 'weekly') =>
    api.get(`/rankings/me/${type}`, { params: { period } }),
};

// Feedback API
export const feedbackApi = {
  submitReaction: (simulationId: string, emotionTag: string, intensity = 0.5) =>
    api.post('/feedback/reaction', { simulation_id: simulationId, emotion_tag: emotionTag, intensity }),

  submitCorrection: (simulationId: string, correctedSpans: string[], notes?: string) =>
    api.post('/feedback/correction', { simulation_id: simulationId, corrected_spans: correctedSpans, correction_notes: notes }),

  getHistory: (limit = 20) => api.get('/feedback/history', { params: { limit } }),
};

// Location API
export const locationApi = {
  verifyLocation: (latitude: number, longitude: number) =>
    api.post('/auth/verify-location', { latitude, longitude }),
};

// Admin API
export const adminApi = {
  getUsers: (params?: { search?: string; status?: string }) =>
    api.get('/admin/users', { params }),

  getUserDetail: (username: string) =>
    api.get(`/admin/users/${username}`),

  deleteUser: (username: string) =>
    api.delete(`/admin/users/${username}`),

  toggleBlacklist: (username: string) =>
    api.put(`/admin/users/${username}/blacklist`),

  toggleObserve: (username: string) =>
    api.put(`/admin/users/${username}/observe`),

  getGeoConfig: () =>
    api.get('/admin/geo-config'),

  updateGeoConfig: (config: {
    enabled?: boolean;
    region_name?: string;
    center_lat?: number;
    center_lng?: number;
    radius_km?: number;
  }) => api.put('/admin/geo-config', config),
};