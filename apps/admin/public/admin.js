(() => {
  const tokenKey = 'mylifeos-admin-token';
  const emailKey = 'mylifeos-admin-email';
  const $ = (id) => document.getElementById(id);
  const login = $('login'); const consoleView = $('console'); const signout = $('signout'); const loginForm = $('login-form'); const appFrame = $('app-frame');
  let historyPage = 0; let historyUserId = ''; let currentUserPage = 1; let lastUserPage = 1; let activeUserSearch = ''; let currentView = 'overview'; let refreshTimer = null;
  const showNotice = (message, bad = false) => { const node = $('notice'); node.textContent = message; node.classList.toggle('bad', bad); node.classList.remove('hidden'); };
  const hideNotice = () => $('notice').classList.add('hidden');
  async function request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers ?? {}) }; const token = localStorage.getItem(tokenKey); if (token) headers.Authorization = `Bearer ${token}`;
    let response; try { response = await fetch(path, { ...options, headers }); } catch { throw new Error('Could not reach the admin service.'); }
    const payload = await response.json().catch(() => null); if (!response.ok || !payload?.success) { if (response.status === 401) logout(); throw new Error(payload?.error?.message ?? 'The request failed.'); } return payload.data;
  }
  function logout() { localStorage.removeItem(tokenKey); localStorage.removeItem(emailKey); login.classList.remove('hidden'); consoleView.classList.add('hidden'); signout.classList.add('hidden'); appFrame.classList.remove('is-authenticated', 'is-sidebar-open'); $('sidebar-toggle').setAttribute('aria-expanded', 'false'); }
  function setSidebarUser(email) { $('sidebar-email').textContent = email || 'Signed in'; $('sidebar-avatar').textContent = (email?.trim()[0] || 'A').toUpperCase(); }
  const safeText = (value) => { const node = document.createElement('span'); node.textContent = value ?? ''; return node.innerHTML; };
  const dateTime = (value) => value ? new Date(value).toLocaleString() : '—';
  const number = (value) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(value) || 0);
  const money = (value) => `${number(value)} XAF`;
  function accountName(user) { const profile = user.profile ?? {}; return profile.display_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ') || user.email || user.id; }
  function activateView(name, options = {}) {
    currentView = name; document.querySelectorAll('.page-view').forEach((page) => page.classList.toggle('hidden', page.id !== `${name}-page`));
    const selectedNav = name === 'profile' ? 'users' : name;
    document.querySelectorAll('.side-link[data-view]').forEach((link) => link.classList.toggle('is-active', link.dataset.view === selectedNav));
    if (!options.skipHash) { const route = name === 'profile' && historyUserId ? `profile/${encodeURIComponent(historyUserId)}` : name; if (location.hash.slice(1) !== route) history.pushState(null, '', `#${route}`); }
    appFrame.classList.remove('is-sidebar-open'); $('sidebar-toggle').setAttribute('aria-expanded', 'false'); $('sidebar-toggle').setAttribute('aria-label', 'Open navigation'); hideNotice();
  }
  async function signIn(email, password) {
    const data = await request('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) }); localStorage.setItem(tokenKey, data.access_token); localStorage.setItem(emailKey, data.email); setSidebarUser(data.email);
    appFrame.classList.add('is-authenticated'); login.classList.add('hidden'); consoleView.classList.remove('hidden'); signout.classList.remove('hidden'); await restorePage();
  }
  async function loadOverview() {
    const button = $('refresh'); button.disabled = true; button.classList.add('is-loading');
    try { const overview = await request('/api/admin/overview'); $('stat-users').textContent = number(overview.total_users); $('stat-deposits').textContent = number(overview.total_deposits); $('stat-withdrawals').textContent = number(overview.total_withdrawals); $('stat-fees').textContent = number(overview.fee_income); $('stat-fee-projection').textContent = `0.5% estimate ${money(overview.fee_income_at_rate)}`; }
    catch (error) { showNotice(error.message, true); } finally { button.disabled = false; button.classList.remove('is-loading'); }
  }
  async function loadUsers(term = activeUserSearch, page = currentUserPage) {
    activeUserSearch = term; currentUserPage = page; const params = new URLSearchParams({ page: String(page), perPage: '20', search: term }); const result = await request(`/api/admin/users?${params}`);
    lastUserPage = result.last_page || 1; $('users-page').textContent = `Page ${page} of ${lastUserPage} · ${number(result.total)} users`; $('users-prev').disabled = page <= 1; $('users-next').disabled = page >= lastUserPage;
    $('users').innerHTML = result.users.length ? result.users.map((user) => { const name = accountName(user); return `<article class="user-row"><button class="user-open" type="button" data-profile="${safeText(user.id)}" aria-label="Open ${safeText(name)} profile"><span class="user-avatar">${safeText((name.trim()[0] || '?').toUpperCase())}</span><span class="user-summary"><strong>${safeText(name)}</strong><span>${safeText(user.email || 'No email')}</span><small>Joined ${safeText(new Date(user.created_at).toLocaleDateString())} · Last active ${safeText(dateTime(user.last_sign_in_at))}</small></span><span class="state ${user.suspended ? 'off' : ''}">${user.suspended ? 'Suspended' : 'Active'}</span><span class="open-arrow" aria-hidden="true">↗</span></button><button class="button ${user.suspended ? 'primary' : 'danger'} user-status" data-user="${safeText(user.id)}" data-suspended="${user.suspended}" type="button">${user.suspended ? 'Reactivate' : 'Suspend'}</button></article>`; }).join('') : '<p class="empty-state">No users match that search.</p>';
  }
  async function loadAudit() {
    const rows = await request('/api/admin/audit?limit=100'); $('audit').innerHTML = rows.length ? rows.map((item) => `<article class="audit-item"><span class="audit-mark">↗</span><span class="audit-copy"><strong>${safeText((item.action || 'Admin action').replaceAll('.', ' '))}</strong><small>${item.target_user_id ? `User ${safeText(item.target_user_id)}` : 'Admin action'}${item.admin_user_id ? ` · Admin ${safeText(item.admin_user_id)}` : ''}</small></span><time>${safeText(dateTime(item.created_at))}</time></article>`).join('') : '<p class="empty-state">No admin actions recorded yet.</p>';
  }
  function renderActivity(item) {
    const payment = item.record_type === 'payment_request'; const audit = item.record_type === 'money_activity';
    const title = payment ? `${item.direction || 'Payment'} request · ${item.provider || 'Provider'}` : audit ? (item.action || 'Money activity').replaceAll('_', ' ') : (item.description || (item.kind || 'Transaction').replaceAll('_', ' '));
    const detail = [item.user_name || item.user_id || 'Platform event', item.status || item.entity_type || 'recorded'].filter(Boolean).join(' · ');
    return `<article class="activity-item"><span class="activity-mark ${safeText(item.direction || item.kind || 'neutral')}">${payment && item.direction === 'withdrawal' || item.kind === 'withdrawal' ? '↑' : '↓'}</span><span class="activity-copy"><strong>${safeText(title)}</strong><small>${safeText(detail)}</small></span><span class="activity-amount">${item.amount === null || item.amount === undefined ? '' : safeText(money(item.amount))}</span><time>${safeText(dateTime(item.created_at))}</time></article>`;
  }
  async function loadActivity() { const rows = await request('/api/admin/activity?limit=100'); $('activity').innerHTML = rows.length ? rows.map(renderActivity).join('') : '<p class="empty-state">No platform activity recorded yet.</p>'; }
  async function loadAdminProfile() {
    const data = await request('/api/admin/me'); const profile = data.profile ?? {}; const name = profile.display_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ') || data.email || 'Administrator';
    $('admin-profile').innerHTML = `<div class="profile-overview"><div class="profile-avatar">${safeText(name.trim()[0]?.toUpperCase() || 'A')}</div><div><strong>${safeText(name)}</strong><span class="state">Administrator</span><p>${safeText(data.email || 'No email address')}</p><p>Last sign in ${safeText(dateTime(data.last_sign_in_at))}</p></div></div><div class="profile-facts"><div><span>Email</span><strong>${safeText(data.email || '—')}</strong></div><div><span>Phone</span><strong>${safeText(profile.phone || '—')}</strong></div><div><span>Timezone</span><strong>${safeText(profile.timezone || '—')}</strong></div><div><span>Account created</span><strong>${safeText(dateTime(data.created_at))}</strong></div></div><p class="profile-id">Admin ID <code>${safeText(data.id)}</code></p>`;
  }
  function readSettings() { try { return { default_view: 'overview', refresh_interval: '0', ...JSON.parse(localStorage.getItem('mylifeos-admin-settings') || '{}') }; } catch { return { default_view: 'overview', refresh_interval: '0' }; } }
  function applySettings() {
    const settings = readSettings(); const form = $('settings-form'); form.elements.default_view.value = settings.default_view; form.elements.refresh_interval.value = settings.refresh_interval;
    if (refreshTimer) clearInterval(refreshTimer); const seconds = Number(settings.refresh_interval); if (seconds > 0) refreshTimer = setInterval(() => { void refreshCurrentPage(); }, seconds * 1000);
  }
  async function refreshCurrentPage() {
    try { if (currentView === 'overview') await loadOverview(); else if (currentView === 'users') await loadUsers(activeUserSearch, currentUserPage); else if (currentView === 'activity') await loadActivity(); else if (currentView === 'audit') await loadAudit(); else if (currentView === 'profile') { await request(`/api/admin/users/${encodeURIComponent(historyUserId)}`).then(renderProfile); await loadUserHistory(1); } else if (currentView === 'admin-profile') await loadAdminProfile(); }
    catch (error) { showNotice(error.message, true); }
  }
  async function restorePage() {
    const route = decodeURIComponent(location.hash.slice(1)); const profileMatch = route.match(/^profile\/([0-9a-f-]+)$/i); const saved = readSettings(); const view = ['overview', 'users', 'activity', 'audit', 'broadcast', 'settings', 'admin-profile'].includes(route) ? route : saved.default_view;
    if (profileMatch) { historyUserId = profileMatch[1]; activateView('profile', { skipHash: true }); try { renderProfile(await request(`/api/admin/users/${encodeURIComponent(historyUserId)}`)); await loadUserHistory(1); } catch (error) { showNotice(error.message, true); } }
    else { activateView(view, { skipHash: true }); await refreshCurrentPage(); if (view === 'settings') applySettings(); if (view === 'broadcast') $('broadcast-result').classList.add('hidden'); }
  }
  function renderProfile(data) {
    const profile = data.profile ?? {}; const wallet = data.wallet; const title = profile.display_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ') || data.email || 'User profile';
    $('profile-title').textContent = title; $('profile-subtitle').textContent = data.email || 'No email address'; const status = $('profile-status'); status.hidden = false; status.textContent = data.suspended ? 'Reactivate account' : 'Suspend account'; status.className = `button ${data.suspended ? 'primary' : 'danger'}`; status.dataset.user = data.id; status.dataset.suspended = String(data.suspended);
    $('user-profile').innerHTML = `<div class="profile-overview"><div class="profile-avatar">${safeText(title.trim()[0]?.toUpperCase() || '?')}</div><div><strong>${safeText(data.email || 'No email')}</strong><span class="state ${data.suspended ? 'off' : ''}">${data.suspended ? 'Suspended' : 'Active'}</span><p>Member since ${safeText(dateTime(data.created_at))}</p><p>Last active ${safeText(dateTime(data.last_sign_in_at))}</p></div></div><div class="profile-facts"><div><span>Full name</span><strong>${safeText([profile.first_name, profile.last_name].filter(Boolean).join(' ') || profile.display_name || '—')}</strong></div><div><span>Phone</span><strong>${safeText(profile.phone || '—')}</strong></div><div><span>Timezone</span><strong>${safeText(profile.timezone || '—')}</strong></div><div><span>Wallet</span><strong>${safeText(wallet ? `${wallet.status} · ${wallet.currency}` : 'Not set up')}</strong></div></div><p class="profile-id">User ID <code>${safeText(data.id)}</code></p>`;
  }
  function renderHistoryItem(item) {
    const payment = item.record_type === 'payment_request'; const activity = item.record_type === 'money_activity'; const title = payment ? `${item.direction} request · ${item.provider}` : activity ? (item.action || 'Money activity').replaceAll('_', ' ') : (item.description || (item.kind || 'Transaction').replaceAll('_', ' ')); const status = item.status || item.entity_type || 'recorded'; const fee = Number(item.metadata?.fee_amount) || 0;
    return `<article class="history-item"><span class="history-icon ${safeText(activity ? 'activity' : (item.direction || item.kind || 'neutral'))}">${safeText(activity ? '·' : (item.direction === 'withdrawal' || item.kind === 'withdrawal' ? '↑' : '↓'))}</span><div class="history-main"><strong>${safeText(title)}</strong><small>${safeText(dateTime(item.created_at))}${item.completed_at ? ` · Completed ${safeText(dateTime(item.completed_at))}` : ''}</small>${item.provider_reference ? `<small>Reference ${safeText(item.provider_reference)}</small>` : ''}</div><div class="history-amount">${item.amount === null || item.amount === undefined ? '' : `<strong>${safeText(money(item.amount))}</strong>`}<span class="history-status">${safeText(status)}</span>${fee ? `<small>Fee ${safeText(money(fee))}</small>` : ''}</div></article>`;
  }
  async function loadUserHistory(page, append = false) {
    const data = await request(`/api/admin/users/${encodeURIComponent(historyUserId)}/history?page=${page}&perPage=50`); const html = data.history.map(renderHistoryItem).join('');
    if (append) $('user-history').insertAdjacentHTML('beforeend', html); else $('user-history').innerHTML = html || '<p class="empty-state">No transactions or activity recorded yet.</p>';
    historyPage = data.page; $('history-more').classList.toggle('hidden', !data.has_more);
  }
  async function openUser(userId) {
    historyUserId = userId; historyPage = 0; activateView('profile'); $('profile-title').textContent = 'Loading user profile…'; $('profile-subtitle').textContent = ''; $('profile-status').hidden = true;
    $('user-profile').innerHTML = '<div class="profile-loading"><span class="spinner"></span>Loading member profile…</div>'; $('user-history').innerHTML = '<div class="profile-loading"><span class="spinner"></span>Loading account history…</div>'; $('history-more').classList.add('hidden');
    try { const profile = await request(`/api/admin/users/${encodeURIComponent(userId)}`); renderProfile(profile); await loadUserHistory(1); }
    catch (error) { $('profile-title').textContent = 'Could not load profile'; $('user-profile').innerHTML = `<p class="notice bad">${safeText(error.message)}</p>`; $('user-history').innerHTML = ''; }
  }
  async function changeStatus(button) {
    const suspended = button.dataset.suspended === 'true'; const action = suspended ? 'reactivate' : 'suspend'; if (!window.confirm(`Are you sure you want to ${action} this account?`)) return;
    button.disabled = true; try { await request(`/api/admin/users/${button.dataset.user}/status`, { method: 'PATCH', body: JSON.stringify({ status: suspended ? 'active' : 'suspended' }) }); if (currentView === 'profile') await openUser(button.dataset.user); else await loadUsers(activeUserSearch, currentUserPage); } catch (error) { showNotice(error.message, true); button.disabled = false; }
  }
  $('show-bootstrap').addEventListener('click', () => { $('login-form').classList.add('hidden'); $('bootstrap-form').classList.remove('hidden'); });
  $('back-login').addEventListener('click', () => { $('bootstrap-form').classList.add('hidden'); $('login-form').classList.remove('hidden'); });
  $('toggle-login-password').addEventListener('click', (event) => { const input = $('login-password'); const toggle = event.currentTarget; const showing = input.type === 'password'; input.type = showing ? 'text' : 'password'; toggle.textContent = showing ? 'Hide' : 'Show'; toggle.setAttribute('aria-pressed', String(showing)); toggle.setAttribute('aria-label', `${showing ? 'Hide' : 'Show'} password`); });
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault(); const form = new FormData(loginForm); const button = loginForm.querySelector('button[type="submit"]'); const label = button.querySelector('.button-label'); const spinner = button.querySelector('.button-spinner'); const controls = [...loginForm.querySelectorAll('input, button')]; const previous = controls.map((control) => control.disabled);
    $('login-error').textContent = ''; $('page-loading').classList.remove('hidden'); loginForm.setAttribute('aria-busy', 'true'); controls.forEach((control) => { control.disabled = true; }); label.textContent = 'Signing in…'; spinner.classList.remove('hidden');
    try { await signIn(form.get('email'), form.get('password')); } catch (error) { $('login-error').textContent = error.message; } finally { controls.forEach((control, index) => { control.disabled = previous[index]; }); label.textContent = 'Sign in'; spinner.classList.add('hidden'); loginForm.removeAttribute('aria-busy'); $('page-loading').classList.add('hidden'); }
  });
  $('bootstrap-form').addEventListener('submit', async (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); const button = event.currentTarget.querySelector('button[type="submit"]'); button.disabled = true; $('bootstrap-error').textContent = ''; try { await request('/api/admin/bootstrap', { method: 'POST', body: JSON.stringify({ full_name: form.get('full_name'), email: form.get('email'), password: form.get('password'), password_confirm: form.get('password_confirm') }) }); await signIn(form.get('email'), form.get('password')); } catch (error) { $('bootstrap-error').textContent = error.message; } finally { button.disabled = false; } });
  $('search-form').addEventListener('submit', async (event) => { event.preventDefault(); try { await loadUsers(event.currentTarget.elements.search.value.trim(), 1); } catch (error) { showNotice(error.message, true); } });
  $('users-prev').addEventListener('click', async () => { try { await loadUsers(activeUserSearch, currentUserPage - 1); } catch (error) { showNotice(error.message, true); } });
  $('users-next').addEventListener('click', async () => { try { await loadUsers(activeUserSearch, currentUserPage + 1); } catch (error) { showNotice(error.message, true); } });
  $('refresh').addEventListener('click', loadOverview); signout.addEventListener('click', logout);
  $('history-more').addEventListener('click', async (event) => { event.currentTarget.disabled = true; event.currentTarget.textContent = 'Loading…'; try { await loadUserHistory(historyPage + 1, true); } catch (error) { showNotice(error.message, true); } finally { event.currentTarget.disabled = false; event.currentTarget.textContent = 'Load more history'; } });
  $('back-users').addEventListener('click', () => activateView('users'));
  $('users').addEventListener('click', async (event) => { const profileButton = event.target.closest('button[data-profile]'); if (profileButton) { await openUser(profileButton.dataset.profile); return; } const button = event.target.closest('button[data-user]'); if (button) await changeStatus(button); });
  $('profile-status').addEventListener('click', (event) => void changeStatus(event.currentTarget));
  document.querySelectorAll('.side-link[data-view]').forEach((link) => link.addEventListener('click', async () => {
    const view = link.dataset.view; activateView(view);
    try { if (view === 'overview') await loadOverview(); if (view === 'users') await loadUsers(activeUserSearch, currentUserPage); if (view === 'activity') await loadActivity(); if (view === 'audit') await loadAudit(); if (view === 'admin-profile') await loadAdminProfile(); if (view === 'settings') applySettings(); if (view === 'broadcast') $('broadcast-result').classList.add('hidden'); }
    catch (error) { showNotice(error.message, true); }
  }));
  window.addEventListener('hashchange', () => { if (localStorage.getItem(tokenKey)) void restorePage(); });
  window.addEventListener('popstate', () => { if (localStorage.getItem(tokenKey)) void restorePage(); });
  $('profile-reload').addEventListener('click', async () => { try { await loadAdminProfile(); } catch (error) { showNotice(error.message, true); } });
  $('settings-form').addEventListener('submit', (event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget); const settings = { default_view: String(form.get('default_view')), refresh_interval: String(form.get('refresh_interval')) }; localStorage.setItem('mylifeos-admin-settings', JSON.stringify(settings)); applySettings(); $('settings-saved').textContent = 'Saved'; setTimeout(() => { $('settings-saved').textContent = ''; }, 2500);
  });
  $('broadcast-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget); const title = String(form.get('title') || '').trim(); const body = String(form.get('body') || '').trim(); if (!window.confirm(`Send “${title}” to members who enabled push notifications?`)) return;
    const button = event.currentTarget.querySelector('button[type="submit"]'); button.disabled = true; button.querySelector('.button-label').textContent = 'Sending…'; button.querySelector('.button-spinner').classList.remove('hidden'); $('broadcast-result').classList.add('hidden');
    try { const result = await request('/api/admin/broadcast', { method: 'POST', body: JSON.stringify({ title, body }) }); $('broadcast-result').textContent = `Push service accepted ${number(result.accepted_count)} of ${number(result.recipient_count)} device notifications.`; $('broadcast-result').classList.remove('hidden', 'bad'); $('broadcast-form').reset(); }
    catch (error) { $('broadcast-result').textContent = error.message; $('broadcast-result').classList.remove('hidden'); $('broadcast-result').classList.add('bad'); }
    finally { button.disabled = false; button.querySelector('.button-label').textContent = 'Send broadcast'; button.querySelector('.button-spinner').classList.add('hidden'); }
  });
  $('sidebar-toggle').addEventListener('click', () => { const open = !appFrame.classList.contains('is-sidebar-open'); appFrame.classList.toggle('is-sidebar-open', open); $('sidebar-toggle').setAttribute('aria-expanded', String(open)); $('sidebar-toggle').setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation'); });
  $('sidebar-backdrop').addEventListener('click', () => { appFrame.classList.remove('is-sidebar-open'); $('sidebar-toggle').setAttribute('aria-expanded', 'false'); $('sidebar-toggle').setAttribute('aria-label', 'Open navigation'); });
  void request('/api/admin/bootstrap/status').then((status) => { if (status.available) $('show-bootstrap').classList.remove('hidden'); }).catch(() => { $('show-bootstrap').classList.add('hidden'); });
  if (localStorage.getItem(tokenKey)) { appFrame.classList.add('is-authenticated'); setSidebarUser(localStorage.getItem(emailKey)); login.classList.add('hidden'); consoleView.classList.remove('hidden'); signout.classList.remove('hidden'); applySettings(); void restorePage(); }
})();
