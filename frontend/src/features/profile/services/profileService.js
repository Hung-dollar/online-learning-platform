import httpClient from '../../../shared/api/httpClient';

export const profileService = {
  async getDashboard() {
    const { data } = await httpClient.get('/users/me/dashboard');
    return data;
  },
};
