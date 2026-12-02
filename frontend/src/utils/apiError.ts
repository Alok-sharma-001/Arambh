/**
 * Extracts a human-readable error message from an Axios/FastAPI error response.
 */
export function extractApiError(err: any, fallback: string): string {
  if (!err?.response) {
    return 'Unable to reach the server. Please wait a few seconds and try again.';
  }

  const data = err.response.data;
  const detail = data?.detail;

  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }

  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d: any) => (d?.msg ? String(d.msg).replace(/^Value error,\s*/i, '') : 'Invalid input'))
      .join(', ');
  }

  if (typeof data?.error === 'string' && data.error.trim()) {
    return data.error;
  }

  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message;
  }

  return fallback;
}
