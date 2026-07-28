
/* === DB BUNDLED - v5 NO MODULE === */
const DB = (function(){

/* Mastery DB - LocalStorage only, no backend - FIXED FOR GH PAGES */
const DB_KEY = 'mastery_os_v1_data';

const DEFAULT_DATA = {
  subjects: [
    { id: 'subj_demo', name: 'Anatomy', color: '#6366f1', icon: '🧠', createdAt: Date.now() }
  ],
  topics: [],
  progress: {
    attempts: [],
    bookmarks: [],
    streak: 0,
    lastStudyDate: null
  },
  settings: {
    timerPerQuestion: 90,
    showTimer: true,
    randomizeOptions: false,
    darkMode: true,
    sound: false
  },
  meta: { version: 1, createdAt: Date.now() }
};

function clone(o){ return JSON.parse(JSON.stringify(o)); }

function getData() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      localStorage.setItem(DB_KEY, JSON.stringify(DEFAULT_DATA));
      return clone(DEFAULT_DATA);
    }
    const parsed = JSON.parse(raw);
    if (!parsed.settings) parsed.settings = clone(DEFAULT_DATA.settings);
    if (!parsed.progress) parsed.progress = clone(DEFAULT_DATA.progress);
    if (!parsed.subjects) parsed.subjects = [];
    if (!parsed.topics) parsed.topics = [];
    return parsed;
  } catch (e) {
    console.error('DB getData error', e);
    return clone(DEFAULT_DATA);
  }
}

function saveData(data) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent('mastery:data:changed'));
  } catch(e){ console.error('saveData', e); }
}

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function addSubject(name, color = '#6366f1', icon = '📚') {
  const data = getData();
  const subj = { id: uid(), name: name.trim(), color, icon, createdAt: Date.now() };
  data.subjects.push(subj);
  saveData(data);
  return subj;
}
function updateSubject(id, patch) {
  const data = getData();
  const idx = data.subjects.findIndex(s => s.id === id);
  if (idx >= 0) {
    data.subjects[idx] = { ...data.subjects[idx], ...patch };
    saveData(data);
  }
}
function deleteSubject(id) {
  const data = getData();
  data.subjects = data.subjects.filter(s => s.id !== id);
  data.topics = data.topics.filter(t => t.subjectId !== id);
  saveData(data);
}

function addTopic(topicObj) {
  const data = getData();
  data.topics.push(topicObj);
  saveData(data);
  return topicObj;
}
function updateTopic(id, patch) {
  const data = getData();
  const idx = data.topics.findIndex(t => t.id === id);
  if (idx >= 0) {
    data.topics[idx] = { ...data.topics[idx], ...patch, updatedAt: Date.now() };
    saveData(data);
  }
}
function deleteTopic(id) {
  const data = getData();
  data.topics = data.topics.filter(t => t.id !== id);
  data.progress.attempts = data.progress.attempts.filter(a => a.topicId !== id);
  saveData(data);
}
function getTopic(id) {
  const data = getData();
  return data.topics.find(t => t.id === id);
}

function logAttempt(attempt) {
  const data = getData();
  data.progress.attempts.push({ id: uid(), ...attempt, timestamp: Date.now() });
  const today = new Date().toDateString();
  if (data.progress.lastStudyDate !== today) {
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    if (data.progress.lastStudyDate === yesterday) data.progress.streak += 1;
    else data.progress.streak = 1;
    data.progress.lastStudyDate = today;
  }
  saveData(data);
}
function toggleBookmark(mcqId) {
  const data = getData();
  if (data.progress.bookmarks.includes(mcqId)) {
    data.progress.bookmarks = data.progress.bookmarks.filter(b => b !== mcqId);
  } else {
    data.progress.bookmarks.push(mcqId);
  }
  saveData(data);
  return data.progress.bookmarks.includes(mcqId);
}

function exportFullJSON() {
  const data = getData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mastery-backup-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function importFullJSON(jsonObj) {
  if (!jsonObj.subjects || !jsonObj.topics) throw new Error('Invalid backup file - missing subjects/topics');
  saveData(jsonObj);
}

function clearAll() {
  localStorage.removeItem(DB_KEY);
  saveData(clone(DEFAULT_DATA));
}

function parseTopicImport(rawJson) {
  const j = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (j.subjects && j.topics) throw new Error('This is a FULL backup. Use Admin > Backup tab > Import Backup');
  const topicName = j.topic || j.topicName || j.title || j.name || 'Untitled Topic';
  const blueprint = j.blueprint || j.learningBlueprint || [];
  const mcqsRaw = j.mcqs || j.questions || [];
  const mcqs = mcqsRaw.map((q, idx) => {
    let options = [];
    if (Array.isArray(q.options)) {
      options = q.options.map((o,i) => {
        if (typeof o === 'string') return { label: String.fromCharCode(65+i), text: o };
        return { label: o.label || String.fromCharCode(65+i), text: o.text || o.value || '' };
      });
    } else if (typeof q.options === 'object' && q.options !== null) {
      options = Object.entries(q.options).map(([k,v]) => ({ label: k.toUpperCase(), text: String(v) }));
    }
    let expl = q.explanation || q.detailedExplanation || {};
    if (typeof expl === 'string') expl = { correct: expl, incorrect: {} };
    const incorrect = expl.incorrect || expl.whyIncorrect || {};
    return {
      id: q.id || uid(),
      number: q.number || q.questionNumber || idx+1,
      difficulty: q.difficulty || q.difficultyLevel || 'Intermediate',
      phase: q.phase || `Phase ${Math.ceil((idx+1)/Math.max(1,Math.ceil(mcqsRaw.length/6)))}`,
      learningObjective: q.learningObjective || q.objective || '',
      question: q.question || q.stem || '',
      options,
      correctAnswer: (q.correctAnswer || q.answer || q.correct || 'A').toString().trim().toUpperCase().charAt(0),
      explanation: { correct: expl.correct || expl.whyCorrect || expl.correctExplanation || '', incorrect: typeof incorrect === 'object' ? incorrect : {} },
      clinicalPearl: q.clinicalPearl || q.pearl || '',
      examTrap: q.examTrap || q.commonExamTrap || q.trap || '',
      memoryAid: q.memoryAid || q.mnemonic || q.aid || '',
      conceptConnections: q.conceptConnections || q.connections || '',
      masteryCheck: q.masteryCheck || q.reflectiveQuestion || ''
    };
  });
  return {
    name: topicName,
    blueprint,
    mcqs,
    summary: {
      masterSummary: j.masterSummary || j.summary || '',
      cheatSheet: j.cheatSheet || j.ultimateCheatSheet || j.cheatsheet || '',
      keyTables: j.keyTables || j.tables || [],
      flowcharts: j.flowcharts || j.flows || [],
      vivaQuestions: j.vivaQuestions || j.viva || [],
      highYieldFacts: j.highYieldFacts || j.top50HighYieldFacts || j.highYield || [],
      examTraps: j.top20ExamTraps || j.examTrapsList || j.examTraps || [],
      rapidFire: j.rapidFire || j.finalRapidFireChallenge || { questions: [], answerKey: [] }
    }
  };
}

function importTopicFromParsed(subjectId, parsed) {
  const topicObj = {
    id: uid(),
    subjectId,
    name: parsed.name,
    blueprint: parsed.blueprint,
    mcqs: parsed.mcqs,
    summary: parsed.summary,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  addTopic(topicObj);
  return topicObj;
}


return {
getData, saveData, uid,
addSubject, updateSubject, deleteSubject,
addTopic, updateTopic, deleteTopic, getTopic,
logAttempt, toggleBookmark,
exportFullJSON, importFullJSON, clearAll,
parseTopicImport, importTopicFromParsed
};
})();
window.DB = DB;


// Mastery OS v5 - Paper Room Edition - NO MODULE, TESTED

const $app = () => document.getElementById('app');
const $sidebar = () => document.getElementById('sidebar');
function qs(s){return document.querySelector(s)}
function qsa(s){return document.querySelectorAll(s)}

const $modal=document.getElementById('modal');
const $modalBox=document.getElementById('modalBox');
function openModal(html){ if($modalBox) $modalBox.innerHTML=html; if($modal) $modal.classList.add('open'); }
function closeModal(){ if($modal) $modal.classList.remove('open'); }
if($modal) $modal.addEventListener('click', e=>{ if(e.target===$modal) closeModal(); });
window.closeModal=closeModal;

function applyThemeSettings(){
  try{
    const data=DB.getData();
    const theme=data.settings.theme||'paper';
    const ff=data.settings.fontFamily||'serif';
    const size=data.settings.fontSize||17;
    const lh=data.settings.lineHeight||1.75;
    document.body.setAttribute('data-theme', theme);
    let contentFont='"Iowan Old Style","Instrument Serif",Georgia,serif';
    let uiFont='"Inter",system-ui,sans-serif';
    if(ff==='sans'){ contentFont='"Inter",system-ui,sans-serif'; }
    else if(ff==='mono'){ contentFont='"JetBrains Mono",monospace'; }
    else if(ff==='dyslexic'){ contentFont='"Atkinson Hyperlegible",sans-serif'; uiFont='"Atkinson Hyperlegible",sans-serif'; }
    document.documentElement.style.setProperty('--font-content', contentFont);
    document.documentElement.style.setProperty('--font-ui', uiFont);
    document.documentElement.style.setProperty('--base-size', size+'px');
    document.documentElement.style.setProperty('--line-height', lh);
  }catch(e){ console.error(e); }
}
function updateGlobalProgress(){
  try{
    const data=DB.getData();
    const total=data.topics.reduce((s,t)=>s+(t.mcqs?.length||0),0);
    const attempts=data.progress.attempts;
    const correct=attempts.filter(a=>a.isCorrect).length;
    const acc=attempts.length? Math.round(correct/attempts.length*100):0;
    const elBar=document.getElementById('globalProgress');
    const elText=document.getElementById('globalProgressText');
    const elStreak=document.getElementById('streakBadge');
    if(elBar) elBar.style.width=(attempts.length? Math.min(100, Math.round(attempts.length/Math.max(1,total)*12 + acc*0.7)):0)+'%';
    if(elText) elText.textContent= total? `${attempts.length} attempts • ${acc}% accuracy • ${total} MCQs` : 'Add topics in Admin to begin';
    if(elStreak) elStreak.textContent=`🔥 ${data.progress.streak||0} streak`;
  }catch(e){}
}

function router(){
  try{
    applyThemeSettings();
    const hash=location.hash||'#/dashboard';
    qsa('.nav-item').forEach(a=>{ a.classList.toggle('active', hash.startsWith(a.getAttribute('href'))); });
    qsa('.bottom-nav button').forEach(b=>{ b.classList.toggle('active', hash.startsWith(b.dataset.go||'')); });
    if(hash.startsWith('#/topic/')){
      const id=hash.split('#/topic/')[1].split('?')[0];
      const tab=new URLSearchParams(hash.split('?')[1]||'').get('tab')||'learn';
      renderTopic(id,tab);
    }else if(hash.startsWith('#/practice')){
      const query=new URLSearchParams(hash.split('?')[1]||'');
      renderPractice({topicId:query.get('topic'), mode:query.get('mode')||'topic', query});
    }else{
      const route=(hash.split('?')[0]||'#/dashboard');
      if(route.startsWith('#/dashboard')) renderDashboard();
      else if(route.startsWith('#/library')) renderLibrary();
      else if(route.startsWith('#/custom')) renderCustomSetup();
      else if(route.startsWith('#/bookmarks')) renderBookmarks();
      else if(route.startsWith('#/history')) renderHistory();
      else if(route.startsWith('#/admin')) renderAdmin();
      else if(route.startsWith('#/settings')) renderSettings();
      else renderDashboard();
    }
    updateGlobalProgress();
    const sb=$sidebar(); if(sb) sb.classList.remove('open');
    window.scrollTo(0,0);
  }catch(err){
    console.error(err);
    const appEl=$app();
    if(appEl) appEl.innerHTML=`<div class="card"><h3>Error</h3><p>${err.message}</p><pre style="white-space:pre-wrap;font-size:12px;">${err.stack||''}</pre><button class="btn" onclick="location.hash='#/dashboard';location.reload();">Reload</button></div>`;
  }
}

function renderDashboard(){
  const data=DB.getData();
  const totalMCQ=data.topics.reduce((s,t)=>s+(t.mcqs?.length||0),0);
  const totalTopics=data.topics.length;
  const totalSubjects=data.subjects.length;
  const attempts=data.progress.attempts;
  const todayAttempts=attempts.filter(a=> new Date(a.timestamp).toDateString()===new Date().toDateString()).length;
  const weakTopics=[...data.topics].map(t=>{
    const atts=attempts.filter(a=>a.topicId===t.id);
    if(!atts.length) return {t,acc:0,count:0};
    return {t, acc:Math.round(atts.filter(a=>a.isCorrect).length/atts.length*100), count:atts.length};
  }).sort((a,b)=>a.acc-b.acc).slice(0,4);
  const appEl=$app(); if(!appEl) return;
  appEl.innerHTML=`
  <div style="margin-bottom:26px;">
    <div style="display:inline-flex;padding:5px 10px;border:1px solid var(--border);border-radius:99px;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--text2);font-weight:700;margin-bottom:14px;">Offline • Private • No Tracking • Paper Edition</div>
    <h1 class="serif" style="font-size:44px;margin:0 0 10px;line-height:0.95;letter-spacing:-0.03em;">Good evening,<br>let's master something.</h1>
    <p style="color:var(--text2);margin:0;font-size:16px;line-height:1.6;max-width:560px;">Paper-inspired, eye-friendly learning OS. Your data stays on device.</p>
  </div>
  <div class="grid grid-4" style="margin-bottom:20px;">
    <div class="card kpi card-paper"><span class="label">Total MCQs</span><span class="value">${totalMCQ}</span><span class="sub">${totalTopics} topics • ${totalSubjects} subjects</span></div>
    <div class="card kpi"><span class="label">Today</span><span class="value">${todayAttempts}</span><span class="sub">${data.progress.streak||0} day streak</span></div>
    <div class="card kpi"><span class="label">Accuracy</span><span class="value">${attempts.length? Math.round(attempts.filter(a=>a.isCorrect).length/attempts.length*100):0}%</span><span class="sub">${attempts.length} attempts</span></div>
    <div class="card kpi"><span class="label">Bookmarks</span><span class="value">${data.progress.bookmarks.length}</span><span class="sub">Marked for review</span></div>
  </div>
  <div class="grid grid-2">
    <div class="card card-lg">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
        <h3 style="margin:0;font-family:var(--font-content);font-size:20px;">Continue Learning</h3>
        <a class="btn btn-sm" href="#/library">Browse Library</a>
      </div>
      <div class="grid" style="gap:10px;">
        ${data.topics.slice(0,5).map(t=>{
          const subj=data.subjects.find(s=>s.id===t.subjectId);
          const atts=attempts.filter(a=>a.topicId===t.id);
          const acc=atts.length? Math.round(atts.filter(a=>a.isCorrect).length/atts.length*100):0;
          return `<a href="#/topic/${t.id}" class="card card-hover" style="padding:14px 16px;display:flex;gap:14px;align-items:center;border-left:4px solid ${subj?.color||'var(--text)'};">
            <div style="width:44px;height:44px;border-radius:10px;background:${subj?.color||'#1E2128'}15;border:1px solid ${subj?.color||'#1E2128'}30;display:grid;place-items:center;font-size:18px;">${subj?.icon||'📚'}</div>
            <div style="flex:1;"><div style="font-weight:700;font-size:15px;">${t.name}</div><div style="font-size:12.5px;color:var(--text2);">${subj?.name||'No subject'} • ${t.mcqs?.length||0} MCQs • ${acc}%</div></div>
            <div style="color:var(--text3);">→</div>
          </a>`;
        }).join('') || '<div style="color:var(--text2);font-size:14px;padding:12px;border:1px dashed var(--border);border-radius:10px;">No topics yet. Go to Admin to import. <a href="#/admin" style="color:var(--accent);text-decoration:underline;">Go to Admin →</a></div>'}
      </div>
    </div>
    <div class="grid" style="gap:16px;">
      <div class="card card-lg">
        <h3 style="margin:0 0 12px;font-family:var(--font-content);font-size:20px;">Quick Actions</h3>
        <div class="grid grid-2">
          <a href="#/custom" class="btn btn-primary" style="padding:16px;">◩ Custom Practice</a>
          <a href="#/bookmarks" class="btn" style="padding:16px;">★ Review Mistakes</a>
          <a href="#/admin" class="btn" style="padding:16px;">＋ Import Topic</a>
          <button class="btn" id="dashExport" style="padding:16px;">◫ Backup</button>
        </div>
      </div>
      <div class="card card-lg">
        <h3 style="margin:0 0 12px;font-family:var(--font-content);font-size:20px;">Focus Weak Areas</h3>
        ${weakTopics.length? weakTopics.map(w=>`
          <div style="display:flex;justify-content:space-between;align-items:center;padding:11px 0;border-bottom:1px solid var(--border);">
            <div><div style="font-weight:700;font-size:13.5px;">${w.t.name}</div><div style="font-size:11.5px;color:var(--text2);">${w.count} attempts</div></div>
            <div style="display:flex;gap:8px;align-items:center;"><span class="badge ${w.acc<60?'badge-expert': w.acc<80?'badge-advanced':'badge-beginner'}">${w.acc}%</span><a class="btn btn-sm" href="#/practice?mode=topic&topic=${w.t.id}">Practice</a></div>
          </div>
        `).join('') : '<div style="color:var(--text2);font-size:13px;">Start practicing to see weak areas.</div>'}
      </div>
    </div>
  </div>`;
  const b=document.getElementById('dashExport'); if(b) b.onclick=()=>DB.exportFullJSON();
}

function renderLibrary(){
  const data=DB.getData();
  const appEl=$app(); if(!appEl) return;
  appEl.innerHTML=`
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:24px;flex-wrap:wrap;">
      <div><h1 class="serif" style="margin:0;font-size:36px;letter-spacing:-0.02em;">Library</h1><p style="color:var(--text2);margin:6px 0 0;font-size:14.5px;">${data.subjects.length} subjects • ${data.topics.length} topics • ${data.topics.reduce((s,t)=>s+(t.mcqs?.length||0),0)} MCQs</p></div>
      <div style="display:flex;gap:8px;"><input id="libSearch" class="input" placeholder="Search topics..." style="width:260px;"><a href="#/admin" class="btn btn-primary">+ New Topic</a></div>
    </div>
    <div id="libGrid" class="grid" style="gap:20px;">
      ${data.subjects.map(subj=>{
        const topics=data.topics.filter(t=>t.subjectId===subj.id);
        return `<div class="card card-lg" style="border-left:4px solid ${subj.color}">
          <div style="display:flex;gap:12px;align-items:center;margin-bottom:16px;">
            <div style="width:48px;height:48px;border-radius:12px;background:${subj.color}18;border:1px solid ${subj.color}40;display:grid;place-items:center;font-size:20px;">${subj.icon}</div>
            <div><div style="font-weight:800;font-size:18px;font-family:var(--font-content);">${subj.name}</div><div style="font-size:12px;color:var(--text2);">${topics.length} topics • ${topics.reduce((s,t)=>s+(t.mcqs?.length||0),0)} MCQs</div></div>
          </div>
          <div class="grid" style="gap:10px;">
            ${topics.map(t=>`<a href="#/topic/${t.id}" class="card card-hover" style="padding:14px 16px;display:flex;justify-content:space-between;align-items:center;">
              <div><div style="font-weight:700;font-size:14.5px;">${t.name}</div><div style="font-size:12.5px;color:var(--text2);">${t.mcqs?.length||0} MCQs</div></div>
              <span style="color:var(--text3);">→</span>
            </a>`).join('') || '<div style="color:var(--text3);font-size:13px;padding:8px;">No topics yet.</div>'}
          </div>
        </div>`;
      }).join('') || '<div class="card">No subjects yet. Go to Admin to create one.</div>'}
    </div>`;
  const s=document.getElementById('libSearch'); if(s) s.addEventListener('input',e=>{
    const q=e.target.value.toLowerCase();
    document.querySelectorAll('#libGrid > div').forEach(card=>{ card.style.display=card.textContent.toLowerCase().includes(q)?'':'none'; });
  });
}

function renderTopic(id, activeTab='learn'){
  const data=DB.getData();
  const topic=data.topics.find(t=>t.id===id);
  const appEl=$app(); if(!appEl) return;
  if(!topic){ appEl.innerHTML='<div class="card">Topic not found. <a href="#/library">Back</a></div>'; return; }
  const subj=data.subjects.find(s=>s.id===topic.subjectId);
  const tabs=[
    {k:'learn', label:`Learn • ${topic.mcqs?.length||0}`},
    {k:'summary', label:'Master Summary'},
    {k:'cheatsheet', label:'Cheat Sheet'},
    {k:'tables', label:'Key Tables'},
    {k:'flows', label:'Flowcharts'},
    {k:'viva', label:'Viva Qs'},
    {k:'highyield', label:'High-Yield'},
    {k:'traps', label:'Exam Traps'},
    {k:'rapid', label:'Rapid-Fire'}
  ];
  appEl.innerHTML=`
    <div style="margin-bottom:16px;"><a href="#/library" class="btn btn-sm">← Library</a></div>
    <div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap;margin-bottom:20px;">
      <div style="width:56px;height:56px;border-radius:14px;background:${subj?.color||'#1E2128'}18;border:1px solid ${subj?.color||'#1E2128'}30;display:grid;place-items:center;font-size:24px;">${subj?.icon||'📚'}</div>
      <div style="flex:1;min-width:280px;">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><span class="badge">${subj?.name||'No subject'}</span><span class="badge">${topic.mcqs?.length||0} MCQs</span></div>
        <h1 class="serif" style="margin:8px 0 6px;font-size:34px;letter-spacing:-0.02em;line-height:1.1;">${topic.name}</h1>
        ${topic.blueprint?.length? `<div style="color:var(--text2);font-size:13px;display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">${topic.blueprint.slice(0,10).map(b=>`<span style="background:var(--bg4);border:1px solid var(--border);padding:3px 8px;border-radius:99px;">${b}</span>`).join('')}</div>`:''}
      </div>
      <div style="display:flex;gap:8px;"><a class="btn btn-primary" href="#/practice?mode=topic&topic=${topic.id}">Start Practice</a><a class="btn" href="#/custom?pre=${topic.id}">Custom</a></div>
    </div>
    <div class="topic-tabs">${tabs.map(t=>`<button class="topic-tab ${activeTab===t.k?'active':''}" data-tab="${t.k}">${t.label}</button>`).join('')}</div>
    <div id="topicContent"></div>
  `;
  appEl.querySelectorAll('.topic-tab').forEach(btn=> btn.addEventListener('click', ()=> renderTopic(id, btn.dataset.tab)));
  const $tc=document.getElementById('topicContent'); if(!$tc) return;

  if(activeTab==='learn'){
    const phases=[...new Set(topic.mcqs.map(m=>m.phase))];
    $tc.innerHTML=`
      <div class="grid grid-2" style="margin-bottom:18px;">
        <div class="card"><div class="label">Blueprint</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">${(topic.blueprint||[]).map(b=>`<span class="badge">${b}</span>`).join('') || '<span style="color:var(--text3);">No blueprint</span>'}</div></div>
        <div class="card"><div class="label">Phases</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">${phases.map(p=>`<span class="badge">${p}</span>`).join('')}</div></div>
      </div>
      <div class="grid">
        ${topic.mcqs.map(m=>`
          <div class="mcq-card">
            <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
              <div style="display:flex;gap:8px;align-items:center;"><span class="badge mono">Q${m.number}</span><span class="badge badge-${(m.difficulty||'').toLowerCase()}">${m.difficulty}</span><span class="badge">${m.phase}</span></div>
              <button class="btn btn-sm" data-bookmark="${m.id}">${DB.getData().progress.bookmarks.includes(m.id)?'★ Saved':'☆ Save'}</button>
            </div>
            ${m.learningObjective? `<div style="background:var(--bg4);border:1px solid var(--border);border-radius:10px;padding:10px 12px;font-size:13.5px;color:var(--text2);margin-bottom:14px;line-height:1.6;"><strong style="color:var(--text);">Objective:</strong> ${m.learningObjective}</div>`:''}
            <div class="q-text">${m.question}</div>
            <div data-options="${m.id}">
              ${m.options.map(o=>`<div class="option" data-opt="${o.label}" data-mcq="${m.id}"><span class="key">${o.label}</span><span>${o.text}</span></div>`).join('')}
            </div>
            <div class="explain" id="explain-${m.id}" style="display:none;"></div>
          </div>
        `).join('')}
      </div>`;
    $tc.querySelectorAll('[data-bookmark]').forEach(b=> b.addEventListener('click', ()=>{ const isNow=DB.toggleBookmark(b.dataset.bookmark); b.textContent=isNow? '★ Saved':'☆ Save'; }));
    $tc.querySelectorAll('.option').forEach(opt=>{
      opt.addEventListener('click', ()=>{
        const mcqId=opt.dataset.mcq;
        const mcq=topic.mcqs.find(x=>x.id===mcqId);
        const selected=opt.dataset.opt;
        const optionsDiv=$tc.querySelector(`[data-options="${mcqId}"]`);
        if(optionsDiv.dataset.answered) return;
        optionsDiv.dataset.answered='1';
        const isCorrect=selected===mcq.correctAnswer;
        optionsDiv.querySelectorAll('.option').forEach(o=>{
          if(o.dataset.opt===mcq.correctAnswer) o.classList.add('correct');
          else if(o.dataset.opt===selected && !isCorrect) o.classList.add('wrong');
          if(o.dataset.opt===selected) o.classList.add('selected');
        });
        DB.logAttempt({topicId:topic.id, mcqId, selected, correctAnswer:mcq.correctAnswer, isCorrect, timeSpent:0, difficulty:mcq.difficulty, subjectId:topic.subjectId});
        const exDiv=document.getElementById(`explain-${mcqId}`);
        exDiv.style.display='block';
        exDiv.innerHTML=renderExplanation(mcq, selected);
      });
    });
  } else if(activeTab==='summary'){
    $tc.innerHTML=`<div class="card card-lg"><h2 class="serif" style="font-size:32px;margin:0 0 18px;">Master Summary</h2><div class="summary-content">${topic.summary.masterSummary||'No summary yet.'}</div></div>`;
  } else if(activeTab==='cheatsheet'){
    $tc.innerHTML=`<div class="card card-lg"><h2 class="serif" style="font-size:32px;margin:0 0 18px;">Ultimate Cheat Sheet</h2><div class="cheat-sheet">${topic.summary.cheatSheet||'No cheat sheet.'}</div></div>`;
  } else if(activeTab==='tables'){
    const tables=topic.summary.keyTables||[];
    $tc.innerHTML=`<div class="grid">${tables.map(tbl=>`<div class="card"><h3 style="font-family:var(--font-content);font-size:20px;margin:0 0 12px;">${tbl.title||'Table'}</h3><div class="table-wrap"><table><thead><tr>${(tbl.headers||[]).map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${(tbl.rows||[]).map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('') || '<div class="card">No tables.</div>'}</div>`;
  } else if(activeTab==='flows'){
    const flows=topic.summary.flowcharts||[];
    $tc.innerHTML=`<div class="grid">${flows.map(f=>`
      <div class="card card-lg">
        <h3 style="font-family:var(--font-content);font-size:22px;margin:0 0 18px;">${f.title||'Flowchart'}</h3>
        <div class="flow-vertical">
          ${(f.steps||[]).map((s,i)=>{
            const txt=typeof s==='string'? s : (s.label||s.text||'');
            return `<div class="flow-step-card"><div class="flow-num">${i+1}</div><div class="flow-content">${txt}</div></div>`;
          }).join('')}
        </div>
      </div>`).join('') || '<div class="card">No flowcharts.</div>'}</div>`;
  } else if(activeTab==='viva'){
    $tc.innerHTML=`<div class="grid">${(topic.summary.vivaQuestions||[]).map((v,i)=>`<div class="card"><div style="display:flex;gap:12px;"><span style="font-weight:800;color:var(--text3);">Q${i+1}</span><div><div style="font-weight:700;font-size:16px;line-height:1.5;">${v.question||v.q||''}</div><div style="color:var(--text2);margin-top:8px;font-size:15px;line-height:1.6;background:var(--bg4);border:1px solid var(--border);padding:12px;border-radius:8px;">${v.answer||v.a||''}</div></div></div></div>`).join('') || '<div class="card">No viva questions.</div>'}</div>`;
  } else if(activeTab==='highyield'){
    const facts=topic.summary.highYieldFacts||[];
    $tc.innerHTML=`<div class="card card-lg"><h3 class="serif" style="font-size:28px;margin:0 0 16px;">Top ${facts.length||50} High-Yield Facts</h3><div>${facts.map((f,i)=>`<div class="hy-item"><span class="hy-num">${i+1}.</span><span style="font-size:15.5px;line-height:1.6;">${typeof f==='string'? f : f.text||''}</span></div>`).join('')||'<div style="color:var(--text3);">No facts</div>'}</div></div>`;
  } else if(activeTab==='traps'){
    const traps=topic.summary.examTraps||[];
    $tc.innerHTML=`<div class="card card-lg" style="margin-bottom:16px;"><h3 class="serif" style="font-size:28px;margin:0 0 8px;">Top 20 Exam Traps</h3><p style="color:var(--text2);font-size:14px;margin:0;">Common pitfalls that cost marks.</p></div>
      <div class="grid">${traps.map((t,i)=>{
        const txt=typeof t==='string'? t : (t.title||t.text||'');
        return `<div class="trap-card"><div class="trap-icon">!</div><div class="trap-text"><strong>Trap ${i+1}:</strong> ${txt}</div></div>`;
      }).join('') || '<div class="card">No exam traps yet.</div>'}</div>`;
  } else if(activeTab==='rapid'){
    const rapid=topic.summary.rapidFire||{}; const qs=rapid.questions||[];
    $tc.innerHTML=`<div class="card card-lg" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;"><div><h3 style="margin:0;" class="serif">Rapid-Fire Challenge</h3><div style="color:var(--text2);font-size:14px;">${qs.length} questions</div></div><a class="btn btn-primary" href="#/practice?mode=rapid&topic=${topic.id}">Start Test →</a></div><div class="grid">${qs.map((q,i)=>`<div class="card" style="padding:16px;"><div style="font-weight:600;font-size:15px;line-height:1.5;">${i+1}. ${q.question||q.stem||q}</div></div>`).join('') || 'No rapid questions'}</div>`;
  }
}

function renderExplanation(mcq, selected){
  const inc=mcq.explanation.incorrect||{};
  return `
    <div style="margin-top:18px;padding-top:18px;border-top:2px solid var(--border);">
      <div class="explain-box" style="background:rgba(47,93,69,.08);border-color:rgba(47,93,69,.25);"><strong style="color:var(--success);">✓ Correct: ${mcq.correctAnswer}</strong> — <span style="font-size:15px;line-height:1.6;">${mcq.explanation.correct||'—'}</span></div>
      <div style="margin-top:14px;display:grid;gap:8px;">
        ${mcq.options.map(o=>{
          const isCorr=o.label===mcq.correctAnswer;
          const isSel=o.label===selected;
          const text=inc[o.label]|| (isCorr? mcq.explanation.correct : 'Incorrect option.');
          return `<div class="explain-box" style="border-left:4px solid ${isCorr?'var(--success)': isSel?'var(--danger)':'var(--border)'}; background:var(--bg4);"><strong>${o.label}:</strong> <span style="font-size:14.5px;line-height:1.6;">${text}</span> ${isSel && !isCorr? '<span style="color:var(--danger);font-weight:700;"> • Your choice</span>':''}</div>`;
        }).join('')}
      </div>
      <div class="grid grid-2" style="margin-top:14px;">
        ${mcq.clinicalPearl? `<div class="card" style="background:var(--bg4);border-left:3px solid var(--success);"><div class="label" style="color:var(--success);">Clinical Pearl</div><div style="font-size:14.5px;margin-top:6px;line-height:1.6;">${mcq.clinicalPearl}</div></div>`:''}
        ${mcq.examTrap? `<div class="card" style="background:var(--bg4);border-left:3px solid var(--danger);"><div class="label" style="color:var(--danger);">Exam Trap</div><div style="font-size:14.5px;margin-top:6px;line-height:1.6;">${mcq.examTrap}</div></div>`:''}
        ${mcq.memoryAid? `<div class="card" style="background:var(--bg4);border-left:3px solid var(--accent);"><div class="label" style="color:var(--accent);">Memory Aid</div><div style="font-size:14.5px;margin-top:6px;line-height:1.6;">${mcq.memoryAid}</div></div>`:''}
        ${mcq.conceptConnections? `<div class="card" style="background:var(--bg4);"><div class="label">Connections</div><div style="font-size:14.5px;margin-top:6px;line-height:1.6;">${mcq.conceptConnections}</div></div>`:''}
      </div>
      ${mcq.masteryCheck? `<div style="margin-top:12px;padding:14px 16px;background:var(--accent-soft);border:1px solid var(--border);border-radius:10px;font-size:14.5px;line-height:1.6;"><strong>Mastery Check:</strong> ${mcq.masteryCheck}</div>`:''}
    </div>`;
}

let practiceState=null; let timerInt=null;
function renderPractice({topicId, mode, query}){
  const data=DB.getData(); let mcqs=[]; let topic=null;
  if(mode==='topic' && topicId){ topic=data.topics.find(t=>t.id===topicId); mcqs=topic? [...topic.mcqs].map(m=>({...m, topicId})) : []; }
  else if(mode==='rapid' && topicId){ topic=data.topics.find(t=>t.id===topicId); const rapid=topic?.summary?.rapidFire?.questions||[]; mcqs=rapid.map((q,i)=>({id:`rapid_${i}`, number:i+1, difficulty:'Intermediate', phase:'Rapid', question:q.question||q.stem||q, options: q.options? Object.entries(q.options).map(([k,v])=>({label:k, text:v})) : [{label:'A',text:'A'},{label:'B',text:'B'},{label:'C',text:'C'},{label:'D',text:'D'}], correctAnswer:(q.correctAnswer||q.answer||'A').toString().charAt(0).toUpperCase(), explanation:{correct:'Check key', incorrect:{}}, topicId})); }
  else if(mode==='custom'){ const topicIds=(query.get('topics')||'').split(',').filter(Boolean); const diffs=(query.get('diffs')||'').split(',').filter(Boolean); const count=parseInt(query.get('count')||'20'); const randomize=query.get('rand')==='1'; topicIds.forEach(tid=>{ const t=data.topics.find(x=>x.id===tid); if(t) mcqs.push(...t.mcqs.map(m=>({...m, topicId:tid}))); }); if(diffs.length) mcqs=mcqs.filter(m=> diffs.includes(m.difficulty)); if(randomize) mcqs.sort(()=>Math.random()-0.5); mcqs=mcqs.slice(0,count); }
  else if(mode==='mistakes'){ const wrongIds=[...new Set(data.progress.attempts.filter(a=>!a.isCorrect).map(a=>a.mcqId))]; data.topics.forEach(t=>{ t.mcqs.forEach(m=>{ if(wrongIds.includes(m.id)) mcqs.push({...m, topicId:t.id}); }); }); }
  else if(mode==='bookmarks'){ const bms=data.progress.bookmarks; data.topics.forEach(t=>{ t.mcqs.forEach(m=>{ if(bms.includes(m.id)) mcqs.push({...m, topicId:t.id}); }); }); }
  const appEl=$app(); if(!appEl) return;
  if(!mcqs.length){ appEl.innerHTML=`<div class="card"><h3>No questions found</h3><p style="color:var(--text2);"><a href="#/custom" style="text-decoration:underline;color:var(--accent);">Custom Setup</a></p></div>`; return; }
  practiceState={mcqs, idx:0, answers:{}, startTime:Date.now(), questionStart:Date.now(), timerPerQ: parseInt(query.get('timer')|| data.settings.timerPerQuestion)||0, timeLeft: parseInt(query.get('timer')|| data.settings.timerPerQuestion)||0, mode};
  appEl.innerHTML=`
    <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
      <div><a href="${topic? '#/topic/'+topic.id : '#/custom'}" class="btn btn-sm">← Exit</a> <span style="margin-left:12px;font-weight:700;">Practice • ${mcqs.length} Qs</span></div>
      <div style="display:flex;gap:8px;"><div class="badge mono timer" id="timerDisplay">${practiceState.timerPerQ? formatTime(practiceState.timerPerQ):'No timer'}</div><div class="badge">${practiceState.idx+1} / ${mcqs.length}</div></div>
    </div>
    <div class="progress-bar" style="margin-bottom:18px;"><div class="progress-fill" id="pProgress" style="width:${((practiceState.idx+1)/mcqs.length*100)}%"></div></div>
    <div id="pCard"></div>
    <div style="display:flex;justify-content:space-between;margin-top:18px;"><button class="btn" id="pPrev">← Prev</button><div style="display:flex;gap:8px;"><button class="btn" id="pSkip">Skip</button><button class="btn btn-primary" id="pNext">Next →</button></div></div>`;
  renderPracticeCard(); startTimer();
  document.getElementById('pPrev').onclick=()=>{ if(practiceState.idx>0){ practiceState.idx--; renderPracticeCard(); } };
  document.getElementById('pNext').onclick=()=>{ if(practiceState.idx < mcqs.length-1){ practiceState.idx++; renderPracticeCard(); } else { finishPractice(); } };
  document.getElementById('pSkip').onclick=()=>{ if(practiceState.idx < mcqs.length-1){ practiceState.idx++; renderPracticeCard(); } else { finishPractice(); } };
}
function renderPracticeCard(){
  const s=practiceState; if(!s) return;
  const mcq=s.mcqs[s.idx];
  const ans=s.answers[mcq.id];
  const prog=document.getElementById('pProgress'); if(prog) prog.style.width=((s.idx+1)/s.mcqs.length*100)+'%';
  const badge=document.querySelector('#timerDisplay')?.nextElementSibling; if(badge) badge.textContent=`${s.idx+1} / ${s.mcqs.length}`;
  const card=document.getElementById('pCard'); if(!card) return;
  card.innerHTML=`
    <div class="mcq-card">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:14px;"><div style="display:flex;gap:8px;"><span class="badge mono">Q${mcq.number||s.idx+1}</span><span class="badge badge-${(mcq.difficulty||'Intermediate').toLowerCase()}">${mcq.difficulty||''}</span></div><span class="badge">${(DB.getData().topics.find(t=>t.id===mcq.topicId)||{}).name||'Mixed'}</span></div>
      <div class="q-text">${mcq.question}</div>
      <div id="pOptions">${mcq.options.map(o=>`<div class="option ${ans?.selected===o.label? 'selected':''} ${ans? (o.label===mcq.correctAnswer?'correct':'') : ''} ${ans && ans.selected===o.label && !ans.isCorrect? 'wrong':''}" data-opt="${o.label}"><span class="key">${o.label}</span><span>${o.text}</span></div>`).join('')}</div>
      ${ans? `<div style="margin-top:18px;">${renderExplanation(mcq, ans.selected)}</div>`:''}
    </div>`;
  if(!ans){
    card.querySelectorAll('#pOptions .option').forEach(el=>{
      el.addEventListener('click', ()=>{
        const sel=el.dataset.opt;
        const isCorrect=sel===mcq.correctAnswer;
        const timeSpent=Math.round((Date.now()-s.questionStart)/1000);
        s.answers[mcq.id]={selected:sel, isCorrect, timeSpent};
        const topicId=mcq.topicId || DB.getData().topics.find(t=>t.mcqs.some(m=>m.id===mcq.id))?.id;
        DB.logAttempt({topicId, mcqId:mcq.id, selected:sel, correctAnswer:mcq.correctAnswer, isCorrect, timeSpent, difficulty:mcq.difficulty, subjectId:DB.getData().topics.find(t=>t.id===topicId)?.subjectId});
        renderPracticeCard();
      });
    });
  }
  s.questionStart=Date.now();
}
function startTimer(){ clearInterval(timerInt); if(!practiceState || !practiceState.timerPerQ) return; timerInt=setInterval(()=>{ practiceState.timeLeft--; const el=document.getElementById('timerDisplay'); if(el) el.textContent=formatTime(practiceState.timeLeft); if(practiceState.timeLeft<=0){ if(practiceState.idx < practiceState.mcqs.length-1){ practiceState.idx++; practiceState.timeLeft=practiceState.timerPerQ; renderPracticeCard(); } else { finishPractice(); } } },1000); }
function formatTime(s){ const m=Math.floor(s/60); const sec=s%60; return `${m}:${String(sec).padStart(2,'0')}`; }
function finishPractice(){
  clearInterval(timerInt); const s=practiceState; if(!s) return;
  const total=s.mcqs.length; const answered=Object.keys(s.answers).length; const correct=Object.values(s.answers).filter(a=>a.isCorrect).length; const acc=answered? Math.round(correct/answered*100):0;
  const appEl=$app(); if(!appEl) return;
  appEl.innerHTML=`<div class="card card-lg" style="text-align:center;padding:40px;"><h1 class="serif" style="font-size:38px;">Practice Complete</h1><p style="color:var(--text2);">${total} Qs • ${answered} answered</p><div class="grid grid-3" style="max-width:520px;margin:20px auto;"><div class="card"><div class="label">Accuracy</div><div style="font-size:28px;font-weight:800;font-family:var(--font-content);">${acc}%</div></div><div class="card"><div class="label">Correct</div><div style="font-size:28px;font-weight:800;">${correct}/${answered}</div></div><div class="card"><div class="label">Time</div><div style="font-size:28px;font-weight:800;">${Math.round((Date.now()-s.startTime)/1000/60)}m</div></div></div><div style="display:flex;gap:10px;justify-content:center;"><a class="btn" href="#/dashboard">Dashboard</a><a class="btn btn-primary" href="#/custom">New Practice</a></div></div>`;
}

function renderCustomSetup(){
  const data=DB.getData(); const params=new URLSearchParams(location.hash.split('?')[1]||''); const pre=params.get('pre');
  const appEl=$app(); if(!appEl) return;
  appEl.innerHTML=`
    <h1 class="serif" style="margin:0 0 8px;font-size:36px;">Custom Practice</h1>
    <p style="color:var(--text2);margin:0 0 20px;font-size:15px;">Select topics with checkboxes, then set filters.</p>
    <div class="grid grid-2">
      <div class="card card-lg"><h3 style="font-family:var(--font-content);font-size:20px;margin:0 0 4px;">1. Select Topics</h3><div style="display:flex;gap:8px;margin:12px 0;"><button class="btn btn-sm" id="selAll">All</button><button class="btn btn-sm" id="selNone">Clear</button><input id="topicFilter" class="input" placeholder="Filter..." style="flex:1;"></div><div class="check-list" id="topicCheckList">${data.subjects.map(subj=>{ const topics=data.topics.filter(t=>t.subjectId===subj.id); return `<div style="margin-bottom:14px;"><div style="font-weight:700;font-size:12px;color:var(--text2);margin-bottom:6px;display:flex;gap:8px;"><input type="checkbox" class="subj-check" data-subj="${subj.id}"> ${subj.icon} ${subj.name}</div>${topics.map(t=>`<label class="check-item"><input type="checkbox" class="topic-check" value="${t.id}" ${pre===t.id?'checked':''}> <span style="font-size:14px;">${t.name}</span><span style="margin-left:auto;color:var(--text3);font-size:11px;">${t.mcqs?.length||0}</span></label>`).join('') || '<div style="font-size:12px;color:var(--text3);">No topics</div>'}</div>`; }).join('')}</div></div>
      <div class="grid" style="gap:16px;">
        <div class="card"><h3 style="font-family:var(--font-content);margin:0 0 10px;">2. Filters</h3><div style="margin-bottom:14px;"><div class="label">Difficulties</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">${['Beginner','Intermediate','Advanced','Expert'].map(d=>`<label class="pill-filter active"><input type="checkbox" class="diff-check" value="${d}" checked style="display:none;"> ${d}</label>`).join('')}</div></div><div class="grid grid-2"><div><label class="label">Count</label><input id="qCount" class="input" type="number" value="20" min="1" max="200" style="margin-top:6px;"></div><div><label class="label">Timer sec (0=off)</label><input id="qTimer" class="input" type="number" value="${data.settings.timerPerQuestion}" min="0" max="600" style="margin-top:6px;"></div></div><div style="display:flex;gap:8px;margin-top:12px;"><label class="pill-filter active"><input type="checkbox" id="randCheck" checked style="display:none;"> Randomize</label></div></div>
        <div class="card"><h3 style="font-family:var(--font-content);margin:0 0 10px;">3. Start</h3><div id="customSummary" style="background:var(--bg4);border:1px solid var(--border);border-radius:10px;padding:12px;font-size:13.5px;color:var(--text2);margin-bottom:12px;">Select topics.</div><button class="btn btn-primary" style="width:100%;padding:14px;font-size:16px;" id="startCustom">Start Custom Practice →</button><div style="display:flex;gap:8px;margin-top:8px;"><a class="btn" style="flex:1;" href="#/practice?mode=mistakes">Mistakes Only</a><a class="btn" style="flex:1;" href="#/practice?mode=bookmarks">Bookmarks Only</a></div></div>
      </div>
    </div>`;
  const updateSummary=()=>{
    const selected=[...document.querySelectorAll('.topic-check:checked')].map(c=>c.value);
    const diffs=[...document.querySelectorAll('.diff-check')].filter(c=>c.closest('.pill-filter').classList.contains('active')).map(c=>c.value);
    const count=parseInt(document.getElementById('qCount')?.value||0);
    let total=0;
    selected.forEach(id=>{ const t=data.topics.find(x=>x.id===id); if(t) total+= diffs.length? t.mcqs.filter(m=> diffs.includes(m.difficulty)).length : t.mcqs.length; });
    const el=document.getElementById('customSummary'); if(el) el.innerHTML=`${selected.length} topics • ${total} Qs available • ${diffs.join(', ')} • will take ${Math.min(count,total)}`;
  };
  document.getElementById('selAll').onclick=()=>{ document.querySelectorAll('.topic-check').forEach(c=>c.checked=true); updateSummary(); };
  document.getElementById('selNone').onclick=()=>{ document.querySelectorAll('.topic-check').forEach(c=>c.checked=false); updateSummary(); };
  document.getElementById('topicFilter')?.addEventListener('input', e=>{ const q=e.target.value.toLowerCase(); document.querySelectorAll('#topicCheckList .check-item').forEach(it=>{ it.style.display=it.textContent.toLowerCase().includes(q)?'':'none'; }); });
  document.querySelectorAll('.subj-check').forEach(cb=> cb.addEventListener('change', ()=>{ const sid=cb.dataset.subj; const topics=data.topics.filter(t=>t.subjectId===sid); topics.forEach(t=>{ const el=document.querySelector(`.topic-check[value="${t.id}"]`); if(el) el.checked=cb.checked; }); updateSummary(); }));
  document.querySelectorAll('.pill-filter').forEach(pill=>{
    pill.addEventListener('click', ()=>{ const cb=pill.querySelector('input'); if(cb.type==='checkbox'){ cb.checked=!cb.checked; pill.classList.toggle('active', cb.checked); } updateSummary(); });
  });
  document.querySelectorAll('.topic-check,.diff-check,#qCount').forEach(el=> el.addEventListener('change', updateSummary));
  document.getElementById('qCount')?.addEventListener('input', updateSummary);
  document.getElementById('startCustom').onclick=()=>{
    const selected=[...document.querySelectorAll('.topic-check:checked')].map(c=>c.value);
    const diffs=[...document.querySelectorAll('.diff-check')].filter(c=>c.closest('.pill-filter').classList.contains('active')).map(c=>c.value);
    const count=document.getElementById('qCount')?.value||'20';
    const timer=document.getElementById('qTimer')?.value||'0';
    const rand=document.getElementById('randCheck')?.checked? '1':'0';
    if(!selected.length) return alert('Select at least one topic');
    location.hash=`#/practice?mode=custom&topics=${selected.join(',')}&diffs=${diffs.join(',')}&count=${count}&timer=${timer}&rand=${rand}`;
  };
  updateSummary();
}

function renderBookmarks(){
  const data=DB.getData(); const bms=data.progress.bookmarks; const appEl=$app(); if(!appEl) return;
  const all=[]; data.topics.forEach(t=>{ t.mcqs.forEach(m=>{ if(bms.includes(m.id)) all.push({...m, topicId:t.id, topicName:t.name}); }); });
  appEl.innerHTML=`<h1 class="serif" style="font-size:36px;">Bookmarks</h1><p style="color:var(--text2);">${all.length} saved</p><div style="margin:16px 0;"><a class="btn btn-primary" href="#/practice?mode=bookmarks">Practice Bookmarks →</a></div><div class="grid">${all.map(m=>`<div class="mcq-card"><div style="display:flex;justify-content:space-between;"><span class="badge">${m.topicName}</span><button class="btn btn-sm" data-unbm="${m.id}">Remove</button></div><div class="q-text" style="margin-top:12px;">${m.question}</div><div style="margin-top:8px;font-size:13px;color:var(--text2);">Ans: ${m.correctAnswer}</div></div>`).join('') || '<div class="card">No bookmarks yet.</div>'}</div>`;
  appEl.querySelectorAll('[data-unbm]').forEach(b=> b.addEventListener('click', ()=>{ DB.toggleBookmark(b.dataset.unbm); renderBookmarks(); }));
}

function renderHistory(){
  const data=DB.getData(); const attempts=[...data.progress.attempts].reverse().slice(0,100); const appEl=$app(); if(!appEl) return;
  appEl.innerHTML=`<h1 class="serif" style="font-size:36px;">History & Progress</h1><div class="card" style="margin-top:16px;"><div class="table-wrap"><table><thead><tr><th>Time</th><th>Topic</th><th>Result</th><th>Time</th></tr></thead><tbody>${attempts.map(a=>{ const t=data.topics.find(x=>x.id===a.topicId); return `<tr><td style="font-size:12px;">${new Date(a.timestamp).toLocaleString()}</td><td>${t?.name||'—'}</td><td><span class="badge ${a.isCorrect?'badge-beginner':'badge-expert'}">${a.isCorrect?'✓':'✗'}</span></td><td>${a.timeSpent||0}s</td></tr>`; }).join('') || '<tr><td colspan=4>No history</td></tr>'}</tbody></table></div></div>`;
}

function renderAdmin(){
  const data=DB.getData(); const appEl=$app(); if(!appEl) return;
  appEl.innerHTML=`
    <h1 class="serif" style="font-size:36px;margin:0 0 8px;">Admin Panel</h1>
    <p style="color:var(--text2);margin:0 0 18px;font-size:14px;">Manage subjects, import topics via JSON, and manually edit all content.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px;">
      <button class="btn btn-sm topic-tab active" data-admin-tab="import">Import Topic</button>
      <button class="btn btn-sm topic-tab" data-admin-tab="editor">Edit Content</button>
      <button class="btn btn-sm topic-tab" data-admin-tab="subjects">Subjects</button>
      <button class="btn btn-sm topic-tab" data-admin-tab="topics">All Topics</button>
      <button class="btn btn-sm topic-tab" data-admin-tab="backup">Backup / Restore</button>
    </div>
    <div id="adminContent"></div>
  `;
  const $ac=()=>document.getElementById('adminContent');
  const switchTab=(tab)=>{
    appEl.querySelectorAll('[data-admin-tab]').forEach(b=> b.classList.toggle('active', b.dataset.adminTab===tab));
    const cont=$ac(); if(!cont) return;
    if(tab==='import'){
      cont.innerHTML=`<div class="grid grid-2">
        <div class="card card-lg"><h3>Import Single Topic JSON</h3>
          <div style="margin-top:12px;"><label class="label">Subject</label><select id="importSubject" class="select">${data.subjects.map(s=>`<option value="${s.id}">${s.name}</option>`).join('')}</select></div>
          <div style="margin-top:12px;"><label class="label">Paste JSON or Upload</label><input id="importFile" type="file" accept=".json" class="input"><textarea id="importText" class="textarea" placeholder="Paste topic JSON here..." style="margin-top:8px;min-height:220px;"></textarea>
          <button class="btn btn-primary" id="doImport" style="margin-top:10px;width:100%;">Import Topic</button>
        </div>
        <div class="card card-lg"><h3>Manual Create Topic</h3>
          <div style="margin-top:12px;"><label class="label">Topic Name</label><input id="manualTopicName" class="input" placeholder="e.g. Thyroid Anatomy"></div>
          <div style="margin-top:10px;"><label class="label">Subject</label><select id="manualSubject" class="select">${data.subjects.map(s=>`<option value="${s.id}">${s.name}</option>`).join('')}</select></div>
          <button class="btn" id="createManualTopic" style="margin-top:12px;width:100%;">Create Empty Topic</button>
        </div>
      </div>`;
      document.getElementById('importFile')?.addEventListener('change', async e=>{ const f=e.target.files[0]; if(!f) return; document.getElementById('importText').value=await f.text(); });
      document.getElementById('doImport').onclick=()=>{
        const txt=document.getElementById('importText').value.trim(); const subjId=document.getElementById('importSubject').value;
        if(!txt) return alert('Paste JSON'); if(!subjId) return alert('Create subject first');
        try{ const parsed=DB.parseTopicImport(txt); DB.importTopicFromParsed(subjId, parsed); alert(`Imported ${parsed.name} with ${parsed.mcqs.length} MCQs`); renderAdmin(); switchTab('topics'); }catch(err){ alert('Import error: '+err.message); }
      };
      document.getElementById('createManualTopic').onclick=()=>{
        const name=document.getElementById('manualTopicName').value.trim(); const subjId=document.getElementById('manualSubject').value;
        if(!name) return alert('Name required'); if(!subjId) return alert('Subject required');
        const parsed={name, blueprint:[], mcqs:[], summary:{masterSummary:'',cheatSheet:'',keyTables:[],flowcharts:[],vivaQuestions:[],highYieldFacts:[],examTraps:[],rapidFire:{questions:[],answerKey:[]}}};
        DB.importTopicFromParsed(subjId, parsed); alert('Created'); renderAdmin(); switchTab('editor');
      };
    } else if(tab==='editor'){
      cont.innerHTML=`<div class="card card-lg">
        <h3>Edit Content Manually</h3>
        <div class="grid grid-2" style="margin-top:12px;">
          <div><label class="label">Select Topic</label><select id="editTopicSelect" class="select"><option value="">-- Choose topic --</option>${data.topics.map(t=>`<option value="${t.id}">${t.name} (${t.mcqs.length} MCQs)</option>`).join('')}</select></div>
          <div style="display:flex;align-items:flex-end;gap:8px;"><button class="btn" id="editRefresh" style="flex:1;">Refresh</button><button class="btn btn-danger" id="editDeleteTopic" style="flex:1;">Delete Topic</button></div>
        </div>
        <div id="editArea" style="margin-top:20px;"><div style="color:var(--text3);text-align:center;padding:40px;border:1px dashed var(--border);border-radius:10px;">Select a topic to edit</div></div>
      </div>`;
      const editSelect=document.getElementById('editTopicSelect');
      const editArea=document.getElementById('editArea');
      document.getElementById('editRefresh').onclick=()=>{ renderAdmin(); switchTab('editor'); };
      document.getElementById('editDeleteTopic').onclick=()=>{
        const tid=editSelect.value; if(!tid) return alert('Select topic');
        if(confirm('Delete this topic?')){ DB.deleteTopic(tid); alert('Deleted'); renderAdmin(); switchTab('topics'); }
      };
      editSelect.addEventListener('change', ()=>{
        const tid=editSelect.value; if(!tid){ editArea.innerHTML='<div style="color:var(--text3);text-align:center;padding:40px;">Select a topic</div>'; return; }
        const topic=data.topics.find(t=>t.id===tid);
        if(!topic) return;
        editArea.innerHTML=`
          <div style="display:grid;gap:20px;">
            <div class="card"><h4>Topic Info</h4>
              <div class="grid grid-2" style="margin-top:10px;">
                <div><label class="label">Topic Name</label><input id="eTopicName" class="input" value="${topic.name.replace(/"/g,'&quot;')}"></div>
                <div><label class="label">Subject</label><select id="eTopicSubject" class="select">${data.subjects.map(s=>`<option value="${s.id}" ${s.id===topic.subjectId?'selected':''}>${s.name}</option>`).join('')}</select></div>
              </div>
              <div style="margin-top:10px;"><label class="label">Blueprint (comma separated)</label><input id="eBlueprint" class="input" value="${(topic.blueprint||[]).join(', ')}"></div>
              <button class="btn btn-primary" id="saveTopicInfo" style="margin-top:10px;">Save Topic Info</button>
            </div>
            <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;"><h4>MCQs (${topic.mcqs.length})</h4><button class="btn btn-sm" id="addNewMcq">+ Add MCQ</button></div>
              <div id="mcqList" style="margin-top:12px;display:grid;gap:12px;max-height:500px;overflow:auto;">
                ${topic.mcqs.map((m,idx)=>`<div class="card" style="background:var(--bg4);padding:14px;display:flex;justify-content:space-between;align-items:center;"><div><div style="font-weight:700;font-size:14px;">Q${m.number}: ${m.question.slice(0,80)}...</div><div style="font-size:11px;color:var(--text3);">${m.difficulty} • ${m.correctAnswer}</div></div><div style="display:flex;gap:6px;"><button class="btn btn-sm" data-edit-mcq="${m.id}">Edit</button><button class="btn btn-sm btn-danger" data-del-mcq="${m.id}">Del</button></div></div>`).join('') || '<div style="color:var(--text3);">No MCQs yet</div>'}
              </div>
            </div>
            <div class="grid grid-2">
              <div class="card"><h4>Master Summary</h4><textarea id="eSummary" class="textarea" style="min-height:180px;">${topic.summary.masterSummary||''}</textarea><button class="btn btn-sm" data-save-summary="masterSummary" style="margin-top:8px;">Save Summary</button></div>
              <div class="card"><h4>Cheat Sheet</h4><textarea id="eCheat" class="textarea" style="min-height:180px;font-family:var(--font-mono);font-size:13px;">${topic.summary.cheatSheet||''}</textarea><button class="btn btn-sm" data-save-summary="cheatSheet" style="margin-top:8px;">Save Cheat Sheet</button></div>
            </div>
            <div class="grid grid-2">
              <div class="card"><h4>High-Yield Facts (one per line)</h4><textarea id="eHighYield" class="textarea" style="min-height:150px;">${(topic.summary.highYieldFacts||[]).map(f=> typeof f==='string'? f : f.text||'').join('\n')}</textarea><button class="btn btn-sm" data-save-list="highYieldFacts" style="margin-top:8px;">Save Facts</button></div>
              <div class="card"><h4>Exam Traps (one per line)</h4><textarea id="eTraps" class="textarea" style="min-height:150px;">${(topic.summary.examTraps||[]).map(t=> typeof t==='string'? t : t.title||'').join('\n')}</textarea><button class="btn btn-sm" data-save-list="examTraps" style="margin-top:8px;">Save Traps</button></div>
            </div>
            <div class="card"><h4>Flowcharts (JSON)</h4><textarea id="eFlows" class="textarea" style="min-height:140px;">${JSON.stringify(topic.summary.flowcharts||[], null, 2)}</textarea><button class="btn btn-sm" data-save-json="flowcharts" style="margin-top:8px;">Save Flowcharts</button></div>
          </div>
        `;
        document.getElementById('saveTopicInfo').onclick=()=>{
          const name=document.getElementById('eTopicName').value.trim();
          const subj=document.getElementById('eTopicSubject').value;
          const bp=document.getElementById('eBlueprint').value.split(',').map(s=>s.trim()).filter(Boolean);
          if(!name) return alert('Name required');
          DB.updateTopic(tid, {name, subjectId:subj, blueprint:bp});
          alert('Saved'); renderAdmin(); switchTab('editor'); 
          setTimeout(()=>{ const sel=document.getElementById('editTopicSelect'); if(sel){ sel.value=tid; sel.dispatchEvent(new Event('change')); } },100);
        };
        document.getElementById('addNewMcq').onclick=()=> openMcqEditor(tid, null);
        editArea.querySelectorAll('[data-edit-mcq]').forEach(b=> b.addEventListener('click', ()=> openMcqEditor(tid, b.dataset.editMcq)));
        editArea.querySelectorAll('[data-del-mcq]').forEach(b=> b.addEventListener('click', ()=>{
          if(!confirm('Delete MCQ?')) return;
          const t=DB.getData().topics.find(x=>x.id===tid);
          t.mcqs=t.mcqs.filter(m=>m.id!==b.dataset.delMcq);
          DB.updateTopic(tid, {mcqs:t.mcqs});
          alert('Deleted'); editSelect.dispatchEvent(new Event('change'));
        }));
        editArea.querySelectorAll('[data-save-summary]').forEach(b=>{
          b.addEventListener('click', ()=>{
            const t=DB.getData().topics.find(x=>x.id===tid);
            const key=b.dataset.saveSummary;
            if(key==='masterSummary') t.summary.masterSummary=document.getElementById('eSummary').value;
            if(key==='cheatSheet') t.summary.cheatSheet=document.getElementById('eCheat').value;
            DB.updateTopic(tid, {summary:t.summary}); alert('Saved');
          });
        });
        editArea.querySelectorAll('[data-save-list]').forEach(b=>{
          b.addEventListener('click', ()=>{
            const t=DB.getData().topics.find(x=>x.id===tid);
            const key=b.dataset.saveList;
            if(key==='highYieldFacts') t.summary.highYieldFacts=document.getElementById('eHighYield').value.split('\n').filter(Boolean);
            if(key==='examTraps') t.summary.examTraps=document.getElementById('eTraps').value.split('\n').filter(Boolean);
            DB.updateTopic(tid, {summary:t.summary}); alert('Saved');
          });
        });
        editArea.querySelectorAll('[data-save-json]').forEach(b=>{
          b.addEventListener('click', ()=>{
            const t=DB.getData().topics.find(x=>x.id===tid);
            const key=b.dataset.saveJson;
            try{
              if(key==='flowcharts') t.summary.flowcharts=JSON.parse(document.getElementById('eFlows').value||'[]');
              DB.updateTopic(tid, {summary:t.summary}); alert('Saved');
            }catch(err){ alert('Invalid JSON: '+err.message); }
          });
        });
      });
    } else if(tab==='subjects'){
      cont.innerHTML=`<div class="grid grid-2"><div class="card card-lg"><h3>Add Subject</h3><div style="display:grid;gap:10px;margin-top:12px;"><input id="subjName" class="input" placeholder="Subject name"><div class="grid grid-2"><input id="subjColor" type="color" class="input" value="#8C1D2B"><input id="subjIcon" class="input" placeholder="Icon emoji" value="📚"></div><button class="btn btn-primary" id="addSubj">Add Subject</button></div></div><div class="card card-lg"><h3>All Subjects (${data.subjects.length})</h3><div class="grid" style="gap:8px;margin-top:12px;">${data.subjects.map(s=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:10px;border:1px solid var(--border);border-radius:8px;"><div style="display:flex;gap:10px;align-items:center;"><span style="width:32px;height:32px;border-radius:8px;background:${s.color}20;border:1px solid ${s.color}40;display:grid;place-items:center;">${s.icon}</span><span style="font-weight:600;">${s.name}</span></div><div style="display:flex;gap:6px;"><button class="btn btn-sm" data-edit-subj="${s.id}">Edit</button><button class="btn btn-sm btn-danger" data-del-subj="${s.id}">Del</button></div></div>`).join('') || 'No subjects'}</div></div></div>`;
      document.getElementById('addSubj').onclick=()=>{ const name=document.getElementById('subjName').value.trim(); if(!name) return alert('Name required'); DB.addSubject(name, document.getElementById('subjColor').value, document.getElementById('subjIcon').value||'📚'); renderAdmin(); switchTab('subjects'); };
      cont.querySelectorAll('[data-del-subj]').forEach(b=> b.addEventListener('click', ()=>{ if(confirm('Delete subject and its topics?')){ DB.deleteSubject(b.dataset.delSubj); renderAdmin(); switchTab('subjects'); } }));
      cont.querySelectorAll('[data-edit-subj]').forEach(b=> b.addEventListener('click', ()=>{ const subj=data.subjects.find(s=>s.id===b.dataset.editSubj); const nn=prompt('New name', subj.name); if(nn) DB.updateSubject(subj.id, {name:nn}); renderAdmin(); switchTab('subjects'); }));
    } else if(tab==='topics'){
      cont.innerHTML=`<div class="card"><div style="display:flex;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px;"><h3>All Topics (${data.topics.length})</h3><input id="adminTopicSearch" class="input" placeholder="Search..." style="max-width:200px;"></div><div class="table-wrap"><table><thead><tr><th>Topic</th><th>Subject</th><th>MCQs</th><th>Actions</th></tr></thead><tbody id="adminTopicBody">${data.topics.map(t=>{ const subj=data.subjects.find(s=>s.id===t.subjectId); return `<tr><td>${t.name}</td><td>${subj?.name||'—'}</td><td>${t.mcqs?.length||0}</td><td><a class="btn btn-sm" href="#/topic/${t.id}">View</a> <button class="btn btn-sm" data-del-topic="${t.id}">Del</button> <button class="btn btn-sm" data-edit-topic="${t.id}">Edit</button></td></tr>`; }).join('')}</tbody></table></div></div>`;
      document.getElementById('adminTopicSearch')?.addEventListener('input', e=>{ const q=e.target.value.toLowerCase(); document.querySelectorAll('#adminTopicBody tr').forEach(tr=>{ tr.style.display=tr.textContent.toLowerCase().includes(q)?'':'none'; }); });
      cont.querySelectorAll('[data-del-topic]').forEach(b=> b.addEventListener('click', ()=>{ if(confirm('Delete topic?')){ DB.deleteTopic(b.dataset.delTopic); renderAdmin(); switchTab('topics'); } }));
      cont.querySelectorAll('[data-edit-topic]').forEach(b=> b.addEventListener('click', ()=>{ renderAdmin(); switchTab('editor'); setTimeout(()=>{ const sel=document.getElementById('editTopicSelect'); if(sel){ sel.value=b.dataset.editTopic; sel.dispatchEvent(new Event('change')); } },100); }));
    } else if(tab==='backup'){
      cont.innerHTML=`<div class="grid grid-2"><div class="card card-lg"><h3>Export / Backup</h3><p style="color:var(--text2);font-size:13px;">Export everything as JSON</p><div style="display:grid;gap:10px;margin-top:16px;"><button class="btn btn-primary" id="globalExportBtn">Export Full Backup JSON</button></div><div style="margin-top:12px;font-size:12px;color:var(--text3);">${data.subjects.length} subjects, ${data.topics.length} topics, ${data.topics.reduce((s,t)=>s+t.mcqs.length,0)} MCQs</div></div><div class="card card-lg"><h3>Import / Restore</h3><input id="backupFile" type="file" accept=".json" class="input" style="margin-top:12px;"><textarea id="backupText" class="textarea" placeholder="Paste backup JSON" style="margin-top:8px;"></textarea><button class="btn" id="importBackupBtn" style="margin-top:8px;">Restore Backup</button><button class="btn" style="border-color:var(--danger);color:var(--danger);margin-top:8px;" id="clearAllBtn">Clear All Data</button></div></div>`;
      document.getElementById('globalExportBtn').onclick=()=>DB.exportFullJSON();
      document.getElementById('backupFile')?.addEventListener('change', async e=>{ const f=e.target.files[0]; if(!f) return; document.getElementById('backupText').value=await f.text(); });
      document.getElementById('importBackupBtn').onclick=()=>{ const txt=document.getElementById('backupText').value.trim(); if(!txt) return alert('Paste JSON'); try{ const obj=JSON.parse(txt); if(confirm(`Restore ${obj.subjects?.length||0} subjects, ${obj.topics?.length||0} topics?`)){ DB.importFullJSON(obj); alert('Restored!'); location.reload(); } }catch(err){ alert('Invalid JSON: '+err.message); } };
      document.getElementById('clearAllBtn').onclick=()=>{ if(confirm('Clear ALL?')){ DB.clearAll(); location.reload(); } };
    }
  };
  switchTab('import');
  appEl.querySelectorAll('[data-admin-tab]').forEach(btn=> btn.addEventListener('click', ()=> switchTab(btn.dataset.adminTab)));
}

function openMcqEditor(topicId, mcqId){
  const data=DB.getData();
  const topic=data.topics.find(t=>t.id===topicId);
  if(!topic) return;
  let mcq = mcqId? topic.mcqs.find(m=>m.id===mcqId) : null;
  const isNew=!mcq;
  if(isNew){
    mcq={id:DB.uid(), number:topic.mcqs.length+1, difficulty:'Intermediate', phase:'Phase 1', learningObjective:'', question:'', options:[{label:'A',text:''},{label:'B',text:''},{label:'C',text:''},{label:'D',text:''}], correctAnswer:'A', explanation:{correct:'', incorrect:{}}, clinicalPearl:'', examTrap:'', memoryAid:'', conceptConnections:'', masteryCheck:''};
  }
  openModal(`
    <div style="max-width:680px;">
      <h3 style="margin:0 0 12px;font-family:var(--font-content);">${isNew?'Add':'Edit'} MCQ</h3>
      <div style="display:grid;gap:12px;max-height:70vh;overflow:auto;padding-right:6px;">
        <div class="grid grid-3"><div><label class="label">Number</label><input id="mNumber" type="number" class="input" value="${mcq.number}"></div><div><label class="label">Difficulty</label><select id="mDiff" class="select"><option ${mcq.difficulty==='Beginner'?'selected':''}>Beginner</option><option ${mcq.difficulty==='Intermediate'?'selected':''}>Intermediate</option><option ${mcq.difficulty==='Advanced'?'selected':''}>Advanced</option><option ${mcq.difficulty==='Expert'?'selected':''}>Expert</option></select></div><div><label class="label">Phase</label><input id="mPhase" class="input" value="${mcq.phase}"></div></div>
        <div><label class="label">Learning Objective</label><input id="mObj" class="input" value="${(mcq.learningObjective||'').replace(/"/g,'&quot;')}"></div>
        <div><label class="label">Question</label><textarea id="mQ" class="textarea" style="min-height:80px;">${mcq.question}</textarea></div>
        <div class="grid grid-2">
          ${['A','B','C','D'].map((L,i)=>`<div><label class="label">Option ${L}</label><input id="mOpt${L}" class="input" value="${(mcq.options[i]?.text||'').replace(/"/g,'&quot;')}"></div>`).join('')}
        </div>
        <div><label class="label">Correct Answer</label><select id="mCorrect" class="select"><option value="A" ${mcq.correctAnswer==='A'?'selected':''}>A</option><option value="B" ${mcq.correctAnswer==='B'?'selected':''}>B</option><option value="C" ${mcq.correctAnswer==='C'?'selected':''}>C</option><option value="D" ${mcq.correctAnswer==='D'?'selected':''}>D</option></select></div>
        <div><label class="label">Explanation - Why Correct</label><textarea id="mExpCorrect" class="textarea">${mcq.explanation.correct||''}</textarea></div>
        <div class="grid grid-2">
          ${['A','B','C','D'].map(L=>`<div><label class="label">Why ${L} incorrect</label><input id="mExp${L}" class="input" value="${(mcq.explanation.incorrect?.[L]||'').replace(/"/g,'&quot;')}"></div>`).join('')}
        </div>
        <div><label class="label">Clinical Pearl</label><textarea id="mPearl" class="textarea" style="min-height:60px;">${mcq.clinicalPearl||''}</textarea></div>
        <div><label class="label">Exam Trap</label><textarea id="mTrap" class="textarea" style="min-height:60px;">${mcq.examTrap||''}</textarea></div>
        <div style="display:flex;gap:8px;margin-top:8px;"><button class="btn btn-primary" id="saveMcq" style="flex:1;">Save MCQ</button><button class="btn" onclick="closeModal()" style="flex:1;">Cancel</button></div>
      </div>
    </div>
  `);
  document.getElementById('saveMcq').onclick=()=>{
    const newMcq={
      id:mcq.id,
      number:parseInt(document.getElementById('mNumber').value)||1,
      difficulty:document.getElementById('mDiff').value,
      phase:document.getElementById('mPhase').value||'Phase 1',
      learningObjective:document.getElementById('mObj').value,
      question:document.getElementById('mQ').value.trim(),
      options:['A','B','C','D'].map(L=>({label:L, text:document.getElementById('mOpt'+L).value.trim()})),
      correctAnswer:document.getElementById('mCorrect').value,
      explanation:{correct:document.getElementById('mExpCorrect').value, incorrect:{A:document.getElementById('mExpA').value, B:document.getElementById('mExpB').value, C:document.getElementById('mExpC').value, D:document.getElementById('mExpD').value}},
      clinicalPearl:document.getElementById('mPearl').value,
      examTrap:document.getElementById('mTrap').value,
      memoryAid:'', conceptConnections:'', masteryCheck:''
    };
    if(!newMcq.question) return alert('Question required');
    if(newMcq.options.some(o=>!o.text)) return alert('All 4 options required');
    const d=DB.getData();
    const t=d.topics.find(x=>x.id===topicId);
    if(isNew) t.mcqs.push(newMcq); else { const idx=t.mcqs.findIndex(m=>m.id===mcqId); if(idx>=0) t.mcqs[idx]=newMcq; }
    DB.updateTopic(topicId, {mcqs:t.mcqs});
    closeModal(); alert('Saved');
    renderAdmin(); 
    // reopen editor
    setTimeout(()=>{
      const tabBtn=document.querySelector('[data-admin-tab="editor"]');
      if(tabBtn){ tabBtn.click(); setTimeout(()=>{ const sel=document.getElementById('editTopicSelect'); if(sel){ sel.value=topicId; sel.dispatchEvent(new Event('change')); } },150); }
    },100);
  };
}

function renderSettings(){
  const data=DB.getData();
  const appEl=$app(); if(!appEl) return;
  appEl.innerHTML=`
    <h1 class="serif" style="font-size:36px;margin:0 0 8px;">Settings & Personalization</h1>
    <p style="color:var(--text2);font-size:14px;margin:0 0 20px;">Customize theme, fonts, and readability - inspired by Paper Room.</p>
    <div class="grid grid-2">
      <div class="card card-lg">
        <h3 style="font-family:var(--font-content);font-size:20px;margin:0 0 14px;">Appearance</h3>
        <div style="display:grid;gap:16px;">
          <div><label class="label">Theme</label><div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;">
            <button class="btn ${data.settings.theme==='paper'?'btn-primary':' '}" data-theme-btn="paper">📄 Paper</button>
            <button class="btn ${data.settings.theme==='light'?'btn-primary':' '}" data-theme-btn="light">☀️ Light</button>
            <button class="btn ${data.settings.theme==='dark'?'btn-primary':' '}" data-theme-btn="dark">🌙 Dark</button>
          </div></div>
          <div><label class="label">Font Family</label><select id="fontFamily" class="select">
            <option value="serif" ${data.settings.fontFamily==='serif'?'selected':''}>Serif - Paper Room</option>
            <option value="sans" ${data.settings.fontFamily==='sans'?'selected':''}>Sans - Clean</option>
            <option value="dyslexic" ${data.settings.fontFamily==='dyslexic'?'selected':''}>Dyslexic-friendly</option>
          </select></div>
          <div class="grid grid-2">
            <div><label class="label">Font Size: <span id="fontSizeVal">${data.settings.fontSize}px</span></label><input id="fontSize" type="range" min="14" max="22" step="1" value="${data.settings.fontSize}" style="width:100%;margin-top:8px;"></div>
            <div><label class="label">Line Height: <span id="lineHeightVal">${data.settings.lineHeight}</span></label><input id="lineHeight" type="range" min="1.4" max="2.2" step="0.05" value="${data.settings.lineHeight}" style="width:100%;margin-top:8px;"></div>
          </div>
          <button class="btn btn-primary" id="saveAppearance">Save Appearance</button>
        </div>
      </div>
      <div class="grid" style="gap:16px;">
        <div class="card card-lg"><h3>Practice Settings</h3><div style="display:grid;gap:12px;margin-top:12px;"><div><label class="label">Default Timer per Q (sec, 0=off)</label><input id="setTimer" type="number" class="input" value="${data.settings.timerPerQuestion}" min="0" max="600" style="margin-top:6px;"></div><button class="btn btn-primary" id="saveSettings">Save Settings</button></div></div>
        <div class="card card-lg"><h3>Data</h3><div style="color:var(--text2);font-size:13px;line-height:1.6;">Local-only. No server. Data in browser localStorage.</div><div style="display:grid;gap:8px;margin-top:16px;"><button class="btn btn-primary" id="globalExportBtn2">Export Backup JSON</button><button class="btn" id="clearProgressBtn">Clear Progress Only</button><div style="font-size:12px;color:var(--text3);">Used: ${Math.round(JSON.stringify(data).length/1024)} KB</div></div></div>
      </div>
    </div>
  `;
  appEl.querySelectorAll('[data-theme-btn]').forEach(b=>{
    b.addEventListener('click', ()=>{
      const theme=b.dataset.themeBtn;
      const d=DB.getData(); d.settings.theme=theme; DB.saveData(d);
      applyThemeSettings();
      appEl.querySelectorAll('[data-theme-btn]').forEach(x=> x.classList.toggle('btn-primary', x.dataset.themeBtn===theme));
    });
  });
  document.getElementById('fontFamily').addEventListener('change', e=>{
    const d=DB.getData(); d.settings.fontFamily=e.target.value; DB.saveData(d); applyThemeSettings();
  });
  document.getElementById('fontSize').addEventListener('input', e=>{
    const v=e.target.value; document.getElementById('fontSizeVal').textContent=v+'px';
    document.documentElement.style.setProperty('--base-size', v+'px');
    const d=DB.getData(); d.settings.fontSize=parseInt(v); DB.saveData(d);
  });
  document.getElementById('lineHeight').addEventListener('input', e=>{
    const v=e.target.value; document.getElementById('lineHeightVal').textContent=v;
    document.documentElement.style.setProperty('--line-height', v);
    const d=DB.getData(); d.settings.lineHeight=parseFloat(v); DB.saveData(d);
  });
  document.getElementById('saveAppearance').onclick=()=>{ alert('Appearance saved!'); };
  document.getElementById('saveSettings').onclick=()=>{ const d=DB.getData(); d.settings.timerPerQuestion=parseInt(document.getElementById('setTimer').value)||0; DB.saveData(d); alert('Saved'); };
  document.getElementById('globalExportBtn2').onclick=()=>DB.exportFullJSON();
  document.getElementById('clearProgressBtn').onclick=()=>{ if(confirm('Clear progress?')){ const d=DB.getData(); d.progress={attempts:[], bookmarks:[], streak:0, lastStudyDate:null}; DB.saveData(d); alert('Cleared'); renderSettings(); } };
}

document.addEventListener('DOMContentLoaded', ()=>{
  applyThemeSettings();
  const menuBtn=document.getElementById('menuBtn');
  const sidebar=document.getElementById('sidebar');
  if(menuBtn && sidebar){ menuBtn.addEventListener('click', ()=> sidebar.classList.toggle('open')); }
  document.addEventListener('click', e=>{ if(window.innerWidth<=900 && sidebar?.classList.contains('open') && !e.target.closest('#sidebar') && !e.target.closest('#menuBtn')) sidebar.classList.remove('open'); });
  qsa('.bottom-nav button').forEach(btn=> btn.addEventListener('click', ()=>{ location.hash=btn.dataset.go; }));
  window.addEventListener('hashchange', router);
  window.addEventListener('mastery:data:changed', updateGlobalProgress);
  if(!location.hash) location.hash='#/dashboard';
  router(); updateGlobalProgress();
});
if(document.readyState!=='loading'){ if(!location.hash) location.hash='#/dashboard'; applyThemeSettings(); router(); }
