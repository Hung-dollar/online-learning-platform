import httpClient from '../../../shared/api/httpClient';
import { USE_MOCK_INTERACTIVE } from '../../../shared/config/env';

// Contract 4 — POST /api/courses/<id>/video-calls/token
// API key/secret LiveKit chỉ nằm ở backend; frontend chỉ nhận JWT đã ký.
export const videoCallService = {
  async requestToken(courseId, user) {
    if (USE_MOCK_INTERACTIVE) {
      await new Promise((r) => setTimeout(r, 200));
      return {
        token: import.meta.env.VITE_LIVEKIT_DEV_TOKEN || 'mock_livekit_jwt',
        server_url: import.meta.env.VITE_LIVEKIT_URL || 'wss://mock.livekit.invalid',
        room_name: `course_${courseId}`,
        participant: {
          identity: `user_${user?.id}`,
          name: user?.full_name || 'Mock user',
          role: user?.role === 'teacher' ? 'teacher' : 'learner',
        },
      };
    }
    const { data } = await httpClient.post(`/courses/${courseId}/video-calls/token`, {});
    return data;
  },

  async getHistory(courseId) {
    if (USE_MOCK_INTERACTIVE) return { sessions: [] };
    const { data } = await httpClient.get(`/courses/${courseId}/video-calls/history`);
    return { sessions: data.sessions || [] };
  },
};
