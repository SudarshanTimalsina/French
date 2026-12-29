(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const mode = document.body.dataset.expression;
  const bank = window.TcfBank || {};
  const worked = window.TcfWorked || {};
  const speaking = mode === "speaking";
  const key = "french-tcf-" + mode + "-v1";
  const stages = speaking ? [
    ["Guided interview · 2 minutes · no preparation",0,120],
    ["Ask questions in a role-play · 2 minutes to prepare, 3 minutes 30 seconds to speak",120,210],
    ["Give and justify your opinion · 4 minutes 30 seconds · no preparation",0,270]
  ] : [
    ["Write a message for a specific recipient",60,120],
    ["Describe an experience and give your comments",120,150],
    ["Compare the two viewpoints, then explain and justify your opinion",120,180]
  ];
  let task = 1, current, media, waiting = false, leaving = false, objectUrl, recordingId, dbPromise, timerId, timerEnd, phase, remaining;
  // Store text-only practice snapshots independently from mutable drafts.
  const countWords = value => (value.match(/[\p{L}\p{N}]+(?:[’'\-][\p{L}\p{N}]+)*/gu)||[]).length;
  const fullPrompt = item => [item.prompt,...(item.documents||[]).map(d=>[d.title,d.text||d].filter(Boolean).join("\n"))].join("\n\n");
  function capture(item, extra, options) {
    try {
      return window.frenchStudyHistory?.record(mode,{title:item.title,mode:"practice",task:item.task||task,promptId:item.id,prompt:fullPrompt(item),...extra},options)||null;
    } catch { return null; }
  }
  const reviewLink=document.createElement("a");
  reviewLink.href="Review.html#"+mode;reviewLink.className="site-cta secondary";
  reviewLink.textContent=speaking?"Speaking history":"Writing portfolio";
  $("complete").parentElement.append(reviewLink);
  let timerUsed=false;
  let state = read();
  const used = {};
  let listMode = "all";
  const guides=speaking?[
    ["Answer the question directly first. Then add one detail, a reason, or a concrete example.","Practise answering aloud without preparing a script.","French starter: En ce moment, je… Ce que j’apprécie surtout, c’est…"],
    ["Briefly explain why you’re asking, then ask about details that affect your decision.","Listen to each reply before following up. Finish by confirming one detail or saying what you’ll do.","French starter: Si j’ai bien compris… Et dans ce cas, est-ce que… ?"],
    ["State your position, develop two reasons, and support at least one with a concrete example.","Acknowledge a reasonable objection, then explain why your conclusion still follows.","French starter: À mon avis… Cela dit… C’est pour cette raison que…"]
  ]:[
    ["Before drafting, identify who you’re writing to and underline each thing the prompt asks for.","Use a greeting and closing that fit the relationship. Re-read to check you covered every requested detail.","French starter: Je t’écris pour… / Je me permets de vous écrire au sujet de…"],
    ["Give the audience enough context: who, where, and when. Then tell what happened in a useful order.","Explain what you thought or learned, with a concrete example instead of only saying it was good or bad.","French starter: Au début… Ce qui m’a le plus marqué, c’est…"],
    ["In the first part, name the common issue and contrast the two documents in your own words.","In the second part, take a clear position. Give reasons and a concrete example without copying the documents.","French starter: Le premier document insiste sur…, tandis que le second met en avant…"]
  ];
  function read() {
    try { const value = JSON.parse(localStorage.getItem(key)); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; } catch { return {}; }
  }
  function message(value) { $("exercise-status").textContent = value; }
  function save(question, patch) {
    const newer = read();
    state = {...newer,[question]:{...state[question],...newer[question],...patch}};
    try { localStorage.setItem(key,JSON.stringify(state)); return true; } catch { return false; }
  }
  const setText = (tag, value) => { const node = document.createElement(tag); node.textContent = value; return node; };
  const normalize = s => s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
  function renderList() {
    const q = normalize($("question-search").value.trim());
    const source = bank[task] || [];
    let found = 0;
    const frag = document.createDocumentFragment();
    source.forEach((item,i) => {
      if (listMode==="worked"&&!worked[item.id]) return;
      if (q && !normalize([item.title,item.prompt,...(item.documents||[]).map(d=>d.text||d)].join(" ")).includes(q)) return;
      found++;
      const li = document.createElement("li"), button = setText("button",item.title);
      button.lang = "fr";
      button.type = "button";
      if(worked[item.id]){const badge=setText("span","Sample answer available");badge.lang="en";button.append(badge);}
      const saved = state[item.id];
      if (saved?.done || saved?.draft?.trim()) {
        const label = setText("span",saved.done ? "Practised" : "Draft saved"); label.lang = "en"; button.append(label);
      }
      button.addEventListener("click",() => open(item,i));
      li.append(button); frag.append(li);
    });
    $("questions").replaceChildren(frag);
    $("list-count").textContent = !found && q ? "No questions match your search. Try a different word." : found + (listMode==="worked" ? (found===1?" worked sample":" worked samples") : (found===1?" question":" questions"));
  }
  function busy() {
    return waiting || Boolean(media);
  }
  function locked() {
    if (!busy()) return false;
    message("Stop the recording before changing questions.");
    return true;
  }
  function select(next, fromUrl = false) {
    if (locked()) return;
    task = next;
    current = null;
    if (speaking) { resetTimer(); showAudio(null); }
    $("workspace").hidden = true;
    $("question-search").value = "";
    $("task-guide-content").replaceChildren(...guides[task-1].map(step=>setText("p",step)));
    $("worked").disabled=!(bank[task]||[]).some(p=>worked[p.id]);
    document.querySelectorAll("[data-task]").forEach(b => b.setAttribute("aria-pressed",String(+b.dataset.task === task)));
    const [label,min,max] = stages[task-1];
    const size = (bank[task] || []).length;
    $("task-description").textContent = label + (speaking ? "" : " · " + min + "–" + max + " words") + " · " + size + " original prompts";
    $("random").disabled = !size;
    if (!fromUrl) history.replaceState(null,"",location.pathname+location.search+"#task-"+task);
    if (!$("bank-list").hidden) renderList();
  }
  function open(item,i,fromUrl = false) {
    if (locked()) return;
    current = item;
    (used[task] ||= new Set()).add(item.id);
    $("workspace").hidden = false;
    $("prompt-number").textContent = "Task " + task + " · Question " + (i+1);
    $("prompt-title").textContent = item.title;
    $("prompt").textContent = item.prompt;
    const docs = $("prompt-extra"); docs.replaceChildren();
    for (const [j,value] of (item.documents||[]).entries()) {
      const block = document.createElement("article"); block.className = "expr-document";
      block.append(setText("strong",value.title||("Document "+(j+1))),setText("p",value.text||value)); docs.append(block);
    }
    const spans = item.sections || [];
    if (spans.length) {
      const guide=setText("p",spans.map(x=>x.title+" : "+x.minWords+"–"+x.maxWords+" mots").join(" · "));
      guide.className="expr-meta"; docs.append(guide);
    }
    const answerBox=$("worked-response"), sample=worked[item.id];
    answerBox.replaceChildren();
    if(sample){
      const example=document.createElement("details");example.className="expr-worked";
      const model=setText("p",sample.response);model.lang="fr";model.className="expr-model";
      const tip=setText("p",sample.tip);tip.className="expr-meta";
      example.append(setText("summary","Show worked sample"),setText("p",speaking?"A sample response, not an official script or a timing target. Try the question yourself first.":"A sample response, not an official answer. Write your own version first."),model,setText("strong","What to notice"),tip);
      answerBox.append(example);
    }
    $("complete").textContent = speaking ? (state[item.id]?.done ? "Save another practice attempt" : "Mark as practised") : (state[item.id]?.done ? "Save revision to portfolio" : "Save response to portfolio");
    $("complete").disabled = false;
    message("");
    if (speaking) {
      resetTimer(); showAudio(null);
      $("record").disabled = !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder !== "function" || !window.indexedDB;
      if ($("record").disabled) message("Recording isn’t available in this browser. You can still practise with the timer.");
      if (window.indexedDB) queryDB("readonly",s=>s.get(item.id)).then(blob => {
        if (current?.id === item.id && !busy()) showAudio(blob);
      }).catch(() => { if (current?.id === item.id) message("This browser couldn’t open your local recordings."); });
    } else {
      $("answer").value = state[item.id]?.draft || "";
      updateWords();
      if ($("answer").value) message("Saved draft restored.");
    }
    if (!fromUrl) {
      history.replaceState(null,"",location.pathname+location.search+"#"+item.id);
      $("prompt-title").focus();
    }
  }
  document.querySelectorAll("[data-task]").forEach(b => b.addEventListener("click",() => select(+b.dataset.task)));
  function showList(view){
    const list=$("bank-list");list.hidden=!list.hidden&&listMode===view;listMode=view;
    $("browse").setAttribute("aria-expanded",String(!list.hidden&&view==="all"));
    $("worked").setAttribute("aria-expanded",String(!list.hidden&&view==="worked"));
    $("list-heading").textContent=view==="worked"?"Worked samples":"All questions";
    if(!list.hidden){$("question-search").value="";renderList();$("question-search").focus();}
  }
  $("browse").addEventListener("click",()=>showList("all"));
  $("worked").addEventListener("click",()=>showList("worked"));
  $("question-search").addEventListener("input",renderList);
  $("random").addEventListener("click",() => {
    if (locked()) return;
    const list = bank[task] || [];
    let seen = used[task] ||= new Set();
    let available = list.filter(x=>!seen.has(x.id));
    if (!available.length) { seen.clear(); available = list.filter(x=>x.id!==current?.id); }
    if (!available.length) available = list;
    if (available.length) { const p=available[Math.floor(Math.random()*available.length)]; open(p,list.indexOf(p)); }
  });
  $("complete").addEventListener("click",() => {
    if (!current) return;
    if (!speaking && !$("answer").value.trim()) { message("Write a response before marking this question practised."); $("answer").focus(); return; }
    const item=current, answer=speaking?null:$("answer").value;
    const patch=speaking?{done:true}:{done:true,draft:answer};
    const responseSeconds=speaking&&timerUsed&&phase!=="Preparation time"?(phase==="Time’s up"?stages[task-1][2]:Math.max(0,stages[task-1][2]-remaining)):undefined;
    if (save(item.id,patch)) {
      const historyId=capture(item,speaking?{finishReason:"Marked practised",...(responseSeconds!==undefined?{durationSec:responseSeconds}:{})}:{response:answer,wordCount:countWords(answer),finishReason:"Submitted"});
      $("complete").textContent=historyId?(speaking?"Practice saved":"Response saved to portfolio"):(speaking?"Retry saving history":"Retry saving response");
      $("complete").disabled=Boolean(historyId);
      message(historyId?"Practice saved to your review history.":"Practice progress is saved, but your history could not be saved. Please retry.");renderList();
    } else message("This browser couldn’t save your progress.");
  });
  function updateWords() {
    const n=countWords($("answer").value);
    const [,min,max]=stages[task-1];
    $("word-count").textContent=n+(n===1?" word":" words")+" · Target: "+min+"–"+max+(n>max?" · Above target":n>=min?" · Within target":"");
  }
  if (!speaking && window.TcfWritingAccents) $("answer").before(window.TcfWritingAccents.create($("answer")));
  if (!speaking) $("answer").addEventListener("input",() => {
    if (!current) return;
    updateWords();
    $("complete").disabled=false;
    $("complete").textContent=state[current.id]?.done?"Save revision to portfolio":"Save response to portfolio";
    const result = save(current.id,{draft:$("answer").value});
    if (result) { if ($("exercise-status").textContent !== "Draft saved.") message("Draft saved."); }
    else message("This browser couldn’t save your draft. Copy your response before leaving.");
  });
  function database() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve,reject) => {
      const request = indexedDB.open("french-tcf-speaking-local",1);
      request.onupgradeneeded = () => request.result.createObjectStore("recordings");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Storage is busy"));
    }).catch(e => { dbPromise=null; throw e; });
    return dbPromise;
  }
  async function queryDB(mode, fn) {
    const db = await database();
    return new Promise((resolve,reject) => {
      const tr = db.transaction("recordings",mode);
      const request = fn(tr.objectStore("recordings"));
      tr.oncomplete = () => resolve(request.result);
      tr.onerror = tr.onabort = () => reject(tr.error || request.error);
    });
  }
  function showAudio(blob) {
    if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl=null; }
    const audio = $("playback");
    audio.pause(); audio.removeAttribute("src");
    audio.hidden = !blob; $("delete").hidden = !blob;
    if (blob) { objectUrl=URL.createObjectURL(blob); audio.src=objectUrl; }
  }
  function audioControls(recording) {
    $("record").hidden = recording;
    $("stop").hidden = !recording;
    $("delete").disabled = recording;
  }
  function stopTracks(stream) { stream?.getTracks().forEach(track=>track.stop()); }
  async function startRecording() {
    if (!current || busy()) return;
    const item=current,id=item.id;
    if (!$("playback").hidden && !confirm("Replace your current take? It will be kept until the new recording saves.")) return;
    let stream, recorder, chunks=[], failed=false, recordingStarted;
    waiting=true; $("record").disabled=true; $("delete").disabled=true;
    message("Waiting for microphone permission…");
    try {
      await database();
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if (leaving || current?.id !== id) return;
      $("playback").pause();
      const preferred = ["audio/mp4","audio/webm;codecs=opus","audio/webm"].find(x=>MediaRecorder.isTypeSupported?.(x));
      try { recorder = preferred ? new MediaRecorder(stream,{mimeType:preferred}) : new MediaRecorder(stream); }
      catch { recorder = new MediaRecorder(stream); }
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = () => {
        failed=true; stopTracks(stream); media=null; recordingId=null; audioControls(false);
        message("Recording stopped because the microphone failed.");
      };
      recorder.onstop = async () => {
        stopTracks(stream);
        if (failed || leaving || recordingId !== id) return;
        const measured=Math.max(0,Math.round((performance.now()-recordingStarted)/1000));
        waiting=true; media=null; recordingId=null;
        try {
          const blob=new Blob(chunks,{type:recorder.mimeType||chunks[0]?.type||""});
          if (!blob.size) { message("No audio was captured. Try recording again."); return; }
          await queryDB("readwrite",s=>s.put(blob,id));
          const tracked=save(id,{done:true});
          // Only elapsed recording time is synced; audio remains in IndexedDB.
          const historyId=capture(item,{durationSec:measured,finishReason:"Recording saved locally"});
          if (current?.id===id) {
            showAudio(blob);
            if (tracked) { $("complete").textContent=historyId?"Practice saved":"Save practice history"; $("complete").disabled=Boolean(historyId); }
            message("Recording saved in this browser. Play it back below."+(historyId?"":" Practice history could not be saved; use Mark as practised to retry."));
            renderList();
          }
        } catch {
          message("This browser couldn’t save your recording. Check available storage and try again.");
        } finally { waiting=false; audioControls(false); }
      };
      recordingStarted=performance.now(); recorder.start(1000);
      media=recorder; recordingId=id; audioControls(true);
      message("Recording…");
    } catch (e) {
      message(e.name==="NotAllowedError"?"Microphone permission was not granted. Allow it in browser settings to record.":e.name==="NotFoundError"?"No microphone was found. You can still practise without one.":"Couldn’t start recording. You can still practise with the timer.");
    } finally {
      waiting=false; $("record").disabled=false;
      if (!media) { stopTracks(stream); $("delete").disabled=false; }
    }
  }
  function resetTimer() {
    clearInterval(timerId); timerId=null; timerEnd=null;timerUsed=false;
    const [,prep,response]=stages[task-1];
    phase=prep?"Preparation time":"Response time"; remaining=prep||response;
    paintTimer(); $("timer-start").textContent="Start timer";
  }
  function paintTimer() {
    $("timer").textContent=Math.floor(remaining/60)+":"+String(remaining%60).padStart(2,"0");
    $("timer-phase").textContent=phase;
  }
  function tick() {
    remaining=Math.max(0,Math.ceil((timerEnd-Date.now())/1000));
    if (!remaining && phase==="Preparation time") {
      phase="Response time"; timerEnd+=stages[task-1][2]*1000; remaining=Math.max(0,Math.ceil((timerEnd-Date.now())/1000));
    }
    if (!remaining) { clearInterval(timerId); timerId=null; phase="Time’s up"; $("timer-start").textContent="Restart timer"; }
    paintTimer();
  }
  if (speaking) {
    $("record").addEventListener("click",startRecording);
    $("stop").addEventListener("click",() => {
      if (media?.state==="recording") { $("stop").disabled=true; media.stop(); message("Saving recording…"); setTimeout(()=>$("stop").disabled=false,500); }
    });
    $("delete").addEventListener("click",async () => {
      if (!current || busy() || !confirm("Delete this take from this browser?")) return;
      const id=current.id;
      try { await queryDB("readwrite",s=>s.delete(id)); if (current?.id===id) { showAudio(null); message("Recording deleted."); } }
      catch { if (current?.id===id) message("This browser couldn’t delete the recording."); }
    });
    $("timer-reset").addEventListener("click",resetTimer);
    $("timer-start").addEventListener("click",() => {
      if (timerId) { clearInterval(timerId); timerId=null; $("timer-start").textContent="Resume timer"; return; }
      if (!remaining) resetTimer();
      $("complete").disabled=false;$("complete").textContent=state[current.id]?.done?"Save another practice attempt":"Mark as practised";
      timerUsed=true;timerEnd=Date.now()+remaining*1000; timerId=setInterval(tick,200); $("timer-start").textContent="Pause timer";
    });
    addEventListener("pagehide",()=>{
      leaving=true;
      if (media?.state==="recording") { media.ondataavailable=null; media.onstop=null; const stream=media.stream; media.stop(); stopTracks(stream); }
      media=null; recordingId=null; clearInterval(timerId); timerId=null;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    });
    addEventListener("pageshow", e=> { leaving=false; if(e.persisted&&current){ audioControls(false); open(current,(bank[task]||[]).indexOf(current),true); } });
  }
  let first=1, initial;
  const hash=location.hash.slice(1);
  for (const [index,items] of Object.entries(bank)) {
    const i=items.findIndex(item=>item.id===hash);
    if (i!==-1) { initial=[items[i],i]; first=+index; break; }
  }
  if (!initial && /^task-[123]$/.test(hash)) first=+hash.slice(-1);
  select(first,true);
  if (initial) open(...initial,true);
})();
