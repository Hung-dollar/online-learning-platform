import { mockApi } from '../../../mocks/mockStore';
import { clearCsrfToken, getCsrfToken, setCsrfToken } from '../../../shared/api/csrfStore';
import httpClient from '../../../shared/api/httpClient';
import { USE_MOCK_AUTH } from '../../../shared/config/env';

export const authService = {
  async register({ email, password, full_name }) {
    if (USE_MOCK_AUTH) {
      return mockApi.register({ email, password, full_name });
    }
    const { data } = await httpClient.post('/auth/register', {
      email,
      password,
      full_name,
    });
    return data;
  },

  async login({ email, password }) {
    if (USE_MOCK_AUTH) {
      const res = await mockApi.login({ email, password });
      setCsrfToken(res.csrf_token);
      return res;
    }
    const { data } = await httpClient.post('/auth/login', { email, password });
    setCsrfToken(data.csrf_token);
    return data;
  },

  async logout() {
    const token = getCsrfToken();
    try {
      if (USE_MOCK_AUTH) {
        await mockApi.logout(token);
      } else {
        await httpClient.post('/auth/logout', {});
      }
    } finally {
      clearCsrfToken();
    }
  },

  async me() {
    if (USE_MOCK_AUTH) {
      const res = await mockApi.me();
      setCsrfToken(res.csrf_token);
      return res;
    }
    const { data } = await httpClient.get('/auth/me');
    setCsrfToken(data.csrf_token);
    return data;
  },

  async updateProfile({ full_name }) {
    const { data } = await httpClient.patch('/auth/me', { full_name });
    return data;
  },

  async changePassword({ current_password, new_password }) {
    const { data } = await httpClient.post('/auth/change-password', {
      current_password,
      new_password,
    });
    if (data?.csrf_token) {
      setCsrfToken(data.csrf_token);
    }
    return data;
  },
};
