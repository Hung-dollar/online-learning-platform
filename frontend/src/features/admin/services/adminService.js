import { mockApi } from '../../../mocks/mockStore';
import httpClient from '../../../shared/api/httpClient';
import { USE_MOCK_AUTH } from '../../../shared/config/env';

export const adminService = {
  async getOverview() {
    const { data } = await httpClient.get('/admin/overview');
    return data;
  },

  async listUsers({ q = '', page = null, limit = null } = {}) {
    if (USE_MOCK_AUTH) {
      return mockApi.listUsers();
    }
    try {
      const params = {};
      if (q && q.trim()) params.q = q.trim();
      if (page !== null && page !== undefined) params.page = page;
      if (limit !== null && limit !== undefined) params.limit = limit;
      const { data } = await httpClient.get('/admin/users', { params });
      return {
        users: data.users || [],
        pagination: data.pagination || null,
        unsupported: false,
      };
    } catch (error) {
      // Backend TV1 hiện chưa cài GET /api/admin/users -> fallback gracefully
      if (error?.status === 404 || error?.status === 405) {
        return { users: [], pagination: null, unsupported: true };
      }
      throw error;
    }
  },

  async createCourse({ title, description, teacher_ids }) {
    if (USE_MOCK_AUTH) {
      return mockApi.createCourse({ title, description, teacher_ids });
    }
    const { data } = await httpClient.post('/admin/courses', {
      title,
      description,
      teacher_ids,
    });
    return data;
  },

  async updateCourse(courseId, payload) {
    const { data } = await httpClient.put(`/admin/courses/${courseId}`, payload);
    return data;
  },

  async deleteCourse(courseId) {
    const { data } = await httpClient.delete(`/admin/courses/${courseId}`);
    return data;
  },

  async createUser({ email, password, full_name, role }) {
    const { data } = await httpClient.post('/admin/users', {
      email,
      password,
      full_name,
      role,
    });
    return data;
  },

  async updateUserStatus(userId, isBanned) {
    const { data } = await httpClient.patch(`/admin/users/${userId}/status`, {
      is_banned: isBanned,
    });
    return data;
  },

  async deleteUser(userId) {
    const { data } = await httpClient.delete(`/admin/users/${userId}`);
    return data;
  },

  async updateUserRole(userId, role) {
    if (USE_MOCK_AUTH) {
      return mockApi.updateUserRole(userId, role);
    }
    const { data } = await httpClient.patch(`/admin/users/${userId}/role`, { role });
    return data;
  },

  async getAuditLogs({ q = '', page = null, limit = null } = {}) {
    if (USE_MOCK_AUTH) {
      return mockApi.getAuditLogs();
    }
    const params = {};
    if (q && q.trim()) params.q = q.trim();
    if (page !== null && page !== undefined) params.page = page;
    if (limit !== null && limit !== undefined) params.limit = limit;
    const { data } = await httpClient.get('/admin/logs', { params });
    return {
      logs: data.logs || [],
      pagination: data.pagination || null,
    };
  },
};
