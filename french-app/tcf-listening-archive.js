/* Local archive connections are never sent to a server. */
const listeningArchive = (() => {
  const namePattern = /^listening_test(?:[1-9]|[1-3][0-9]|40)_q(?:0[1-9]|[12][0-9]|3[0-9])\.(mp3|ogg)$/i;
  let index = new Map(), files = new Map(), notice = "", error = false, job = 0;
  const key = (t, n) => t + ":" + n;
  const basename = path => String(path || "").split(/[\\/]/).pop().toLowerCase();
  function validate(text, bank) {
    const rows = JSON.parse(text);
    if (!Array.isArray(rows) || rows.length !== 1560) throw new Error("Choose the combined tcf_listening_questions.json (40 tests, 1,560 questions).");
    const expected = new Map(bank.flatMap(q => q.ap.filter(([t]) => t <= 40).map(([t,n]) => [key(t,n),q])));
    const next = new Map(), names = new Set();
    for (const r of rows) {
      if (!r || typeof r !== "object") throw new Error("This JSON does not contain a question list.");
      const t = /^test([1-9]|[1-3][0-9]|40)$/.exec(r.test_id);
      const n = /^([1-9]|[1-3][0-9])$/.test(r.question_number) ? Number(r.question_number) : 0;
      const slot = t && key(Number(t[1]),n), q = expected.get(slot);
      const filename = basename(r.audio_file);
      if (!q || next.has(slot) || names.has(filename) || !namePattern.test(filename) ||
          !filename.startsWith("listening_test"+Number(t[1])+"_q"+String(n).padStart(2,"0")+".") ||
          r.correct_option !== "ABCD"[q.a]) {
        throw new Error("This archive doesn’t match the page’s question positions, answer keys, or filenames.");
      }
      next.set(slot,filename); names.add(filename);
    }
    return next;
  }
  async function add(selected, bank) {
    const id = ++job, picked = Array.from(selected);
    if (!picked.length) return;
    const json = picked.find(f => f.name.toLowerCase() === "tcf_listening_questions.json") ||
        (picked.length === 1 && /\.json$/i.test(picked[0].name) ? picked[0] : null);
    const audio = picked.filter(f => f.size > 0 && namePattern.test(f.name));
    error = false;
    try {
      if (!json && !audio.length) throw new Error("No matching files. Unzip the recordings first and choose the extracted folder.");
      if (json) {
        if (json.size > 6e6) throw new Error("This JSON is larger than the saved question file.");
        const next = validate(await json.text(),bank);
        if (id !== job) return;
        index = next;
      }
      for (const file of audio) files.set(file.name.toLowerCase(),file);
      notice = !index.size ? "Recordings selected. Now choose the matching JSON." :
          audio.length ? "Files connected for this tab." : "Question file verified. Now select your extracted audio folder.";
    } catch(e) {
      if (id !== job) return;
      error = true;
      notice = e instanceof SyntaxError ? "That file is not valid JSON." : e.message;
    }
  }
  function count(test) {
    let n = 0;
    for (const [slot, filename] of index) if ((!test || slot.startsWith(test+":")) && files.has(filename)) n++;
    return n;
  }
  return {
    add, count, get active(){return index.size > 0;},
    clear(){++job; index = new Map(); files = new Map(); notice="Files disconnected."; error=false;},
    audio(q,test,position) {
      const slots = test ? [[test,position]] : q.ap;
      for(const [t,n] of slots) {
        const name = index.get(key(t,n));
        if (name && files.has(name)) return {file:files.get(name),name};
      }
      return null;
    },
    status(){return {notice,error,hasFiles:files.size>0};}
  };
})();
