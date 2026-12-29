// One validated, account-scoped preference; no anonymous or shared theme storage.
export const THEME_KEY='french-theme-v1';
export const DEFAULT_THEME='original';
export const THEMES=Object.freeze([
  {id:'original',name:'Original',description:'Classic blue & white',colors:['#ffffff','#f5f7ff','#2f5bff','#e8eeff']},
  {id:'graphite',name:'Graphite',description:'Clean, neutral & familiar',colors:['#f3f3f3','#ffffff','#363636','#e6e6e6']},
  {id:'midnight',name:'Pure dark',description:'True black & charcoal',colors:['#101010','#1c1c1c','#555555','#ededed']},
  {id:'ocean',name:'Ocean',description:'Cool blue & slate',colors:['#edf3fb','#ffffff','#23579c','#dfeafb']},
  {id:'lavender',name:'Lavender',description:'Soft violet & plum',colors:['#f6f2fb','#ffffff','#694398','#ece3f7']},
  {id:'spring',name:'Spring',description:'Sage & blossom',colors:['#f1f6ef','#ffffff','#426b4b','#e3eddf']},
  {id:'summer',name:'Summer',description:'Teal & coastal sand',colors:['#f3f7f5','#fffefa','#176b70','#dceee9']},
  {id:'autumn',name:'Autumn',description:'Maple & warm amber',colors:['#f8f1e8','#fffdf9','#95421e','#f3e3d0']},
  {id:'winter',name:'Winter',description:'Frost & icy blue',colors:['#f0f5f8','#ffffff','#365979','#e0ecf4']},
  {id:'holiday',name:'Holiday',description:'Cranberry & evergreen',colors:['#f9f5f1','#fffdfb','#8a253d','#f4e4e7']},
  {id:'seasonal',name:'Automatic seasons',description:'Changes with the calendar',colors:['#e3eddf','#dceee9','#f3e3d0','#e0ecf4']}
]);
export const isThemeId=id=>THEMES.some(t=>t.id===id);
export function readTheme(raw){
  try{
    const value=JSON.parse(raw);
    if(value && isThemeId(value.id) && Number.isSafeInteger(value.updatedAt) && value.updatedAt>=0)
      return {id:value.id,updatedAt:value.updatedAt};
  }catch{}
  return {id:DEFAULT_THEME,updatedAt:0};
}
export function resolvedTheme(id,now=new Date()){
  if(id!=='seasonal')return isThemeId(id)?id:DEFAULT_THEME;
  const m=now.getMonth();
  return m===11?'holiday':m<2?'winter':m<5?'spring':m<8?'summer':m<11?'autumn':'winter';
}
export function applyTheme(storage,doc=document){
  const pref=readTheme(storage.getItem(THEME_KEY));
  doc.documentElement.dataset.uiTheme=resolvedTheme(pref.id);
  doc.documentElement.dataset.uiThemePreference=pref.id;
  return pref;
}
export function chooseTheme(storage,id,now=Date.now()){
  if(!isThemeId(id))throw new TypeError('Invalid theme');
  const old=readTheme(storage.getItem(THEME_KEY));
  if(old.id===id)return old;
  const pref={id,updatedAt:Math.max(now,old.updatedAt+1)};
  storage.setItem(THEME_KEY,JSON.stringify(pref));
  return pref;
}
export function renderThemePicker({store,document:doc=document}){
  const section=doc.createElement('section');section.className='account-theme-section';
  const header=doc.createElement('h3');header.textContent='Appearance';
  const description=doc.createElement('p');description.className='account-sync-description';description.textContent='Choose a colour theme for all your practice pages.';
  const label=doc.createElement('label');label.className='theme-label';label.textContent='Theme';
  const select=doc.createElement('select');select.id='site-theme-select';label.htmlFor=select.id;select.className='theme-select';
  for(const t of THEMES){const option=doc.createElement('option');option.value=t.id;option.textContent=t.name;select.append(option);}
  const preview=doc.createElement('div');preview.className='theme-preview';
  const swatches=doc.createElement('div');swatches.className='theme-swatches';swatches.setAttribute('aria-hidden','true');
  const caption=doc.createElement('span');caption.className='theme-caption';preview.append(swatches,caption);
  const status=doc.createElement('p');status.className='theme-status';status.setAttribute('aria-live','polite');status.textContent='Saved with your account.';
  function paint(){
    const pref=applyTheme(store.local,doc), resolved=THEMES.find(t=>t.id===resolvedTheme(pref.id));
    select.value=pref.id;
    swatches.replaceChildren(...resolved.colors.map(color=>{const dot=doc.createElement('span');dot.style.backgroundColor=color;return dot;}));
    caption.textContent=pref.id==='seasonal'?'Currently '+resolved.name:resolved.description;
  }
  select.addEventListener('change',async()=>{
    try{
      chooseTheme(store.local,select.value);paint();status.textContent='Saving theme…';
      const selected=select.value;
      const saved=await store.flush();
      if(select.value===selected)status.textContent=saved?'Theme saved to your account.':'Theme saved on this device; sync will retry when online.';
    }catch{paint();status.textContent='Could not save your theme. Please try again.';}
  });
  doc.addEventListener('french-theme-restored',paint);
  section.append(header,description,label,select,preview,status);
  paint();
  return section;
}
