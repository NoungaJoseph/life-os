(() => {
  const tokenKey = 'mylifeos-admin-token';
  const $ = (id) => document.getElementById(id);
  const login = $('login'); const consoleView = $('console'); const signout = $('signout');
  const showNotice = (message, bad = false) => { const node = $('notice'); node.textContent = message; node.classList.toggle('bad', bad); node.classList.remove('hidden'); };
  async function request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers ?? {}) };
    const token = localStorage.getItem(tokenKey); if (token) headers.Authorization = `Bearer ${token}`;
    let response;
    try { response = await fetch(path, { ...options, headers }); } catch { throw new Error('Could not reach the admin service.'); }
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.success) { if (response.status === 401) logout(); throw new Error(payload?.error?.message ?? 'The request failed.'); }
    return payload.data;
  }
  function logout() { localStorage.removeItem(tokenKey); login.classList.remove('hidden'); consoleView.classList.add('hidden'); signout.classList.add('hidden'); }
  $('show-bootstrap').addEventListener('click', () => { $('login-form').classList.add('hidden'); $('bootstrap-form').classList.remove('hidden'); });
  $('back-login').addEventListener('click', () => { $('bootstrap-form').classList.add('hidden'); $('login-form').classList.remove('hidden'); });
  async function signIn(email, password) {
    const data = await request('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    localStorage.setItem(tokenKey, data.access_token); login.classList.add('hidden'); consoleView.classList.remove('hidden'); signout.classList.remove('hidden'); await load();
  }
  function accountName(user) { const profile = user.profile ?? {}; return profile.display_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ') || user.email || user.id; }
  function safeText(value) { const node = document.createElement('span'); node.textContent = value ?? ''; return node.innerHTML; }
  const when = (value) => value ? new Date(value).toLocaleString() : 'Never';
  async function loadUsers(term = '') {
    const params = new URLSearchParams({ page: '1', perPage: '100', search: term });
    const result = await request(`/api/admin/users?${params}`);
    $('users').innerHTML = result.users.length ? result.users.map((user) => `<article class="user"><div><h3>${safeText(accountName(user))}</h3><p>${safeText(user.email || 'No email')} · Joined ${safeText(when(user.created_at))} · Last active ${safeText(when(user.last_sign_in_at))}</p><small>${safeText(user.id)}</small></div><div class="user-actions"><span class="state ${user.suspended ? 'off' : ''}">${user.suspended ? 'Suspended' : 'Active'}</span><button class="button ${user.suspended ? 'primary' : 'danger'}" data-user="${safeText(user.id)}" data-suspended="${user.suspended}">${user.suspended ? 'Reactivate' : 'Suspend'}</button></div></article>`).join('') : '<p class="muted">No users found.</p>';
  }
  async function load() {
    try {
      const [overview, audit] = await Promise.all([request('/api/admin/overview'), request('/api/admin/audit?limit=20')]);
      $('counts').innerHTML = Object.entries(overview.counts).map(([key, count]) => `<article class="count"><span>${safeText(key.replaceAll('_', ' '))}</span><strong>${Number(count).toLocaleString()}</strong></article>`).join('');
      $('audit').innerHTML = audit.length ? audit.map((item) => `<article class="audit"><div><b>${safeText(item.action.replace('.', ' '))}</b><small>Admin ${safeText(item.admin_user_id)}${item.target_user_id ? ` · User ${safeText(item.target_user_id)}` : ''}</small></div><time>${safeText(when(item.created_at))}</time></article>`).join('') : '<p class="muted">No actions recorded yet.</p>';
      await loadUsers($('search-form').elements.search.value);
    } catch (error) { showNotice(error.message, true); }
  }
  $('login-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget); const button = event.currentTarget.querySelector('button'); button.disabled = true; $('login-error').textContent = '';
    try { await signIn(form.get('email'), form.get('password')); }
    catch (error) { $('login-error').textContent = error.message; }
    finally { button.disabled = false; }
  });
  $('bootstrap-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget); const button = event.currentTarget.querySelector('button[type="submit"]'); button.disabled = true; $('bootstrap-error').textContent = '';
    try {
      await request('/api/admin/bootstrap', { method: 'POST', body: JSON.stringify({ full_name: form.get('full_name'), email: form.get('email'), password: form.get('password'), password_confirm: form.get('password_confirm') }) });
      await signIn(form.get('email'), form.get('password'));
    } catch (error) { $('bootstrap-error').textContent = error.message; }
    finally { button.disabled = false; }
  });
  $('search-form').addEventListener('submit', async (event) => { event.preventDefault(); try { await loadUsers(event.currentTarget.elements.search.value); } catch (error) { showNotice(error.message, true); } });
  $('refresh').addEventListener('click', load); signout.addEventListener('click', logout);
  $('users').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-user]'); if (!button) return;
    const suspended = button.dataset.suspended === 'true'; const action = suspended ? 'reactivate' : 'suspend';
    if (!window.confirm(`Are you sure you want to ${action} this account?`)) return;
    button.disabled = true;
    try { await request(`/api/admin/users/${button.dataset.user}/status`, { method: 'PATCH', body: JSON.stringify({ status: suspended ? 'active' : 'suspended' }) }); await load(); }
    catch (error) { showNotice(error.message, true); button.disabled = false; }
  });
  void request('/api/admin/bootstrap/status').then((status) => { if (status.available) $('show-bootstrap').classList.remove('hidden'); }).catch(() => { $('show-bootstrap').classList.remove('hidden'); });
  if (localStorage.getItem(tokenKey)) { login.classList.add('hidden'); consoleView.classList.remove('hidden'); signout.classList.remove('hidden'); void load(); }
})();
