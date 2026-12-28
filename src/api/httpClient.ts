import { DomainError, type ApiErrorBody, type AttachmentDTO, type UserDTO } from '../../shared/domain/index.ts';
import type { AuthSession, RequestListFilters, UnivApiClient } from './client.ts';

// Access token lives strictly in JS memory (never localStorage)
let inMemoryAccessToken: string | null = null;

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryAccessToken) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');

  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return requestJson<T>(path, init, false);
    }
  }

  if (!res.ok) {
    let body: ApiErrorBody | null = null;
    try {
      body = (await res.json()) as ApiErrorBody;
    } catch {
      body = null;
    }
    throw new DomainError(
      res.status,
      body?.error?.code ?? 'HTTP_ERROR',
      body?.error?.message ?? `Erreur HTTP ${res.status}`,
      body?.error?.details,
    );
  }

  return (await res.json()) as T;
}

async function tryRefreshToken(): Promise<AuthSession | null> {
  try {
    const res = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!res.ok) {
      inMemoryAccessToken = null;
      return null;
    }
    const data = (await res.json()) as AuthSession;
    inMemoryAccessToken = data.accessToken;
    return data;
  } catch {
    inMemoryAccessToken = null;
    return null;
  }
}

export function createHttpApiClient(): UnivApiClient {
  return {
    mode: 'api',

    async login(login, password) {
      const data = await requestJson<AuthSession>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ login, password }) },
        false,
      );
      inMemoryAccessToken = data.accessToken;
      return data;
    },

    async activateStudent(matricule, password, confirmPassword) {
      const data = await requestJson<AuthSession>(
        '/auth/activate-student',
        { method: 'POST', body: JSON.stringify({ matricule, password, confirmPassword }) },
        false,
      );
      inMemoryAccessToken = data.accessToken;
      return data;
    },

    tryRefresh: tryRefreshToken,

    async logout() {
      await requestJson('/auth/logout', { method: 'POST' }, false).catch(() => {});
      inMemoryAccessToken = null;
    },

    async me() {
      const data = await requestJson<{ user: UserDTO }>('/auth/me');
      return data.user;
    },

    async changePassword(currentPassword, newPassword, confirmPassword) {
      await requestJson('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
    },

    listEntities: () => requestJson('/entities'),
    listPrograms: () => requestJson('/programs'),
    listRequestTypes: () => requestJson('/request-types'),
    updateRequestType: (id, patch) =>
      requestJson(`/request-types/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    getSettings: () => requestJson('/settings'),
    updateSettings: (patch) =>
      requestJson('/settings', { method: 'PATCH', body: JSON.stringify(patch) }),

    createRequest: (input) =>
      requestJson('/requests', { method: 'POST', body: JSON.stringify(input) }),

    listRequests(filters: RequestListFilters = {}) {
      const qs = new URLSearchParams();
      if (filters.page) qs.set('page', String(filters.page));
      if (filters.pageSize) qs.set('pageSize', String(filters.pageSize));
      if (filters.status) qs.set('status', filters.status);
      if (filters.typeCode) qs.set('typeCode', filters.typeCode);
      if (filters.assignee) qs.set('assignee', filters.assignee);
      if (filters.search) qs.set('search', filters.search);
      const query = qs.toString();
      return requestJson(`/requests${query ? `?${query}` : ''}`);
    },

    getRequest: (id) => requestJson(`/requests/${id}`),
    takeRequest: (id) => requestJson(`/requests/${id}/take`, { method: 'POST' }),
    respondRequest: (id, responseText, submitForValidation) =>
      requestJson(`/requests/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ responseText, submitForValidation }),
      }),
    validateRequest: (id, approved, comment) =>
      requestJson(`/requests/${id}/validate`, {
        method: 'POST',
        body: JSON.stringify({ approved, comment }),
      }),
    rejectRequest: (id, reason) =>
      requestJson(`/requests/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
    closeRequest: (id, responseText) =>
      requestJson(`/requests/${id}/close`, {
        method: 'POST',
        body: JSON.stringify({ responseText }),
      }),
    getRequestEvents: (id) => requestJson(`/requests/${id}/events`),

    listAttachments: (requestId) => requestJson(`/requests/${requestId}/attachments`),
    async uploadAttachment(requestId, file, visibility = 'STUDENT') {
      const form = new FormData();
      form.append('file', file);
      form.append('visibility', visibility);
      return requestJson<AttachmentDTO>(`/requests/${requestId}/attachments`, {
        method: 'POST',
        body: form,
      });
    },
    async downloadAttachment(attachment) {
      const headers = new Headers();
      if (inMemoryAccessToken) headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
      const res = await fetch(`/api/v1/attachments/${attachment.id}`, {
        headers,
        credentials: 'include',
      });
      if (!res.ok) throw new DomainError(res.status, 'DOWNLOAD_ERROR', 'Téléchargement impossible.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = attachment.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },

    listTransfers: () => requestJson('/transfers'),
    createTransfer: (requestId, toEntityId, reason, toUserId) =>
      requestJson(`/requests/${requestId}/transfers`, {
        method: 'POST',
        body: JSON.stringify({ toEntityId, toUserId: toUserId ?? null, reason }),
      }),
    acceptTransfer: (id) => requestJson(`/transfers/${id}/accept`, { method: 'POST' }),
    refuseTransfer: (id, reason) =>
      requestJson(`/transfers/${id}/refuse`, { method: 'POST', body: JSON.stringify({ reason }) }),
    cancelTransfer: (id) => requestJson(`/transfers/${id}/cancel`, { method: 'POST' }),

    listComments: (requestId) => requestJson(`/requests/${requestId}/comments`),
    addComment: (requestId, body) =>
      requestJson(`/requests/${requestId}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),
    listStudentMessages: (requestId) => requestJson(`/requests/${requestId}/student-messages`),
    addStudentMessage: (requestId, body, requestComplement) =>
      requestJson(`/requests/${requestId}/student-messages`, {
        method: 'POST',
        body: JSON.stringify({ body, requestComplement }),
      }),

    listVerifications: () => requestJson('/verifications'),
    createVerification: (requestId, teacherId, question, dueDate) =>
      requestJson(`/requests/${requestId}/verifications`, {
        method: 'POST',
        body: JSON.stringify({ teacherId, question, dueDate }),
      }),
    answerVerification: (id, outcome, proposedMark, justification) =>
      requestJson(`/verifications/${id}/answer`, {
        method: 'POST',
        body: JSON.stringify({ outcome, proposedMark, justification }),
      }),

    listDirectory: () => requestJson('/users/directory'),
    listConversations: () => requestJson('/conversations'),
    createConversation: (input) =>
      requestJson('/conversations', { method: 'POST', body: JSON.stringify(input) }),
    listMessages: (id) => requestJson(`/conversations/${id}/messages`),
    sendMessage: (id, body) =>
      requestJson(`/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify({ body }) }),
    markConversationRead: (id) => requestJson(`/conversations/${id}/read`, { method: 'POST' }),

    listSubcontractors: (entityId) => requestJson(`/entities/${entityId}/subcontractors`),
    createSubcontractor: (entityId, input) =>
      requestJson(`/entities/${entityId}/subcontractors`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    listTeachers: (deptId) => requestJson(`/departments/${deptId}/teachers`),
    createTeacher: (deptId, input) =>
      requestJson(`/departments/${deptId}/teachers`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    patchUser: (userId, input) =>
      requestJson(`/users/${userId}`, { method: 'PATCH', body: JSON.stringify(input) }),

    listStudentRegistry: () => requestJson('/student-registry'),
    importStudentRegistryCsv: (csv) =>
      requestJson('/student-registry/import', { method: 'POST', body: JSON.stringify({ csv }) }),

    getStatsOverview: () => requestJson('/stats/overview'),
    listNotifications: () => requestJson('/notifications'),
    markNotificationRead: (id) => requestJson(`/notifications/${id}/read`, { method: 'POST' }),
    markAllNotificationsRead: () => requestJson('/notifications/read-all', { method: 'POST' }),
  };
}
