const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const TOKEN_STORAGE_KEY = 'jap_auth_token';

export class ApiError extends Error {
  constructor(message, status = 500, errors = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

let onUnauthorizedCallback = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorizedCallback = handler;
}

async function request(path, options = {}) {
  const { method = 'GET', body, auth = true, signal, isFormData = false } = options;
  const headers = {};

  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
          ? body
          : JSON.stringify(body),
      signal,
    });
  } catch (networkError) {
    if (networkError?.name === 'AbortError') {
      throw networkError;
    }
    throw new ApiError('Unable to reach the server. Please check your connection.', 0);
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    if (response.status === 401 && auth && onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }
    throw new ApiError(
      payload?.message || `Request failed with status ${response.status}`,
      response.status,
      payload?.errors || null
    );
  }

  return payload;
}

export const authApi = {
  register(data) {
    return request('/auth/register', { method: 'POST', body: data, auth: false });
  },
  login(data) {
    return request('/auth/login', { method: 'POST', body: data, auth: false });
  },
  getMe() {
    return request('/auth/me', { method: 'GET', auth: true });
  },
  logout() {
    return request('/auth/logout', { method: 'POST', auth: true });
  },
};

export const applicationsApi = {
  list({ search = '', status = 'All', followUp = '' } = {}, signal) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status && status !== 'All') params.set('status', status);
    if (followUp) params.set('followUp', followUp);
    const query = params.toString();
    return request(`/applications${query ? `?${query}` : ''}`, { signal });
  },
  analytics(signal) {
    return request('/applications/analytics', { signal });
  },
  getById(id) {
    return request(`/applications/${id}`);
  },
  create(data) {
    return request('/applications', { method: 'POST', body: data });
  },
  update(id, data) {
    return request(`/applications/${id}`, { method: 'PUT', body: data });
  },
  updateStatus(id, status) {
    return request(`/applications/${id}/status`, { method: 'PATCH', body: { status } });
  },
  updateFollowUp(id, data) {
    return request(`/applications/${id}/follow-up`, { method: 'PATCH', body: data });
  },
  updateInterviewPrep(id, data) {
    return request(`/applications/${id}/interview-prep`, { method: 'PUT', body: data });
  },
  remove(id) {
    return request(`/applications/${id}`, { method: 'DELETE' });
  },
};

export const resumesApi = {
  list(signal) {
    return request('/resumes', { signal });
  },
  create(formData) {
    return request('/resumes', {
      method: 'POST',
      body: formData,
      isFormData: formData instanceof FormData,
    });
  },
  update(id, formData) {
    return request(`/resumes/${id}`, {
      method: 'PUT',
      body: formData,
      isFormData: formData instanceof FormData,
    });
  },
  remove(id) {
    return request(`/resumes/${id}`, { method: 'DELETE' });
  },
  async download(id, fallbackFileName = 'resume.pdf') {
    const token = getStoredToken();
    let response;
    try {
      response = await fetch(`${API_BASE_URL}/resumes/${id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch {
      throw new ApiError('Unable to reach the server to download the resume.', 0);
    }

    if (!response.ok) {
      const contentType = response.headers.get('content-type') || '';
      let payload = null;
      if (contentType.includes('application/json')) {
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
      }
      if (response.status === 401 && onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
      throw new ApiError(
        payload?.message || `Unable to download resume file (status ${response.status}).`,
        response.status,
        payload?.errors || null
      );
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fallbackFileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

export const tasksApi = {
  list({ applicationId = '', completed = '', category = '' } = {}, signal) {
    const params = new URLSearchParams();
    if (applicationId) params.set('applicationId', applicationId);
    if (completed !== '') params.set('completed', String(completed));
    if (category && category !== 'All') params.set('category', category);
    const query = params.toString();
    return request(`/tasks${query ? `?${query}` : ''}`, { signal });
  },
  create(data) {
    return request('/tasks', { method: 'POST', body: data });
  },
  update(id, data) {
    return request(`/tasks/${id}`, { method: 'PUT', body: data });
  },
  toggle(id) {
    return request(`/tasks/${id}/toggle`, { method: 'PATCH' });
  },
  remove(id) {
    return request(`/tasks/${id}`, { method: 'DELETE' });
  },
};
