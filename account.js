// Loaded on the Express version of the dashboard only.
function connectAccount(onChange) {
  const $ = id => document.getElementById(id);
  let user = null;
  let mode = 'login';
  let busy = false;
  const dialog = $('accountDialog');
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('fitmetric-session') : null;

  function setUser(next, reset) {
    user = next;
    $('accountButton').textContent = user ? 'Profile' : 'Sign in';
    $('accountButton').title = user ? user.name : 'Sign in or register';
    onChange(user, reset);
  }

  function invalidate() {
    dialog.close();
    $('accountForm').reset();
    setUser(null, true);
  }
  if (channel) channel.onmessage = () => location.reload();

  async function request(path, method, data) {
    const active = user;
    const headers = { 'X-FitMetric': 'dashboard', 'Content-Type': 'application/json' };
    if (active) headers['X-FitMetric-Account'] = active.id;
    const response = await fetch('/api/account' + path, {
      method, headers, body: JSON.stringify(data), redirect: 'error',
      signal: AbortSignal.timeout(10000)
    });
    const result = response.status === 204 ? null : await response.json();
    if (active?.id !== user?.id) throw new Error('Account changed.');
    if (!response.ok) {
      if (response.status === 401 && active) invalidate();
      throw new Error(result?.error || 'Request failed.');
    }
    return result;
  }

  function view(next) {
    mode = next;
    const profile = mode === 'profile';
    const register = mode === 'register';
    const title = profile ? 'Your profile' : register ? 'Create account' : 'Sign in';
    $('accountTitle').textContent = title;
    $('accountIntro').textContent = profile ? 'Your readings and weight goal are saved to this account.'
      : register ? 'Use at least 12 characters for your password. Guest data stays separate.'
      : 'Access your readings and goal on this FitMetric server.';
    $('accountSubmit').textContent = profile ? 'Save changes' : title;
    $('nameRow').hidden = $('displayName').disabled = mode === 'login';
    $('displayName').value = user?.name || '';
    $('email').value = user?.email || '';
    $('email').readOnly = profile;
    $('passwordRow').hidden = $('password').disabled = profile;
    $('password').value = '';
    $('password').autocomplete = register ? 'new-password' : 'current-password';
    $('preferred').value = user?.units || 'metric';
    $('unitsRow').hidden = $('logout').hidden = !profile;
    $('accountSwitch').hidden = profile;
    $('accountSwitch').textContent = register ? 'Already registered? Sign in' : 'Create an account';
    $('accountMessage').textContent = '';
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    const controls = ['accountSubmit','accountSwitch','accountClose','logout','accountButton'];
    controls.forEach(id => $(id).disabled = true);
    try { await action(); }
    catch (error) { $('accountMessage').textContent = error.message; }
    finally {
      busy = false;
      controls.forEach(id => $(id).disabled = false);
    }
  }

  $('accountButton').hidden = false;
  $('accountButton').onclick = () => {
    view(user ? 'profile' : 'login');
    dialog.showModal();
  };
  $('accountClose').onclick = () => dialog.close();
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
  dialog.onclose = () => $('password').value = '';
  $('accountSwitch').onclick = () => view(mode === 'login' ? 'register' : 'login');
  $('accountForm').onsubmit = event => {
    event.preventDefault();
    return run(async () => {
      $('accountMessage').textContent = 'Saving…';
      const name = $('displayName').value.trim();
      if (mode === 'profile') {
        setUser(await request('', 'PATCH', { name, units: $('preferred').value }), false);
        $('accountMessage').textContent = 'Profile saved.';
        return;
      }
      const data = { email: $('email').value.trim(), password: $('password').value };
      if (mode === 'register') data.name = name;
      const result = await request('/'+mode, 'POST', data);
      dialog.close();
      setUser(result, true);
      channel?.postMessage('changed');
    });
  };
  $('logout').onclick = () => run(async () => {
    await request('/logout','POST');
    invalidate();
    channel?.postMessage('changed');
  });
  const ready = run(async () => {
    const result = await request('', 'GET');
    if (result) setUser(result, true);
  });
  return { request, ready };
}
