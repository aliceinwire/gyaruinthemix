export function mountSongRequest(form, send = fetch) {
  const fields = form.querySelector('.request-fields');
  const button = form.querySelector('[type="submit"]');
  const status = form.querySelector('[role="status"]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;

    const value = (name) => form.elements.namedItem(name).value.trim();
    const request = {
      title: value('title'),
      artist: value('artist'),
      url: value('url'),
      reason: value('reason'),
      _subject: value('_subject'),
      _url: value('_url'),
    };
    button.disabled = true;
    fields.disabled = true;
    status.textContent = form.dataset.pending;
    try {
      const response = await send(form.dataset.ajax, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error('Request rejected');
      const result = await response.json();
      if (result?.success !== true && result?.success !== 'true') {
        throw new Error('Request not accepted');
      }
      form.reset();
      status.textContent = form.dataset.success;
    } catch {
      status.textContent = form.dataset.error;
    } finally {
      fields.disabled = false;
      button.disabled = false;
    }
  });
}
