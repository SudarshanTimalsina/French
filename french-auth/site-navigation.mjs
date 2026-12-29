const sidebar=document.getElementById('site-sidebar');
const toggle=document.querySelector('.site-nav-toggle');
const close=sidebar?.querySelector('.site-nav-close');
if(sidebar&&toggle&&close){
  const root=document.documentElement;
  const setOpen=(open,focus=false)=>{
    root.toggleAttribute('data-site-nav-open',open);
    sidebar.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-label',open?'Collapse site navigation':'Expand site navigation');
    if(!open&&focus)toggle.focus({preventScroll:true});
  };
  if(window.top!==window){
    setOpen(false);
    const header=toggle.closest('.site-nav-generated');
    if(header)header.hidden=true;
    else toggle.hidden=true;
  }else{
    root.setAttribute('data-site-nav-ready','');
    setOpen(!sidebar.hidden);
    toggle.addEventListener('click',()=>setOpen(sidebar.hidden));
    close.addEventListener('click',()=>setOpen(false,true));
    sidebar.addEventListener('keydown',event=>{
      if(event.key==='Escape'){
        event.preventDefault();
        setOpen(false,true);
      }
    });
  }
}
