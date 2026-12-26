import { mockApi } from '../../../mocks/mockStore';
import httpClient from '../../../shared/api/httpClient';
import { USE_MOCK_LEARNING } from '../../../shared/config/env';

export const lectureService = {
  async getLectures(courseId) {
    if (USE_MOCK_LEARNING) {
      return mockApi.getLectures(courseId);
    }
    const { data } = await httpClient.get(`/courses/${courseId}/lectures`);
    return { lectures: data.lectures || data || [] };
  },

  async createLecture(courseId, payload) {
    if (USE_MOCK_LEARNING) {
      return mockApi.createLecture(courseId, payload);
    }
    const { data } = await httpClient.post(`/courses/${courseId}/lectures`, payload);
    return { lecture: data.lecture || data };
  },

  async updateLecture(lectureId, payload) {
    if (USE_MOCK_LEARNING) {
      return mockApi.updateLecture(lectureId, payload);
    }
    const { data } = await httpClient.put(`/lectures/${lectureId}`, payload);
    return { lecture: data.lecture || data };
  },

  async deleteLecture(lectureId) {
    if (USE_MOCK_LEARNING) {
      return mockApi.deleteLecture(lectureId);
    }
    const { data } = await httpClient.delete(`/lectures/${lectureId}`);
    return data;
  },

  async heartbeatLecture(lectureId, elapsedDelta = 0) {
    const { data } = await httpClient.post(`/lectures/${lectureId}/heartbeat`, {
      elapsed_delta: elapsedDelta,
    });
    return data;
  },

  async completeLecture(lectureId) {
    const { data } = await httpClient.post(`/lectures/${lectureId}/complete`, {});
    return data;
  },

  async uncompleteLecture(lectureId) {
    const { data } = await httpClient.delete(`/lectures/${lectureId}/complete`);
    return data;
  },

  async uploadImage(file) {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await httpClient.post('/uploads/images', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async reorderChapters(courseId, chapters) {
    const { data } = await httpClient.put(`/courses/${courseId}/chapters/reorder`, {
      chapters,
    });
    return { lectures: data.lectures || [] };
  },

  async uploadMaterialPdf(file) {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await httpClient.post('/uploads/materials', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async createMaterial(courseId, payload) {
    const { data } = await httpClient.post(`/courses/${courseId}/materials`, payload);
    return { material: data.material || data };
  },

  async deleteMaterial(materialId) {
    const { data } = await httpClient.delete(`/materials/${materialId}`);
    return data;
  },
};
