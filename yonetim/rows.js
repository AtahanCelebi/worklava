export function inviteRows(text, defaultRole) {
  const seen = new Set();
  const items = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    if (!raw.trim()) continue;
    const parts = raw.split(/[\t,;]/).map(x => x.trim().replace(/^"([^"]*)"$/, '$1').trim());
    const email = parts[0].toLowerCase();
    if (index === 0 && /^(email|e-posta|e-mail)$/.test(email)) continue;
    if (parts.length > 2 || email.length > 254 || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email))
      throw Error((index+1) + '. satırdaki e-posta veya sütun sayısı hatalı.');
    const value = (parts[1] || '').toLocaleLowerCase('tr-TR');
    const role = !value ? Number(defaultRole) : /^(admin|admın|yönetici|işletme yöneticisi)$/.test(value) ? 2 :
      /^(employee|çalışan)$/.test(value) ? 0 : -1;
    if (![0,2].includes(role)) throw Error((index+1) + '. satırdaki yetki geçersiz.');
    if (seen.has(email)) throw Error('Yinelenen adres: ' + email);
    seen.add(email);
    items.push({ email, role });
  }
  if (!items.length || items.length > 40) throw Error('1 ile 40 arasında adres girin.');
  return items;
}
export const roleTitle = role => role === 2 ? 'İşletme yöneticisi' : 'Çalışan';
