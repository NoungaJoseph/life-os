(() => {
  const tokenKey = 'mylifeos-admin-token';
  const emailKey = 'mylifeos-admin-email';
  const $ = (id) => document.getElementById(id);
  const login = $('login'); const consoleView = $('console'); const signout = $('signout'); const loginForm = $('login-form');
  const appFrame = $('app-frame');
  const userDialog = $('user-dialog'); let historyPage = 0; let historyUserId = '';
  let currentUserPage = 1; let lastUserPage = 1; let activeUserSearch = '';

  const showNotice = (message, bad = false) => {
    const node = $('notice'); node.textContent = message; node.classList.toggle('bad', bad); node.classList.remove('hidden');
  };
  const hideNotice = () => $('notice').classList.add('hidden');
  async function request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers ?? {}) };
    const token = localStorage.getItem(tokenKey); if (token) headers.Authorization = `Bearer ${token}`;
    let response;
    try { response = await fetch(path, { ...options, headers }); } catch { throw new Error('Could not reach the admin service.'); }
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.success) { if (response.status === 401) logout(); throw new Error(payload?.error?.message ?? 'The request failed.'); }
    return payload.data;
  }
  function logout() {
    localStorage.removeItem(tokenKey); localStorage.removeItem(emailKey); login.classList.remove('hidden'); consoleView.classList.add('hidden'); signout.classList.add('hidden');
    appFrame.classList.remove('is-authenticated', 'is-sidebar-open'); $('sidebar-toggle').setAttribute('aria-expanded', 'false');
    if (userDialog.open) userDialog.close();
  }
  function setSidebarUser(email) {
    const value = email || 'Signed in'; $('sidebar-email').textContent = value;
    $('sidebar-avatar').textContent = (email?.trim()[0] || 'A').toUpperCase();
  }
  const safeText = (value) => { const node = document.createElement('span'); node.textContent = value ?? ''; return node.innerHTML; };
  const dateTime = (value) => value ? new Date(value).toLocaleString() : '—';
  const shortDate = (value) => new Date(`${value}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const number = (value) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(value) || 0);
  const money = (value) => `${number(value)} XAF`;
  function accountName(user) {
    const profile = user.profile ?? {};
    return profile.display_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ') || user.email || user.id;
  }

  async function signIn(email, password) {
    const data = await request('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    localStorage.setItem(tokenKey, data.access_token); localStorage.setItem(emailKey, data.email); setSidebarUser(data.email);
    appFrame.classList.add('is-authenticated'); login.classList.add('hidden'); consoleView.classList.remove('hidden'); signout.classList.remove('hidden'); await load();
  }
  async function loadUsers(term = activeUserSearch, page = currentUserPage) {
    activeUserSearch = term; currentUserPage = page;
    const params = new URLSearchParams({ page: String(page), perPage: '20', search: term });
    const result = await request(`/api/admin/users?${params}`);
    lastUserPage = result.last_page || 1;
    $('users-page').textContent = `Page ${page} of ${lastUserPage} · ${number(result.total)} users`;
    $('users-prev').disabled = page <= 1; $('users-next').disabled = page >= lastUserPage;
    $('users').innerHTML = result.users.length ? result.users.map((user) => {
      const name = accountName(user); const initial = (name.trim()[0] || '?').toUpperCase();
      return `<article class="user-row"><button class="user-open" type="button" data-profile="${safeText(user.id)}" aria-label="Open user profile"><span class="user-avatar">${safeText(initial)}</span><span class="user-summary"><strong>${safeText(name)}</strong><span>${safeText(user.email || 'No email')}</span><small>Joined ${safeText(new Date(user.created_at).toLocaleDateString())} · Last active ${safeText(dateTime(user.last_sign_in_at))}</small></span><span class="state ${user.suspended ? 'off' : ''}">${user.suspended ? 'Suspended' : 'Active'}</span><span class="open-arrow" aria-hidden="true">↗</span></button><button class="button ${user.suspended ? 'primary' : 'danger'} user-status" data-user="${safeText(user.id)}" data-suspended="${user.suspended}" type="button">${user.suspended ? 'Reactivate' : 'Suspend'}</button></article>`;
    }).join('') : '<p class="empty-state">No users match that search.</p>';
  }
  function renderDaily(daily) {
    const rows = daily ?? []; const max = Math.max(1, ...rows.map((row) => Math.max(Number(row.deposits) || 0, Number(row.withdrawals) || 0)));
    $('daily-chart').innerHTML = rows.length ? rows.map((row) => {
      const depositWidth = Math.max(row.deposits ? 2 : 0, (Number(row.deposits) || 0) / max * 100);
      const withdrawalWidth = Math.max(row.withdrawals ? 2 : 0, (Number(row.withdrawals) || 0) / max * 100);
      return `<div class="daily-row"><time>${safeText(shortDate(row.date))}</time><div class="daily-bars"><span class="daily-bar deposit-bar" style="width:${depositWidth}%" title="Deposits: ${safeText(money(row.deposits))}"></span><span class="daily-bar withdrawal-bar" style="width:${withdrawalWidth}%" title="Withdrawals: ${safeText(money(row.withdrawals))}"></span></div><div class="daily-values"><span>${safeText(number(row.deposits))}</span><span>${safeText(number(row.withdrawals))}</span></div></div>`;
    }).join('') : '<p class="empty-state">No completed transactions in this period.</p>';
    const deposits = rows.reduce((sum, row) => sum + (Number(row.deposits) || 0), 0);
    const withdrawals = rows.reduce((sum, row) => sum + (Number(row.withdrawals) || 0), 0);
    $('daily-total').textContent = `${money(deposits)} in · ${money(withdrawals)} out`;
  }
  async function load() {
    hideNotice(); $('refresh').disabled = true; $('refresh').classList.add('is-loading');
    const results = await Promise.allSettled([
      request('/api/admin/overview'), request('/api/admin/audit?limit=12'), loadUsers(activeUserSearch, currentUserPage),
    ]);
    const [overviewResult, auditResult, usersResult] = results;
    if (overviewResult.status === 'fulfilled') {
      const overview = overviewResult.value;
      $('stat-users').textContent = number(overview.total_users);
      $('stat-deposits').textContent = number(overview.total_deposits);
      $('stat-withdrawals').textContent = number(overview.total_withdrawals);
      $('stat-fees').textContent = number(overview.fee_income);
      const missingFeeRows = Number(overview.payments_without_recorded_fee) || 0;
      $('stat-fee-projection').textContent = `0.5% estimate: ${money(overview.fee_income_at_rate)}${missingFeeRows ? ` · ${missingFeeRows} payment without a saved fee` : ''}`;
      renderDaily(overview.daily);
    } else showNotice(overviewResult.reason.message, true);
    if (auditResult.status === 'fulfilled') {
      const audit = auditResult.value;
      $('audit').innerHTML = audit.length ? audit.map((item) => `<article class="audit-item"><span class="audit-mark">↗</span><span class="audit-copy"><strong>${safeText(item.action.replaceAll('.', ' '))}</strong><small>${item.target_user_id ? `User ${safeText(item.target_user_id)}` : 'Admin action'}</small></span><time>${safeText(dateTime(item.created_at))}</time></article>`).join('') : '<p class="empty-state">No admin actions recorded yet.</p>';
    } else if (overviewResult.status === 'fulfilled') showNotice(auditResult.reason.message, true);
    if (usersResult.status === 'rejected' && overviewResult.status === 'fulfilled') showNotice(usersResult.reason.message, true);
    $('refresh').disabled = false; $('refresh').classList.remove('is-loading');
  }

  function renderProfile(data) {
    const profile = data.profile ?? {}; const wallet = data.wallet;
    $('user-dialog-title').textContent = profile.display_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ') || data.email || 'User profile';
    $('user-dialog-subtitle').textContent = data.email || 'No email address';
    $('user-profile').innerHTML = `<div class="profile-overview"><div class="profile-avatar">${safeText(($('user-dialog-title').textContent.trim()[0] || '?').toUpperCase())}</div><div><strong>${safeText(data.email || 'No email')}</strong><span class="state ${data.suspended ? 'off' : ''}">${data.suspended ? 'Suspended' : 'Active'}</span><p>Member since ${safeText(dateTime(data.created_at))}</p><p>Last active ${safeText(dateTime(data.last_sign_in_at))}</p></div></div><div class="profile-facts"><div><span>Full name</span><strong>${safeText([profile.first_name, profile.last_name].filter(Boolean).join(' ') || profile.display_name || '—')}</strong></div><div><span>Phone</span><strong>${safeText(profile.phone || '—')}</strong></div><div><span>Timezone</span><strong>${safeText(profile.timezone || '—')}</strong></div><div><span>Wallet</span><strong>${safeText(wallet ? `${wallet.status} · ${wallet.currency}` : 'Not set up')}</strong></div></div><p class="profile-id">User ID <code>${safeText(data.id)}</code></p>`;
  }
  function renderHistoryItem(item) {
    const isPayment = item.record_type === 'payment_request'; const isActivity = item.record_type === 'money_activity';
    const title = isPayment ? `${item.direction} request · ${item.provider}` : isActivity ? `${item.action.replaceAll('_', ' ')}` : (item.description || item.kind.replaceAll('_', ' '));
    const status = item.status || item.entity_type || 'recorded'; const fee = Number(item.metadata?.fee_amount) || 0;
    return `<article class="history-item"><span class="history-icon ${safeText(isActivity ? 'activity' : (item.direction || item.kind))}">${safeText(isActivity ? '·' : (item.direction === 'withdrawal' || item.kind === 'withdrawal' ? '↑' : '↓'))}</span><div class="history-main"><strong>${safeText(title)}</strong><small>${safeText(dateTime(item.created_at))}${item.completed_at ? ` · Completed ${safeText(dateTime(item.completed_at))}` : ''}</small>${item.provider_reference ? `<small>Reference ${safeText(item.provider_reference)}</small>` : ''}</div><div class="history-amount">${item.amount === null || item.amount === undefined ? '' : `<strong>${safeText(money(item.amount))}</strong>`}<span class="history-status">${safeText(status)}</span>${fee ? `<small>Fee ${safeText(money(fee))}</small>` : ''}</div></article>`;
  }
  async function loadUserHistory(page, append = false) {
    const data = await request(`/api/admin/users/${encodeURIComponent(historyUserId)}/history?page=${page}&perPage=50`);
    const html = data.history.map(renderHistoryItem).join('');
    if (append) $('user-history').insertAdjacentHTML('beforeend', html);
    else $('user-history').innerHTML = html || '<p class="empty-state">No transactions or activity recorded yet.</p>';
    historyPage = data.page; $('history-more').classList.toggle('hidden', !data.has_more);
  }
  async function openUser(userId) {
    historyUserId = userId; historyPage = 0; $('user-profile').innerHTML = '<div class="profile-loading"><span class="spinner"></span>Loading member profile…</div>';
    $('user-history').innerHTML = '<div class="profile-loading"><span class="spinner"></span>Loading account history…</div>';
    $('history-more').classList.add('hidden'); if (!userDialog.open) userDialog.showModal();
    try {
      const profile = await request(`/api/admin/users/${encodeURIComponent(userId)}`); renderProfile(profile);
      await loadUserHistory(1);
    } catch (error) { $('user-profile').innerHTML = `<p class="notice bad">${safeText(error.message)}</p>`; $('user-history').innerHTML = ''; }
  }

  $('show-bootstrap').addEventListener('click', () => { $('login-form').classList.add('hidden'); $('bootstrap-form').classList.remove('hidden'); });
  $('back-login').addEventListener('click', () => { $('bootstrap-form').classList.add('hidden'); $('login-form').classList.remove('hidden'); });
  $('toggle-login-password').addEventListener('click', (event) => {
    const input = $('login-password'); const toggle = event.currentTarget; const showing = input.type === 'password';
    input.type = showing ? 'text' : 'password'; toggle.textContent = showing ? 'Hide' : 'Show';
    toggle.setAttribute('aria-pressed', String(showing)); toggle.setAttribute('aria-label', `${showing ? 'Hide' : 'Show'} password`);
  });
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault(); const form = new FormData(loginForm); const button = loginForm.querySelector('button[type="submit"]');
    const buttonLabel = button.querySelector('.button-label'); const buttonSpinner = button.querySelector('.button-spinner');
    const controls = [...loginForm.querySelectorAll('input, button')]; const previousDisabled = controls.map((control) => control.disabled);
    $('login-error').textContent = ''; $('page-loading').classList.remove('hidden'); loginForm.setAttribute('aria-busy', 'true');
    controls.forEach((control) => { control.disabled = true; }); buttonLabel.textContent = 'Signing in…'; buttonSpinner.classList.remove('hidden');
    try { await signIn(form.get('email'), form.get('password')); }
    catch (error) { $('login-error').textContent = error.message; }
    finally {
      controls.forEach((control, index) => { control.disabled = previousDisabled[index]; });
      buttonLabel.textContent = 'Sign in'; buttonSpinner.classList.add('hidden'); loginForm.removeAttribute('aria-busy'); $('page-loading').classList.add('hidden');
    }
  });
  $('bootstrap-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget); const button = event.currentTarget.querySelector('button[type="submit"]'); button.disabled = true; $('bootstrap-error').textContent = '';
    try { await request('/api/admin/bootstrap', { method: 'POST', body: JSON.stringify({ full_name: form.get('full_name'), email: form.get('email'), password: form.get('password'), password_confirm: form.get('password_confirm') }) }); await signIn(form.get('email'), form.get('password')); }
    catch (error) { $('bootstrap-error').textContent = error.message; }
    finally { button.disabled = false; }
  });
  $('search-form').addEventListener('submit', async (event) => { event.preventDefault(); try { await loadUsers(event.currentTarget.elements.search.value.trim(), 1); } catch (error) { showNotice(error.message, true); } });
  $('users-prev').addEventListener('click', async () => { try { await loadUsers(activeUserSearch, currentUserPage - 1); } catch (error) { showNotice(error.message, true); } });
  $('users-next').addEventListener('click', async () => { try { await loadUsers(activeUserSearch, currentUserPage + 1); } catch (error) { showNotice(error.message, true); } });
  $('refresh').addEventListener('click', load); signout.addEventListener('click', logout);
  $('close-user-dialog').addEventListener('click', () => userDialog.close());
  $('history-more').addEventListener('click', async (event) => {
    event.currentTarget.disabled = true; event.currentTarget.textContent = 'Loading…';
    try { await loadUserHistory(historyPage + 1, true); }
    catch (error) { showNotice(error.message, true); }
    finally { event.currentTarget.disabled = false; event.currentTarget.textContent = 'Load more history'; }
  });
  $('users').addEventListener('click', async (event) => {
    const profileButton = event.target.closest('button[data-profile]');
    if (profileButton) { await openUser(profileButton.dataset.profile); return; }
    const button = event.target.closest('button[data-user]'); if (!button) return;
    const suspended = button.dataset.suspended === 'true'; const action = suspended ? 'reactivate' : 'suspend';
    if (!window.confirm(`Are you sure you want to ${action} this account?`)) return;
    button.disabled = true;
    try { await request(`/api/admin/users/${button.dataset.user}/status`, { method: 'PATCH', body: JSON.stringify({ status: suspended ? 'active' : 'suspended' }) }); await loadUsers(activeUserSearch, currentUserPage); }
    catch (error) { showNotice(error.message, true); button.disabled = false; }
  });
  $('sidebar-toggle').addEventListener('click', () => {
    const open = !appFrame.classList.contains('is-sidebar-open'); appFrame.classList.toggle('is-sidebar-open', open);
    $('sidebar-toggle').setAttribute('aria-expanded', String(open)); $('sidebar-toggle').setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  });
  $('sidebar-backdrop').addEventListener('click', () => {
    appFrame.classList.remove('is-sidebar-open'); $('sidebar-toggle').setAttribute('aria-expanded', 'false'); $('sidebar-toggle').setAttribute('aria-label', 'Open navigation');
  });
  document.querySelectorAll('.side-link[data-scroll]').forEach((link) => link.addEventListener('click', () => {
    document.querySelectorAll('.side-link').forEach((item) => item.classList.remove('is-active'));
    link.classList.add('is-active'); $(link.dataset.scroll).scrollIntoView({ behavior: 'smooth', block: 'start' });
    appFrame.classList.remove('is-sidebar-open'); $('sidebar-toggle').setAttribute('aria-expanded', 'false'); $('sidebar-toggle').setAttribute('aria-label', 'Open navigation');
  }));
  void request('/api/admin/bootstrap/status').then((status) => { if (status.available) $('show-bootstrap').classList.remove('hidden'); }).catch(() => { $('show-bootstrap').classList.add('hidden'); });
  if (localStorage.getItem(tokenKey)) {
    appFrame.classList.add('is-authenticated'); setSidebarUser(localStorage.getItem(emailKey));
    login.classList.add('hidden'); consoleView.classList.remove('hidden'); signout.classList.remove('hidden'); void load();
  }
})();
