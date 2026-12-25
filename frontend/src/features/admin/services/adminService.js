import { mockApi } from '../../../mocks/mockStore';
import httpClient from '../../../shared/api/httpClient';
import { USE_MOCK_AUTH } from '../../../shared/config/env';

export const adminService = {
  async listUsers() {
    if (USE_MOCK_AUTH) {
      return mockApi.listUsers();
    }
    try {
      const { data } = await httpClient.get('/admin/users');
      return {
        users: data.users || [],
        unsupported: false,
      };
    } catch (error) {
      // Backend TV1 hiện chưa cài GET /api/admin/users -> fallback gracefully
      if (error?.status === 404 || error?.status === 405) {
        return { users: [], unsupported: true };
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

  async updateUserRole(userId, role) {
    if (USE_MOCK_AUTH) {
      return mockApi.updateUserRole(userId, role);
    }
    const { data } = await httpClient.patch(`/admin/users/${userId}/role`, { role });
    return data;
  },

  async getAuditLogs() {
    if (USE_MOCK_AUTH) {
      return mockApi.getAuditLogs();
    }
    const { data } = await httpClient.get('/admin/logs');
    return { logs: data.logs || [] };
  },
};
