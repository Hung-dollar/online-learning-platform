import { mockApi } from '../../../mocks/mockStore';
import httpClient from '../../../shared/api/httpClient';
import { USE_MOCK_LEARNING } from '../../../shared/config/env';

export const quizService = {
  async createQuiz(courseId, payload) {
    if (USE_MOCK_LEARNING) {
      return mockApi.createQuiz(courseId, payload);
    }
    const { data } = await httpClient.post(`/courses/${courseId}/quizzes`, payload);
    return { quiz: data.quiz || data };
  },

  async getQuiz(quizId) {
    if (USE_MOCK_LEARNING) {
      return mockApi.getQuiz(quizId);
    }
    const { data } = await httpClient.get(`/quizzes/${quizId}`);
    return { quiz: data.quiz || data };
  },

  async submitQuizAttempt(quizId, payload) {
    if (USE_MOCK_LEARNING) {
      return mockApi.submitQuizAttempt(quizId, payload);
    }
    const { data } = await httpClient.post(`/quizzes/${quizId}/attempts`, payload);
    return data;
  },

  async getQuizResults(quizId) {
    if (USE_MOCK_LEARNING) {
      return mockApi.getQuizResults(quizId);
    }
    const { data } = await httpClient.get(`/quizzes/${quizId}/results`);
    return { results: data.results || [] };
  },

  async updateQuiz(quizId, payload) {
    const { data } = await httpClient.put(`/quizzes/${quizId}`, payload);
    return { quiz: data.quiz || data };
  },

  async deleteQuiz(quizId) {
    const { data } = await httpClient.delete(`/quizzes/${quizId}`);
    return data;
  },

  async startQuizAttempt(quizId) {
    const { data } = await httpClient.post(`/quizzes/${quizId}/start`, {});
    return data;
  },

  async getAttemptDetail(quizId, attemptId) {
    const { data } = await httpClient.get(`/quizzes/${quizId}/attempts/${attemptId}`);
    return data.attempt || data;
  },
};
