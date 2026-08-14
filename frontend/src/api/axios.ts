import axios from 'axios'

// Use current hostname so it works on other devices on the same network
const API_HOST = window.location.hostname
const API_URL = `http://${API_HOST}:5000/api`

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export default api
export { API_HOST }
