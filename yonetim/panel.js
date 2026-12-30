import { inviteRows, roleTitle } from './rows.js';

const $ = id => document.getElementById(id);
const base = 'https://worklavaapi-eug5f9cugpepakgv.swedencentral-01.azurewebsites.net/api/invitations/web/';
let token = '', busy = false, expiry, task;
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
  clearOffice();
  $('newOffice').reset();
  $('signin').reset();
  $('panel').hidden = $('logout').hidden = $('workspace').hidden = $('newOffice').hidden = true;
  $('login').hidden = false;
  status();
}
$('logout').onclick = logout;
window.addEventListener('pagehide', logout);

async function request(path, body) {
  if (path !== 'login' && !token) throw Error('Tekrar giriş yapın.');
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(base + path, { headers, method:body ? 'POST' : 'GET',
      credentials:'omit', cache:'no-store', redirect:'error', body:JSON.stringify(body),
      signal:AbortSignal.timeout(30000) });
  } catch {
    throw Error('Sunucu yanıt vermedi. Tekrar göndermeden önce listeyi yenileyin.');
  }
  if (res.status === 401 || res.status === 403) {
    logout();
    throw Error(path === 'login' ? 'GodMode hesabınızı ve şifrenizi kontrol edin.' : 'Oturum sona erdi. Tekrar giriş yapın.');
  }
  if (res.status === 429) {
    const seconds = Number(res.headers.get('Retry-After')) || 60;
    throw Error('İstek sınırına ulaşıldı. ' + Math.ceil(seconds / 60) + ' dakika sonra tekrar deneyin.');
  }
  if (res.status === 204) return;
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
  $('office').replaceChildren(new Option('İşletme seçin', ''),
    ...list.map(o => new Option(o.name + ' · ' + o.businessCode, o.id)));
  $('office').value = id;
  clearOffice();
  $('workspace').hidden = !id;
  if (id) await pending();
}
$('signin').onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const password = $('password').value;
    $('password').value = '';
    const data = await request('login', { email:$('account').value.trim(), password });
    token = data.token;
    expiry = setTimeout(() => {logout(); status('Oturum sona erdi.');}, 15*60*1000);
    try { await offices(); } catch(err) {logout(); throw err;}
    $('login').hidden = true;
    $('panel').hidden = $('logout').hidden = false;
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
