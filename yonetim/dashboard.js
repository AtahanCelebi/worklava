const $ = id => document.getElementById(id);
const roles = ['Çalışan','Müdür','İşletme yöneticisi'];
const fold = s => String(s ?? '').toLocaleLowerCase('tr-TR').replaceAll('ı','i');
const icons = [
  'M4 21V3h11v18M15 9h5v12M2 21h20M8 7h3M8 11h3M8 15h3',
  'M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a4 4 0 0 1 0 7M18 14q4 1 4 7',
  'M2 5h20v14H2zM2 6l10 7 10-7',
  'M14 21a6 6 0 0 0-12 0M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M18 6v8M18 18v1'
];
function icon(d) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',d);
  svg.append(path);
  return svg;
}
export function dashboard({request,run,element,review,status,clearOffice,pending,loggedIn}) {
  let offices=[],staff=[],waiting={},lookup=new Map(),view='companies',page=0,selected,logo,hasLogo=false;
  const officeName = id => lookup.get(id)?.name || 'Atanmamış';
  const title = id => lookup.has(id) ? officeName(id)+' · '+lookup.get(id).businessCode : 'Atanmamış';
  const action = (label,fn,cls='link') => {
    const b=element('button',label,cls);
    b.onclick=()=>{if(loggedIn()) fn();};
    return b;
  };
  function resetLogo() {
    logo=null;hasLogo=false;
    $('logoPreview').removeAttribute('src');
    $('logoFile').value=$('logoInfo').textContent='';
    $('logoPreview').hidden=$('logoDelete').hidden=$('logoSave').hidden=true;
  }
  function clear() {
    offices=[];staff=[];waiting={};lookup.clear();selected=null;
    resetLogo();
    for(const id of ['records','metrics','destination','person','range','filter','stamp']) $(id).replaceChildren();
    $('search').value='';
    $('editor').hidden=true;
    $('board').hidden=true;
  }
  function metrics() {
    const data=[
      ['İşletme',offices.length,'companies',''],
      ['Aktif personel',staff.length,'people',''],
      ['Bekleyen davet',offices.reduce((n,o)=>n+(waiting[o.id]||0),0),'companies','waiting'],
      ['Atanmamış personel',staff.filter(p=>!p.businessId).length,'people','none']
    ];
    $('metrics').replaceChildren(...data.map(([name,n,tab,filter],i)=>{
      const b=action('',()=>show(tab,filter),'metric');
      b.append(icon(icons[i]),element('span',name),element('strong',n.toLocaleString('tr-TR')));
      return b;
    }));
    $('stamp').textContent='Son güncelleme · '+new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
  }
  function render() {
    const people=view==='people', filter=$('filter').value, query=fold($('search').value.trim());
    const list=(people?staff:offices).filter(r=>{
      if(people){
        if(filter==='none'?r.businessId:filter && filter!==r.businessId) return false;
        return fold([r.name,r.email,title(r.businessId),roles[r.role]].join(' ')).includes(query);
      }
      if(filter==='waiting'&&!waiting[r.id] || filter==='missing'&&r.managers) return false;
      return fold(r.name+' '+r.businessCode).includes(query);
    });
    page=Math.max(0,Math.min(page,Math.ceil(list.length/10)-1));
    const start=page*10;
    $('listTitle').textContent=(people?'Personel':'İşletmeler')+' ('+list.length+')';
    const rows=$('records');
    rows.className=people?'people':'companies';
    const head=element('div','','record labels');
    for(const t of people?['Ad ve e-posta','İşletme','Yetki','İşlem']:['İşletme ve kod','Personel','Yönetici','Davet','İşlemler'])
      head.append(element('span',t));
    rows.replaceChildren(head);
    if(!list.length) rows.append(element('p',query||filter?'Eşleşen kayıt yok.':'Henüz kayıt yok.','empty'));
    for(const r of list.slice(start,start+10)){
      const line=element('div','','record'), info=element('div','','info');
      const avatar=element('span',(r.name||'?').trim().slice(0,2).toLocaleUpperCase('tr-TR'),'avatar');
      const text=element('div');
      text.append(element('strong',r.name||'İsimsiz'),element('span',people?r.email||'':r.businessCode+' · '+r.radiusInMeters+' m'));
      info.append(avatar,text);
      line.append(info);
      if(people){
        line.append(element('span',officeName(r.businessId),r.businessId?'':'warn'),
          element('span',roles[r.role]||'Diğer','badge'),action(r.businessId?'Düzenle':'İşletmeye ata',()=>edit(r)));
      }else{
        const buttons=element('div','','actions');
        buttons.append(action('Davet et',()=>selectOffice('invitations',r.id)),action('Logo',()=>selectOffice('logos',r.id)));
        line.append(action(r.total+' kişi',()=>show('people',r.id)),
          element('span',r.managers?r.managers+' yönetici':'Yönetici yok',r.managers?'good':'warn'),
          action(waiting[r.id]?waiting[r.id]+' bekliyor':'Davet yok',()=>selectOffice('invitations',r.id)),buttons);
      }
      rows.append(line);
    }
    $('range').textContent=list.length?(start+1)+'–'+Math.min(start+10,list.length)+' / '+list.length:'';
    $('prev').hidden=!page;
    $('next').hidden=start+10>=list.length;
  }
  function show(tab,filter='') {
    const isList=['companies','people'].includes(tab), people=tab==='people';
    view=tab;page=0;status();selected=null;
    $('board').hidden=false;
    $('directory').hidden=!isList;
    $('editor').hidden=true;
    $('officeArea').hidden=isList;
    $('branding').hidden=$('workspace').hidden=true;
    $('newOffice').hidden=tab!=='create';
    $('picker').hidden=tab==='create';
    $('newOffice').reset();
    $('office').value='';
    clearOffice();resetLogo();
    for(const id of ['companies','people','invitations','logos']) $(id).setAttribute('aria-pressed',String(id===tab));
    if(tab==='create') $('officeName').focus();
    if(!isList)return;
    $('search').value='';
    $('search').placeholder=people?'Ad, e-posta veya yetki ara':'İşletme adı veya kodu ara';
    $('filter').replaceChildren(new Option(people?'Tüm işletmeler':'Tüm durumlar',''),
      ...(people?[new Option('Atanmamış','none'),...offices.map(o=>new Option(title(o.id),o.id))]:
        [new Option('Davet bekleyen','waiting'),new Option('Yöneticisi olmayan','missing')]));
    $('filter').value=filter;
    render();
  }
  async function load(id='') {
    const data=await request('dashboard');
    if(!loggedIn()||!Array.isArray(data?.offices)||!Array.isArray(data.staff))throw Error('İşletme listesi alınamadı.');
    offices=data.offices;staff=data.staff;waiting=data.waiting;
    lookup=new Map(offices.map(o=>[o.id,{...o,total:0,managers:0}]));
    for(const p of staff){
      const o=lookup.get(p.businessId);
      if(o){o.total++;if([1,2].includes(p.role))o.managers++;}
    }
    offices=[...lookup.values()];
    $('office').replaceChildren(new Option('İşletme seçin',''),...offices.map(o=>new Option(title(o.id),o.id)));
    metrics();
    show(id?'invitations':'companies');
    if(id){$('office').value=id;await pick();}
  }
  function updatePending(id,count) {waiting[id]=count;metrics();}
  function edit(row) {
    selected=row;
    $('directory').hidden=true;$('editor').hidden=false;
    $('person').textContent=row.name+' · '+(row.email||'')+' · '+title(row.businessId);
    $('destination').replaceChildren(new Option('İşletme seçin',''),...offices.map(o=>new Option(title(o.id),o.id)));
    $('destination').value=row.businessId||'';
    $('permission').value=String(row.role);
  }
  $('destination').onchange=()=>{
    // A transfer should not silently carry administrative rights into another business.
    $('permission').value=$('destination').value===selected?.businessId?String(selected.role):'0';
  };
  $('dismiss').onclick=()=>{$('editor').hidden=true;$('directory').hidden=false;selected=null;};
  $('change').onsubmit=e=>{
    e.preventDefault();
    const p=selected, businessId=$('destination').value, role=Number($('permission').value);
    if(!p || !lookup.has(businessId))return;
    if(p.businessId===businessId && role===p.role)return status('Değişiklik yapılmadı.');
    const summary=[p.name+' · '+(p.email||''),title(p.businessId)+' → '+title(businessId),
      roles[p.role]+' → '+roles[role],'Mevcut oturumlar kapatılacak.'].join('\n');
    review('Personel değişikliğini onayla',summary,'Kaydet',async()=>{
      await request('staff',{userId:p.id,previousBusinessId:p.businessId??null,previousRole:p.role,businessId,role});
      p.businessId=businessId;p.role=role;
      $('dismiss').onclick();
      try {await load();show('people',businessId);status('Personel güncellendi.');}
      catch {status('Değişiklik kaydedildi. Güncel liste için paneli yenileyin.',true);}
    });
  };
  function preview(image) {
    $('logoPreview').hidden=!image;
    if(image) $('logoPreview').src='data:image/png;base64,'+image;
    else $('logoPreview').removeAttribute('src');
  }
  async function pick(){
    const id=$('office').value;
    clearOffice();resetLogo();
    $('workspace').hidden=view!=='invitations'||!id;
    $('branding').hidden=true;
    if(!id)return;
    if(view==='logos'){
      const data=await request('logo/'+id);
      if(!loggedIn()||$('office').value!==id)return;
      $('branding').hidden=false;
      hasLogo=!!data.image;
      $('logoDelete').hidden=!hasLogo;
      preview(data.image);
      $('logoInfo').textContent=(hasLogo?'Mevcut logo. ':'Henüz logo yok. ')+'PNG, JPEG veya WebP · En fazla 5 MB';
    }else await pending();
  }
  function selectOffice(tab,id) {
    show(tab);$('office').value=id;run(pick);
  }
  $('logoFile').onchange=()=>run(async()=>{
    const file=$('logoFile').files[0];
    if(!file)return;
    logo=null;$('logoSave').hidden=true;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)
      throw Error('5 MB veya daha küçük bir PNG, JPEG ya da WebP seçin.');
    const img=await createImageBitmap(file).catch(()=>null);
    if(!img)throw Error('Görsel okunamadı.');
    const size=Math.min(1,512/Math.max(img.width,img.height)), canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(size*img.width));canvas.height=Math.max(1,Math.round(size*img.height));
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
    if(!loggedIn())return;
    logo=canvas.toDataURL('image/png').split(',')[1];
    preview(logo);$('logoSave').hidden=false;
    $('logoInfo').textContent='Yeni logo önizlemesi · '+canvas.width+' × '+canvas.height+' px';
  });
  for(const [button,remove] of [['logoSave',false],['logoDelete',true]]) $(button).onclick=()=>{
    const id=$('office').value;
    if(!id||(!remove&&!logo))return;
    review(remove?'Logoyu kaldır':'Logoyu kaydet',remove?'Mevcut logo kaldırılacak.':hasLogo?'Mevcut logo değiştirilecek.':'Yeni logo eklenecek.',
      remove?'Kaldır':'Kaydet',async()=>{
        await request('logo/'+id,remove?{operation:'remove'}:{operation:'save',image:logo});
        await pick();status(remove?'Logo kaldırıldı.':'Logo kaydedildi.');
      });
  };
  for(const id of ['companies','people','invitations','logos','create']) $(id).onclick=()=>show(id);
  $('office').onchange=()=>run(pick);
  $('compose').onclick=()=>show('invitations');
  $('reload').onclick=()=>run(()=>load());
  $('prev').onclick=()=>{page--;render();};
  $('next').onclick=()=>{page++;render();};
  $('search').oninput=$('filter').onchange=()=>{page=0;render();};
  return {load,clear,updatePending};
}
