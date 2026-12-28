export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'UnivRequêtes API',
    version: '1.0.0',
    description:
      'REST API for the French university academic request management platform (MongoDB + Express + shared RBAC domain).',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/auth/login': { post: { tags: ['Auth'], summary: 'Sign in with login or matricule + password' } },
    '/auth/refresh': { post: { tags: ['Auth'], summary: 'Rotate refresh cookie and issue new access token' } },
    '/auth/logout': { post: { tags: ['Auth'], summary: 'Revoke refresh token and clear cookie' } },
    '/auth/me': { get: { tags: ['Auth'], summary: 'Return current authenticated user profile' } },
    '/auth/activate-student': { post: { tags: ['Auth'], summary: 'Activate student account using registry matricule' } },
    '/auth/change-password': { post: { tags: ['Auth'], summary: 'Change authenticated user password' } },
    '/requests': {
      get: { tags: ['Requests'], summary: 'List role-scoped requests with pagination and filters' },
      post: { tags: ['Requests'], summary: 'Submit a new request (students only) and auto-route' },
    },
    '/requests/{id}': { get: { tags: ['Requests'], summary: 'Get full request detail (RBAC checked)' } },
    '/requests/{id}/take': { post: { tags: ['Requests'], summary: 'Atomically claim an unassigned request' } },
    '/requests/{id}/respond': { post: { tags: ['Requests'], summary: 'Record response or submit for validation' } },
    '/requests/{id}/validate': { post: { tags: ['Requests'], summary: 'Administration approves/returns validation' } },
    '/requests/{id}/reject': { post: { tags: ['Requests'], summary: 'Reject request with reason (feature flag)' } },
    '/requests/{id}/close': { post: { tags: ['Requests'], summary: 'Close processed request and notify student' } },
    '/requests/{id}/events': { get: { tags: ['Requests'], summary: 'Read immutable audit history' } },
    '/requests/{id}/attachments': { post: { tags: ['Attachments'], summary: 'Upload PDF/JPG/PNG up to 5 MB' } },
    '/attachments/{id}': { get: { tags: ['Attachments'], summary: 'Permission-checked file download' } },
    '/requests/{id}/transfers': { post: { tags: ['Transfers'], summary: 'Create pending transfer with reason' } },
    '/transfers': { get: { tags: ['Transfers'], summary: 'List incoming and outgoing transfers' } },
    '/transfers/{id}/accept': { post: { tags: ['Transfers'], summary: 'Accept pending transfer' } },
    '/transfers/{id}/refuse': { post: { tags: ['Transfers'], summary: 'Refuse transfer with mandatory reason' } },
    '/transfers/{id}/cancel': { post: { tags: ['Transfers'], summary: 'Cancel outgoing pending transfer' } },
    '/requests/{id}/comments': {
      get: { tags: ['Comments'], summary: 'List internal-only request comments' },
      post: { tags: ['Comments'], summary: 'Post internal-only comment' },
    },
    '/requests/{id}/student-messages': {
      get: { tags: ['Student Messages'], summary: 'List student-visible complement messages' },
      post: { tags: ['Student Messages'], summary: 'Send complement request or student reply' },
    },
    '/requests/{id}/verifications': { post: { tags: ['Verifications'], summary: 'Create teacher verification request' } },
    '/verifications': { get: { tags: ['Verifications'], summary: 'List scoped verification requests' } },
    '/verifications/{id}/answer': { post: { tags: ['Verifications'], summary: 'Teacher submits verification outcome' } },
    '/conversations': {
      get: { tags: ['Messaging'], summary: 'List internal conversations' },
      post: { tags: ['Messaging'], summary: 'Create internal conversation' },
    },
    '/conversations/{id}/messages': {
      get: { tags: ['Messaging'], summary: 'List conversation messages' },
      post: { tags: ['Messaging'], summary: 'Send conversation message' },
    },
    '/conversations/{id}/read': { post: { tags: ['Messaging'], summary: 'Mark conversation read' } },
    '/users/directory': { get: { tags: ['Users'], summary: 'List non-student internal directory' } },
    '/entities/{id}/subcontractors': {
      get: { tags: ['Accounts'], summary: 'List subcontractors of entity' },
      post: { tags: ['Accounts'], summary: 'Create subcontractor account (entity admin only)' },
    },
    '/departments/{id}/teachers': {
      get: { tags: ['Accounts'], summary: 'List department teachers' },
      post: { tags: ['Accounts'], summary: 'Create teacher account (department admin only)' },
    },
    '/users/{id}': { patch: { tags: ['Accounts'], summary: 'Activate, deactivate, or reset password' } },
    '/request-types': { get: { tags: ['Config'], summary: 'List data-driven request types' } },
    '/request-types/{id}': { patch: { tags: ['Config'], summary: 'Update routing or requiresValidation (Admin only)' } },
    '/student-registry': { get: { tags: ['Registry'], summary: 'List student registry records (IT admin)' } },
    '/student-registry/import': { post: { tags: ['Registry'], summary: 'Import validated CSV into student_registry' } },
    '/settings': {
      get: { tags: ['Config'], summary: 'Get feature flags' },
      patch: { tags: ['Config'], summary: 'Update feature flags (Administration admin only)' },
    },
    '/stats/overview': { get: { tags: ['Stats'], summary: 'Scoped dashboard overview counts & timings' } },
    '/notifications': { get: { tags: ['Notifications'], summary: 'List current user notifications' } },
    '/notifications/{id}/read': { post: { tags: ['Notifications'], summary: 'Mark single notification read' } },
    '/notifications/read-all': { post: { tags: ['Notifications'], summary: 'Mark all notifications read' } },
  },
};

export function renderDocsHtml(): string {
  const rows = Object.entries(openApiSpec.paths)
    .flatMap(([route, methods]) =>
      Object.entries(methods as Record<string, { tags?: string[]; summary?: string }>).map(
        ([method, meta]) => `
        <tr>
          <td style="font-family:monospace;font-weight:600;color:#1d4ed8;text-transform:uppercase">${method}</td>
          <td style="font-family:monospace">/api/v1${route}</td>
          <td>${meta.tags?.[0] ?? ''}</td>
          <td>${meta.summary ?? ''}</td>
        </tr>`,
      ),
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>UnivRequêtes — API Docs</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
    main { max-width: 1080px; margin: 0 auto; padding: 32px 24px; }
    h1 { margin: 0 0 8px; font-size: 24px; }
    p { color: #475569; margin: 0 0 24px; }
    a { color: #1d4ed8; }
    table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #e2e8f0; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    th { background: #f1f5f9; font-weight: 600; }
  </style>
</head>
<body>
  <main>
    <h1>UnivRequêtes REST API v1</h1>
    <p>OpenAPI JSON specification: <a href="/api/openapi.json">/api/openapi.json</a></p>
    <table>
      <thead><tr><th>Method</th><th>Path</th><th>Group</th><th>Summary</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </main>
</body>
</html>`;
}
