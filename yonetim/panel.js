import { inviteRows, roleTitle } from './rows.js';

const $ = id => document.getElementById(id);
const base = 'https://worklavaapi-eug5f9cugpepakgv.swedencentral-01.azurewebsites.net/api/invitations/web/';
let token = '', busy = false, expiry, task;
let widget, challenge = '', recovery = false;
function proof(value = '') {
  challenge = value;
  $('enter').disabled = busy || !challenge;
}
function resetProof() {
  proof();
  if (widget !== undefined) window.turnstile.reset(widget);
}
async function readPanel(path, headers = {}) {
  const session = token;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (session !== token) throw Error('Oturum sona erdi.');
    try {
      const res = await fetch(base + path, {headers, credentials:'omit', cache:'no-store',
        redirect:'error', signal:AbortSignal.timeout(12000)});
      if (![502,503,504].includes(res.status) || attempt) return res;
    } catch (err) {
      if (attempt) throw err;
    }
    await new Promise(resolve => setTimeout(resolve, 900));
  }
}
async function setup() {
  try {
    const res = await readPanel('security');
    if (!res.ok) throw Error();
    const {siteKey} = await res.json();
    if (!siteKey) throw Error();
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    await new Promise((resolve,reject) => {
      const timeout = setTimeout(reject, 15000);
      script.onload = () => { clearTimeout(timeout); resolve(); };
      script.onerror = () => { clearTimeout(timeout); reject(); };
      document.head.append(script);
    });
    $('challenge').replaceChildren();
    widget = window.turnstile.render('#challenge', {
      sitekey:siteKey, action:'godmode_login', language:'tr', size:'flexible',
      callback:value => proof(value),
      'expired-callback':() => proof(),
      'error-callback':() => {proof(); status('Tarayıcı doğrulanamadı. Sayfayı yenileyin.',true);}
    });
  } catch {
    $('challenge').textContent = 'Doğrulama yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin.';
  }
}
function codeMode(isRecovery) {
  recovery = isRecovery;
  const input = $('otp');
  input.value = '';
  input.parentElement.firstChild.textContent = recovery ? 'Tek kullanımlık kurtarma kodu' : 'Google Authenticator kodu';
  input.type = recovery ? 'password' : 'text';
  input.inputMode = recovery ? 'text' : 'numeric';
  input.maxLength = recovery ? 20 : 6;
  input.pattern = recovery ? '[A-Fa-f0-9]{20}' : '[0-9]{6}';
  input.placeholder = recovery ? '20 karakterli kod' : '6 haneli kod';
  $('switchCode').textContent = recovery ? 'Google Authenticator kullan' : 'Kurtarma kodu kullan';
}
$('switchCode').onclick = () => { codeMode(!recovery); $('otp').focus(); };
if (window.top !== window.self) {
  document.body.replaceChildren();
  throw Error('Paneli ayrı sekmede açın.');
}
function status(text = '', error = false) {
  $('status').textContent = text;
  $('status').className = error ? 'error' : '';
}
function clearOffice() {
  $('invite').reset();
  $('pending').replaceChildren();
  $('count').textContent = '';
  $('results').replaceChildren();
}
function logout() {
  token = '';
  clearTimeout(expiry);
  $('review').close();
  task = null;
  $('preview').replaceChildren();
  $('company').textContent = '';
  $('office').replaceChildren();
  $('retryOffices').hidden = true;
  clearOffice();
  $('newOffice').reset();
  $('signin').reset();
  codeMode(false);
  $('panel').hidden = $('logout').hidden = $('workspace').hidden = $('newOffice').hidden = true;
  $('login').hidden = false;
  status();
}
$('logout').onclick = logout;
window.addEventListener('pagehide', logout);
setup();

async function request(path, body) {
  if (path !== 'login' && !token) throw Error('Tekrar giriş yapın.');
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = !body ? await readPanel(path, headers) : await fetch(base + path, { headers, method:'POST',
      credentials:'omit', cache:'no-store', redirect:'error', body:JSON.stringify(body),
      signal:AbortSignal.timeout(30000) });
  } catch {
    if (path === 'login') throw Error('Giriş yanıtı alınamadı. Bağlantınızı kontrol edip yeni bir kodla deneyin.');
    if (!body) throw Error('Liste yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.');
    throw Error('Sunucu yanıt vermedi. Tekrar göndermeden önce listeyi yenileyin.');
  }
  if (res.status === 401 || res.status === 403) {
    logout();
    throw Error(path === 'login' ? 'Hesabınızı, şifrenizi ve doğrulama kodunuzu kontrol edin.' : 'Oturum sona erdi. Tekrar giriş yapın.');
  }
  if (res.status === 429) {
    const seconds = Number(res.headers.get('Retry-After')) || 60;
    throw Error('İstek sınırına ulaşıldı. ' + Math.ceil(seconds / 60) + ' dakika sonra tekrar deneyin.');
  }
  if (res.status === 204) return;
  if (path === 'login' && res.status >= 500) throw Error('Doğrulama servisine ulaşılamadı. Biraz sonra yeni kodla deneyin.');
  if (!body && res.status >= 500) throw Error('Liste yüklenemedi. Biraz sonra tekrar deneyin.');
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Error(res.status === 503 ? 'Gönderim doğrulanamadı. Bekleyenler listesini kontrol edin.' :
    data?.message || 'İşlem tamamlanamadı. Bilgileri kontrol edin.');
  return data;
}
async function run(work) {
  if (busy) return;
  busy = true;
  status('İşlem sürüyor…');
  document.querySelectorAll('button,input,textarea,select').forEach(el => el.disabled = true);
  try { await work(); if ($('status').textContent === 'İşlem sürüyor…') status(); }
  catch (err) { status(err.message, true); }
  finally {
    busy = false;
    document.querySelectorAll('button,input,textarea,select').forEach(el => el.disabled = false);
    $('enter').disabled = !challenge;
  }
}
function review(title, summary, action, work) {
  $('title').textContent = title;
  $('company').textContent = $('newOffice').hidden ? $('office').selectedOptions[0]?.textContent || '' : '';
  $('preview').textContent = summary;
  $('confirm').textContent = action;
  task = work;
  $('review').showModal();
  $('back').focus();
}
$('back').onclick = () => $('review').close();
$('confirm').onclick = () => {
  $('review').close();
  const work = task;
  task = null;
  if (work) run(work);
};

async function offices(id = '') {
  const list = await request('offices');
  if (!token || !Array.isArray(list)) throw Error('İşletme listesi alınamadı.');
  $('office').replaceChildren(new Option('İşletme seçin', ''),
    ...list.map(o => new Option(o.name + ' · ' + o.businessCode, o.id)));
  $('office').value = id;
  clearOffice();
  $('workspace').hidden = !id;
  if (id) await pending();
}
async function openPanel() {
  const session = token;
  try {
    await offices();
    if (token !== session) return;
    $('retryOffices').hidden = true;
    $('panel').querySelector('section').hidden = false;
  } catch (err) {
    if (!token || token !== session) throw err;
    $('panel').querySelector('section').hidden = true;
    $('retryOffices').hidden = false;
    status('Giriş başarılı. ' + err.message, true);
  }
  $('login').hidden = true;
  $('panel').hidden = $('logout').hidden = false;
}
$('retryOffices').onclick = () => run(openPanel);
$('signin').onsubmit = event => {
  event.preventDefault();
  run(async () => {
    if (!challenge) throw Error('Tarayıcı doğrulamasını bekleyin.');
    const password = $('password').value, code = $('otp').value;
    $('password').value = $('otp').value = '';
    let data;
    try { data = await request('login', { email:$('account').value.trim(), password, code, challenge }); }
    finally { resetProof(); }
    if (!data?.token) throw Error('Giriş doğrulanamadı. Yeni kodla tekrar deneyin.');
    token = data.token;
    expiry = setTimeout(() => {logout(); status('Oturum sona erdi.');}, 15*60*1000);
    await openPanel();
  });
};
$('office').onchange = () => run(async () => {
  clearOffice();
  $('newOffice').hidden = true;
  $('workspace').hidden = !$('office').value;
  if ($('office').value) await pending();
});
$('create').onclick = () => {
  $('newOffice').hidden = !$('newOffice').hidden;
  $('workspace').hidden = !$('newOffice').hidden || !$('office').value;
  if (!$('newOffice').hidden) $('officeName').focus();
};
$('newOffice').onsubmit = event => {
  event.preventDefault();
  const office = {name:$('officeName').value.trim(), latitude:Number($('lat').value.replace(',','.')),
    longitude:Number($('lon').value.replace(',','.')), radiusInMeters:Number($('radius').value)};
  if (!office.name || !$('lat').value.trim() || !$('lon').value.trim() ||
      !(Math.abs(office.latitude)<=90 && Math.abs(office.longitude)<=180))
    return status('İşletme adını ve koordinatları kontrol edin.', true);
  review('İşletmeyi oluştur', office.name + '\n' + office.latitude + ', ' + office.longitude +
    '\nMesai alanı: ' + office.radiusInMeters + ' m', 'Oluştur', async () => {
    const created = await request('offices',office);
    $('newOffice').hidden = true;
    $('newOffice').reset();
    await offices(created.id);
    status('İşletme oluşturuldu.');
  });
};

function element(type, text, cls = '') {
  const node = document.createElement(type);
  node.textContent = text;
  node.className = cls;
  return node;
}
async function pending() {
  const id = $('office').value;
  $('pending').replaceChildren();
  $('count').textContent = '';
  const list = await request('pending/' + id);
  if (id !== $('office').value) return;
  $('count').textContent = list.length;
  if (!list.length) $('pending').append(element('p','Bekleyen davet yok.'));
  for (const item of list) {
    const card = element('div', item.email, 'entry');
    const row = element('div', '', 'row');
    row.append(element('span', roleTitle(item.role), 'grow'));
    for (const cancel of [false,true]) {
      const label = cancel ? 'İptal et' : 'Yeniden gönder';
      const btn = element('button',label,cancel?'link danger':'link');
      btn.onclick = () => review(label, item.email + '\n' + roleTitle(item.role) +
        '\nÖnceki bağlantı geçersiz olacak.', label, async () => {
          try { await request(cancel?'cancel':'send', {...item,businessId:id,resend:true}); }
          finally { if (token) await pending(); }
          status(cancel?'Davet iptal edildi.':'Yeni bağlantı gönderildi.');
        });
      row.append(btn);
    }
    card.append(row);
    $('pending').append(card);
  }
}
$('refresh').onclick = () => run(pending);
$('file').onchange = () => run(async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  $('addresses').value = '';
  if (file.size > 1024*1024) throw Error('Dosya en fazla 1 MB olabilir.');
  if (/\.xlsx$/i.test(file.name)) {
    const {readSheet} = await import('./sheet.js');
    const rows = await readSheet(file,1).catch(() => {throw Error('Excel dosyası okunamadı.');});
    $('addresses').value = rows.map(row => row.join('\t')).join('\n');
  } else $('addresses').value = await file.text();
  inviteRows($('addresses').value,$('role').value);
  status('Liste okundu. Henüz davet gönderilmedi.');
});
$('invite').onsubmit = event => {
  event.preventDefault();
  const businessId = $('office').value;
  if (!businessId || busy) return;
  let rows;
  try { rows = inviteRows($('addresses').value, $('role').value); }
  catch(err) { return status(err.message,true); }
  review('Davetleri onayla',rows.map(r => r.email+' · '+roleTitle(r.role)).join('\n'),
    rows.length + ' davet gönder',async () => {
      $('results').replaceChildren();
      let sent = 0;
      try {
        for (const row of rows) {
          status((sent+1)+' / '+rows.length+' işleniyor…');
          await request('send',{...row,businessId});
          sent++;
          $('results').append(element('div','Gönderildi · '+row.email));
          $('addresses').value = rows.slice(sent).map(r => r.email+'\t'+roleTitle(r.role)).join('\n');
        }
        $('invite').reset();
        status(sent+' davet gönderildi.');
      } finally { if (token) await pending(); }
    });
};
