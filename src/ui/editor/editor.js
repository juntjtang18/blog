// The blog editor's page script (D2 §4): save, preview, pictures, authors, delete. Each is one call to the editor's
// addresses; the server checks and answers. No framework, no inline handlers (a host's CSP allows only its own scripts).
(() => {
  const root = document.querySelector('[data-editor]');
  if (!root) return;
  const base = root.dataset.editor;
  const media = root.dataset.media;

  const say = (el, text, ok) => {
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('ble-status--ok', Boolean(ok));
    el.classList.toggle('ble-status--bad', !ok);
  };
  const problems = async (res) => ((await res.json().catch(() => ({}))).problems || ['Not saved: the server answered ' + res.status + '.']).join(' ');
  const json = (method, url, data) => fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const slugify = (text) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // A picture's name as posts use it: lower-case letters, digits, dots, dashes, underscores.
  const pictureName = (name) => name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+/, '');

  // A post: save, live preview, delete.
  const post = document.querySelector('form[data-post]');
  if (post) {
    const was = post.dataset.was || null;
    const f = post.elements;
    const status = post.querySelector('[data-status]');
    if (!was) {
      f.slug.addEventListener('input', () => { f.slug.dataset.touched = '1'; });
      f.title.addEventListener('input', () => { if (!f.slug.dataset.touched) f.slug.value = slugify(f.title.value); });
    }
    if (new URLSearchParams(location.search).has('saved')) say(status, 'Saved.', true);

    post.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = { was };
      for (const name of ['slug', 'title', 'date', 'description', 'author', 'topic', 'cover', 'coverAlt', 'body']) data[name] = f[name].value;
      data.featured = f.featured.checked;
      data.draft = f.draft.checked;
      say(status, 'Saving…', true);
      const res = await json('POST', base + '/post', data);
      if (!res.ok) return say(status, await problems(res), false);
      const { saved } = await res.json();
      if (saved !== was) location.href = base + '/post/' + encodeURIComponent(saved) + '?saved=1';
      else say(status, 'Saved.', true);
    });

    const preview = post.querySelector('[data-preview]');
    let timer = 0;
    f.body.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const res = await json('POST', base + '/preview', { body: f.body.value });
        if (res.ok) preview.innerHTML = await res.text();
      }, 400);
    });

    post.querySelector('[data-delete-post]')?.addEventListener('click', async () => {
      if (!confirm('Delete this post? Readers will no longer find it.')) return;
      const res = await fetch(base + '/post/' + encodeURIComponent(was), { method: 'DELETE' });
      if (res.ok) location.href = base;
      else say(status, await problems(res), false);
    });
  }

  // Authors: save one, delete one.
  for (const form of document.querySelectorAll('form[data-author]')) {
    const status = form.querySelector('[data-status]');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = {};
      for (const name of ['id', 'name', 'role', 'bio', 'photo']) data[name] = form.elements[name].value;
      const res = await json('POST', base + '/author', data);
      if (!res.ok) return say(status, await problems(res), false);
      if (form.dataset.id) say(status, 'Saved.', true);
      else location.reload();
    });
    form.querySelector('[data-delete-author]')?.addEventListener('click', async () => {
      if (!confirm('Delete this author? Their posts stay, without an author.')) return;
      const res = await fetch(base + '/author/' + encodeURIComponent(form.dataset.id), { method: 'DELETE' });
      if (res.ok) form.remove();
      else say(status, await problems(res), false);
    });
  }

  // Pictures: upload, copy into the post, delete.
  const list = document.querySelector('[data-pictures]');
  const pictureStatus = document.querySelector('[data-picture-status]');
  const names = document.getElementById('ble-pictures');
  const item = (file) => {
    const li = document.createElement('li');
    li.dataset.file = file;
    const img = document.createElement('img');
    img.src = media + file + '?v=' + Date.now();
    img.alt = '';
    const name = document.createElement('span');
    name.textContent = file;
    const actions = document.createElement('span');
    actions.className = 'ble-picture-actions';
    for (const [label, key] of [['Copy into post', 'copy'], ['Delete', 'deletePicture']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ble-btn ble-btn--quiet';
      button.dataset[key] = '';
      button.textContent = label;
      actions.append(button);
    }
    li.append(img, name, actions);
    return li;
  };

  document.querySelector('[data-upload]')?.addEventListener('change', async (event) => {
    for (const picked of event.target.files) {
      const file = pictureName(picked.name);
      say(pictureStatus, 'Uploading ' + file + '…', true);
      const res = await fetch(base + '/picture/' + encodeURIComponent(file), { method: 'PUT', headers: { 'content-type': picked.type || 'application/octet-stream' }, body: picked });
      if (!res.ok) { say(pictureStatus, file + ': ' + (await problems(res)), false); continue; }
      list.querySelector('[data-file="' + CSS.escape(file) + '"]')?.remove();
      list.prepend(item(file));
      if (names && ![...names.options].some((o) => o.value === file)) names.append(new Option('', file));
      say(pictureStatus, file + ' uploaded.', true);
    }
    event.target.value = '';
  });

  list?.addEventListener('click', async (event) => {
    const li = event.target.closest('li[data-file]');
    if (!li) return;
    const file = li.dataset.file;
    if (event.target.matches('[data-copy]')) {
      const text = '![What it shows](media/' + file + ')';
      const body = post?.elements.body;
      if (body) {
        body.setRangeText(text, body.selectionStart, body.selectionEnd, 'end');
        body.dispatchEvent(new Event('input'));
        say(pictureStatus, 'Added to the post where the cursor was.', true);
      } else {
        await navigator.clipboard?.writeText(text);
        say(pictureStatus, 'Copied: ' + text, true);
      }
    }
    if (event.target.matches('[data-delete-picture]')) {
      if (!confirm('Delete ' + file + '? Posts that show it will show nothing in its place.')) return;
      const res = await fetch(base + '/picture/' + encodeURIComponent(file), { method: 'DELETE' });
      if (res.ok) li.remove();
      else say(pictureStatus, await problems(res), false);
    }
  });
})();
