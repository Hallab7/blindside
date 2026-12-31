export async function sendAttachment(path, options) {
  const file = options.body;
  const partSize = 4 * 1024 * 1024;
  if (!(file instanceof Blob) || file.size <= partSize) return fetch(path, options);
  const batch = crypto.randomUUID();
  for (let start = 0; start < file.size; start += partSize) {
    const response = await fetch('/v1/attachment-parts/' + batch + '/' + (start / partSize), {
      method: 'PUT',
      headers: { 'X-Attachment-Target': path, 'X-Attachment-Bytes': String(file.size) },
      body: file.slice(start, start + partSize),
    });
    if (!response.ok) return response;
  }
  return fetch(path, { ...options, headers: { ...options.headers, 'X-Attachment-Batch': batch }, body: null });
}
