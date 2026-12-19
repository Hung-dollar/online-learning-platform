function parseBool(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  return String(value).toLowerCase() === 'true';
}

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'
).replace(/\/+$/, '');

const USE_MOCK_GLOBAL = parseBool(import.meta.env.VITE_USE_MOCK, false);

export const USE_MOCK_AUTH = parseBool(
  import.meta.env.VITE_MOCK_AUTH,
  USE_MOCK_GLOBAL,
);

export const USE_MOCK_LEARNING = parseBool(
  import.meta.env.VITE_MOCK_LEARNING,
  USE_MOCK_GLOBAL,
);

// TV5: Discussions & Video Calls (Contract 4) có thể mock riêng trong lúc chờ backend TV3.
export const USE_MOCK_INTERACTIVE = parseBool(
  import.meta.env.VITE_MOCK_INTERACTIVE,
  USE_MOCK_GLOBAL,
);

export const IS_ANY_MOCK = USE_MOCK_AUTH || USE_MOCK_LEARNING || USE_MOCK_INTERACTIVE;

export function getApiModeInfo() {
  if (USE_MOCK_AUTH && USE_MOCK_LEARNING) {
    return {
      key: 'full-mock',
      label: 'Full Mock',
      description: 'Đang chạy dữ liệu giả lập cục bộ (Contract 2 & 3)',
      tone: 'amber',
    };
  }
  if (!USE_MOCK_AUTH && !USE_MOCK_LEARNING) {
    return {
      key: 'real',
      label: 'Real API',
      description: 'Kết nối trực tiếp Backend Flask',
      tone: 'emerald',
    };
  }
  return {
    key: 'hybrid',
    label: 'Hybrid',
    description: USE_MOCK_AUTH
      ? 'Auth Mock · Learning Real'
      : 'Auth/Admin Real · Learning Mock',
    tone: 'blue',
  };
}
