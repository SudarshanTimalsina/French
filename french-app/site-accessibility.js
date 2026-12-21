(() => {
  const link=document.querySelector('.site-skip');
  if(!link) return;
  link.addEventListener('click',event=>{
    const target=document.getElementById(link.hash.slice(1));
    if(!target)return;
    // Do not erase the question or lesson identifier already in the URL.
    event.preventDefault();
    target.focus();
    target.scrollIntoView({block:'start'});
  });
})();
