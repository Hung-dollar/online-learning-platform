import { mockApi } from '../../../mocks/mockStore';
import httpClient from '../../../shared/api/httpClient';
import { USE_MOCK_LEARNING } from '../../../shared/config/env';

function normalizeCourseDetail(data) {
  const course = data.course || data;
  return {
    course,
    lectures: data.lectures ?? course.lectures ?? [],
    quizzes: data.quizzes ?? course.quizzes ?? [],
    materials: data.materials ?? course.materials ?? [],
    pending_students: data.pending_students ?? [],
    students: data.students ?? course.students ?? [],
  };
}

export const courseService = {
  async getCourses() {
    if (USE_MOCK_LEARNING) {
      return mockApi.getCourses();
    }
    const { data } = await httpClient.get('/courses');
    return { courses: data.courses || [] };
  },

  async getCourseById(courseId) {
    if (USE_MOCK_LEARNING) {
      return mockApi.getCourseById(courseId);
    }
    const { data } = await httpClient.get(`/courses/${courseId}`);
    return normalizeCourseDetail(data);
  },

  async reviewEnrollment(courseId, studentId, decision) {
    await httpClient.post(`/courses/${courseId}/enrollment-requests/${studentId}/${decision}`, {});
  },

  async enrollCourse(courseId) {
    if (USE_MOCK_LEARNING) {
      return mockApi.enrollCourse(courseId);
    }
    const { data } = await httpClient.post(`/courses/${courseId}/enroll`, {});
    return data;
  },

  async leaveCourse(courseId) {
    const { data } = await httpClient.delete(`/courses/${courseId}/enroll`);
    return data;
  },

  async removeStudent(courseId, studentId) {
    const { data } = await httpClient.delete(`/courses/${courseId}/students/${studentId}`);
    return data;
  },
};
