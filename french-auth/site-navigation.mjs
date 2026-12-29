const sidebar=document.getElementById('site-sidebar');
const toggle=document.querySelector('.site-nav-toggle');
const close=sidebar?.querySelector('.site-nav-close');
const quick=document.querySelector('.site-top-nav');
if(sidebar&&toggle&&close){
  const root=document.documentElement;
  const groups=[...(quick?.querySelectorAll('details')||[])];
  const closeDropdowns=(except=null)=>groups.forEach(g=>{if(g!==except)g.open=false;});
  const setOpen=(open,focus=false)=>{
    root.toggleAttribute('data-site-nav-open',open);
    sidebar.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-label',open?'Collapse site navigation':'Expand site navigation');
    toggle.querySelector('.site-chevron').textContent=open?'‹':'›';
    closeDropdowns();
    if(focus)(open?close:toggle).focus({preventScroll:true});
  };
  if(window.top!==window){
    setOpen(false);
    const header=toggle.closest('.site-nav-generated');
    if(header)header.hidden=true;
    else{toggle.hidden=true;if(quick)quick.hidden=true;}
  }else{
    root.setAttribute('data-site-nav-ready','');
    setOpen(!sidebar.hidden);
    toggle.addEventListener('click',()=>setOpen(sidebar.hidden,true));
    close.addEventListener('click',()=>setOpen(false,true));
    groups.forEach(g=>{
      g.addEventListener('toggle',()=>{if(g.open)closeDropdowns(g);});
      g.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&g.open){
          event.stopPropagation();event.preventDefault();g.open=false;g.querySelector('summary').focus();
        }
      });
    });
    document.addEventListener('pointerdown',event=>{
      if(quick&&!quick.contains(event.target))closeDropdowns();
    });
    sidebar.addEventListener('keydown',event=>{
      if(event.key==='Escape'){
        event.preventDefault();
        setOpen(false,true);
      }
    });
  }
}
