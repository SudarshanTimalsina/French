import { exportProgress } from './progress-store.mjs';
const status=document.getElementById('export-status');
const button=document.getElementById('save-progress');
try{
  const backup=exportProgress(localStorage);
  const count=Object.keys(backup.sections).length;
  status.textContent=count?'Found progress in '+count+' study sections.':'No progress found in this browser on this site.';
  if(count){
    button.disabled=false;
    button.onclick=()=>{
      const url=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='French-Practice-progress.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      status.textContent='Backup ready. On the new site, select “Import progress backup” from your account.';
    };
  }
}catch{status.textContent='This browser blocked access to local progress.';}
