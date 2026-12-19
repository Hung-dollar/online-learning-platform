import { interactiveMock } from '../../../mocks/interactiveMock';
import httpClient from '../../../shared/api/httpClient';
import { USE_MOCK_INTERACTIVE } from '../../../shared/config/env';

// Contract 4 — Discussions REST API (TV3 -> TV5)
export const discussionService = {
  async listDiscussions(courseId, user) {
    if (USE_MOCK_INTERACTIVE) return interactiveMock.listDiscussions(courseId, user);
    const { data } = await httpClient.get(`/courses/${courseId}/discussions`);
    return { discussions: data.discussions || [] };
  },

  async createDiscussion(courseId, payload, user) {
    if (USE_MOCK_INTERACTIVE) return interactiveMock.createDiscussion(courseId, payload, user);
    const { data } = await httpClient.post(`/courses/${courseId}/discussions`, payload);
    return data.discussion || data;
  },

  async getDiscussion(discussionId, user) {
    if (USE_MOCK_INTERACTIVE) return interactiveMock.getDiscussion(discussionId, user);
    const { data } = await httpClient.get(`/discussions/${discussionId}`);
    return { discussion: data.discussion || data, replies: data.replies || [] };
  },

  async createReply(discussionId, payload, user) {
    if (USE_MOCK_INTERACTIVE) return interactiveMock.createReply(discussionId, payload, user);
    const { data } = await httpClient.post(`/discussions/${discussionId}/replies`, payload);
    return data.reply || data;
  },
};
