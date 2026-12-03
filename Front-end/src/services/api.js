
import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const client = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    Accept: "application/json",
  },
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

client.interceptors.response.use((response) => {
  return response;
},
(error) => {
  const message = 
    error.response?.data?.message ||
    error.message ||
    "unexpected error occurred";

    error.message = message;
          
  return Promise.reject(error)
}
);

export const getCoursesApi = ({ signal } = {}) => {
  return client.get("/courses", { signal });
};

export default client;
