'use strict';
// The download form. Links marked data-download go straight to the file once
// this browser has filled in the form, or when the site does not ask for it.
(function () {
  const state = {required: false, registered: false, pending: null};

  function start(href) {
    const a = document.createElement('a');
    a.href = href; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
  }
  async function status() {
    try {
      const response = await fetch('/api/downloads/status', {headers: {Accept: 'application/json'}, credentials: 'same-origin'});
      if (response.ok) Object.assign(state, await response.json());
    } catch {}
    document.body.classList.toggle('downloads-open', !state.required);
  }
  function open(href) {
    state.pending = href;
    const dialog = document.getElementById('download-dialog');
    document.getElementById('download-error').textContent = '';
    dialog.showModal();
    dialog.querySelector('input[name="name"]').focus();
  }
  async function submit(event) {
    event.preventDefault();
    const form = event.target, error = document.getElementById('download-error');
    const data = Object.fromEntries(['name', 'email', 'organisation', 'sector', 'purpose'].map(k => [k, form.elements[k].value.trim()]));
    data.release_emails = form.elements.release_emails.checked;
    for (const [key, label] of [['name', 'name'], ['email', 'email address'], ['organisation', 'organisation'], ['purpose', 'how you will use the data']]) {
      if (!data[key]) { error.textContent = 'Please enter your ' + label + '.'; form.elements[key].focus(); return; }
    }
    if (!form.elements.email.checkValidity()) { error.textContent = 'Please enter a valid email address.'; form.elements.email.focus(); return; }
    const button = form.querySelector('[type="submit"]'); button.disabled = true; error.textContent = '';
    try {
      const response = await fetch('/api/downloads/register', {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json', Accept: 'application/json'}, body: JSON.stringify(data)});
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(body.error?.message || 'The form could not be sent. Please try again.');
      state.registered = true;
      document.getElementById('download-dialog').close();
      if (state.pending) start(state.pending);
      state.pending = null;
    } catch (e) { error.textContent = e.message; }
    finally { button.disabled = false; }
  }
  function init() {
    status();
    document.addEventListener('click', event => {
      const link = event.target.closest('a[data-download]');
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const href = link.getAttribute('href');
      if (!href || href === '#') { event.preventDefault(); return; }
      if (state.required && !state.registered) { event.preventDefault(); open(href); }
    });
    document.getElementById('download-form')?.addEventListener('submit', submit);
  }
  window.SPOTDownloads = {init, state};
})();
