import axios from 'axios';

import { API_BASE_URL } from '../config/env';
import { clearCsrfToken, getCsrfToken } from './csrfStore';

export class ApiError extends Error {
  constructor({ status = 0, code = 'UNKNOWN_ERROR', message = 'Đã xảy ra lỗi', details = {} }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function normalizeApiError(error) {
  if (error instanceof ApiError) {
    return error;
  }

  const response = error?.response;
  if (response) {
    const serverError = response.data?.error;
    if (serverError && typeof serverError === 'object') {
      return new ApiError({
        status: response.status,
        code: serverError.code || 'HTTP_ERROR',
        message: serverError.message || 'Yêu cầu không hợp lệ',
        details: serverError.details || {},
      });
    }

    return new ApiError({
      status: response.status,
      code: `HTTP_${response.status}`,
      message:
        response.data?.message ||
        (response.status >= 500
          ? 'Hệ thống đang gặp sự cố tạm thời. Vui lòng thử lại sau.'
          : 'Yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin.'),
      details: {},
    });
  }

  if (error?.code === 'ECONNABORTED') {
    return new ApiError({
      status: 0,
      code: 'TIMEOUT',
      message: 'Kết nối máy chủ quá thời gian chờ. Vui lòng thử lại.',
      details: {},
    });
  }

  return new ApiError({
    status: 0,
    code: 'NETWORK_ERROR',
    message:
      'Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.',
    details: {},
  });
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const CSRF_EXEMPT_PATHS = new Set(['/auth/login', '/auth/register']);

const httpClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

httpClient.interceptors.request.use((config) => {
  const method = (config.method || 'get').toLowerCase();
  const requestUrl = (config.url || '').split('?')[0];

  if (
    ['post', 'put', 'patch', 'delete'].includes(method) &&
    !CSRF_EXEMPT_PATHS.has(requestUrl)
  ) {
    const token = getCsrfToken();
    if (token) {
      config.headers['X-CSRF-Token'] = token;
    }
  }

  return config;
});

httpClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const apiError = normalizeApiError(error);
    const requestUrl = (error?.config?.url || '').split('?')[0];
    const skipAuthRedirect = Boolean(error?.config?.skipAuthRedirect);

    if (apiError.status === 401 && !skipAuthRedirect && requestUrl !== '/auth/me') {
      clearCsrfToken();
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler(apiError);
      }
    }

    return Promise.reject(apiError);
  },
);

export default httpClient;
