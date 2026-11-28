export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
export const WIDGET_URL = import.meta.env.VITE_WIDGET_URL || 'http://localhost:5174';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('botflow_token');
  const workspaceId = localStorage.getItem('botflow_workspace_id');

  const headers = new Headers(options.headers || {});
  const hasBody = options.body !== undefined && options.body !== null;
  if (
    hasBody &&
    !headers.has('Content-Type') &&
    !(options.body instanceof FormData)
  ) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (workspaceId) {
    headers.set('x-workspace-id', workspaceId);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && !path.includes('/auth/')) {
      localStorage.removeItem('botflow_token');
      window.location.href = '/login';
    }
    throw new ApiError(
      data.message || data.error || `Lỗi API (${res.status})`,
      res.status
    );
  }

  return data as T;
}