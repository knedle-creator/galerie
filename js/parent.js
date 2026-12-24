// Pro rodiče: skryté za podržením nadpisu 3 s + PIN. PIN je jen dětská pojistka, ne zabezpečení.
import { $, $$, esc, pl } from './util.js';
import { S, save, exportBackup, importBackup, resetAll, getUserPacks, setUserPacks } from './store.js';
import { app, route, go, toHome, toast, modal } from './ui.js';
import { PACKS, ITEMS, KINDS, LOAD_ERRORS, SOON, validatePack, loadAll, status, previewOn, setPreview, czDate } from './packs.js';
import { hasTTS, voiceCount, micOK, englishVoices, voiceGender, speak, clearCast, castVoices, gendersUnknown, recCount, PEOPLE } from './speech.js';
import { P, g, PROFILES, setProfile } from './profile.js';

const SAMPLE = { f: 'Hello! I can swim and I can play the piano.', m: 'Hello! I can ride a bike and I can play football.' };
// Ukázková postava daného pohlaví z balíčků (ženy mají vyšší hlas, muži nižší).
const sampleWho = gg => Object.keys(PEOPLE).find(n => { const w = PEOPLE[n]; return (w.gender || (w.pitch >= 1.05 ? 'f' : w.pitch <= 0.95 ? 'm' : null)) === gg; });
const voiceList = g => englishVoices().filter(v => voiceGender(v) !== (g === 'f' ? 'm' : 'f')).slice(0, 8);
function voiceGroup(g) {
  const vs = voiceList(g), key = g === 'f' ? 'voiceF' : 'voiceM';
  if (!vs.length) return '';
  const cur = S[key] && vs.some(v => v.name === S[key]) ? S[key] : null;
  return `<h3 style="margin-top:1.2rem">${g === 'f' ? '👧 Ženský hlas' : '👦 Mužský hlas'}</h3>
    <p class="cz" style="margin:.2rem 0 .5rem">${g === 'f' ? 'Mluví ve cvičeních a za dívky a ženy v rozhovorech.' : 'Mluví za chlapce a muže v rozhovorech.'} Když v rozhovoru mluví dvě ženy (nebo dva muži), druhá postava dostane jiný hlas automaticky.</p>
    <div class="items">
     <label class="item" style="cursor:pointer"><input type="radio" name="${key}" value="" ${cur ? '' : 'checked'} style="width:1.3rem;height:1.3rem;flex:none">
      <span class="tx"><b>Vybrat automaticky</b><small>nejlepší dostupný (bez internetu sám přepne)</small></span></label>
     ${vs.map(v => `<label class="item" style="cursor:pointer">
      <input type="radio" name="${key}" value="${esc(v.name)}" ${v.name === cur ? 'checked' : ''} style="width:1.3rem;height:1.3rem;flex:none">
      <span class="tx"><b>${esc(v.name)}</b><small>${esc(v.lang)}${v.localService ? '' : ' · přes internet'}</small></span>
      <button class="say" type="button" data-try="${esc(v.name)}" data-g="${g}" aria-label="Přehrát ukázku">▶</button></label>`).join('')}</div>`;
}
// Telefon nepozná, který hlas je ženský a který mužský (Chrome na Androidu): jeden seznam a vysvětlení.
function voiceGroupUnknown() {
  const vs = englishVoices().slice(0, 8);
  const cur = S.voiceF && vs.some(v => v.name === S.voiceF) ? S.voiceF : null;
  return `<h3 style="margin-top:1.2rem">🔊 Hlas</h3>
    <div class="tip"><p style="margin:0">Tenhle telefon nabízí pro každý jazyk jen jeden hlas a neprozradí, jestli je mužský, nebo ženský. Mužské postavy proto appka mluví <b>stejným hlasem, ale výrazně hlubším</b>. Když v rozhovoru mluví dvě ženy nebo dva muži, druhá postava dostane jiný anglický přízvuk (např. australský), pokud ho telefon má.</p>
    <p style="margin:.5rem 0 0" class="cz">Který hlas se za „English United Kingdom“ skrývá, se nastavuje v Androidu: Nastavení → Usnadnění → Převod textu na řeč → u „Google“ ozubené kolo → Nainstalovat hlasová data → angličtina (Spojené království). Změna platí pro všechny postavy najednou.</p></div>
    <div class="row"><button class="btn ghost small" type="button" id="trycast">▶ Poslechnout ženský a mužský hlas</button></div>
    <div class="items">
     <label class="item" style="cursor:pointer"><input type="radio" name="voiceAll" value="" ${cur ? '' : 'checked'} style="width:1.3rem;height:1.3rem;flex:none">
      <span class="tx"><b>Vybrat automaticky</b><small>britská angličtina</small></span></label>
     ${vs.map(v => `<label class="item" style="cursor:pointer">
      <input type="radio" name="voiceAll" value="${esc(v.name)}" ${v.name === cur ? 'checked' : ''} style="width:1.3rem;height:1.3rem;flex:none">
      <span class="tx"><b>${esc(v.name)}</b><small>${esc(v.lang)}${v.localService ? '' : ' · přes internet'}</small></span>
      <button class="say" type="button" data-try="${esc(v.name)}" data-g="f" aria-label="Přehrát ukázku">▶</button></label>`).join('')}</div>`;
}
function voicePicker() {
  if (!englishVoices().length) return '<p class="cz">Telefon zatím nenabízí žádný anglický hlas.</p>';
  return `${gendersUnknown() ? voiceGroupUnknown() : voiceGroup('f') + voiceGroup('m')}
    <p class="cz">Hlasy „přes internet“ (např. Google) znějí nejpřirozeněji, ale potřebují připojení a čtený anglický text posílají Googlu. Bez internetu appka sama použije hlas uložený v telefonu.</p>`;
}

const hash = s => { let h = 5381; for (const c of P.id + ':' + s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h >>> 0); };
let unlocked = false;

route('parent', () => unlocked ? panel() : lock());

function lock() {
  const first = !S.pin;
  app.innerHTML = `<div class="card" style="margin-top:1rem"><h2>🔒 Pro rodiče</h2>
   <p>${first ? 'Vytvořte si PIN (4 číslice). Budete ho zadávat při každém vstupu sem.' : 'Zadejte PIN.'}</p>
   <div class="pin"><input class="inp" id="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" aria-label="PIN"></div>
   ${first ? '<div class="pin"><input class="inp" id="pin2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" aria-label="PIN znovu" placeholder="znovu"></div>' : ''}
   <p class="err" id="perr" aria-live="polite"></p>
   <div class="actions"><button class="btn wide" id="pok">${first ? 'Uložit PIN' : 'Vstoupit'}</button></div>
   ${first ? '' : '<p class="cz">Zapomenutý PIN: v Chromu smažte data této stránky. Smaže se tím ale i postup, proto si pravidelně dělejte zálohu.</p>'}</div>`;
  const ok = () => {
    const p = $('#pin').value.trim();
    if (!/^\d{4,8}$/.test(p)) { $('#perr').textContent = 'PIN musí mít 4 až 8 číslic.'; return; }
    if (first) {
      if (p !== $('#pin2').value.trim()) { $('#perr').textContent = 'PINy se neshodují.'; return; }
      S.pin = hash(p); save();
    } else if (hash(p) !== S.pin) { $('#perr').textContent = 'Tohle není správný PIN.'; $('#pin').value = ''; return; }
    unlocked = true; panel();
  };
  $('#pok').onclick = ok;
  $$('.pin input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') ok(); });
  setTimeout(() => $('#pin').focus(), 50);
}

const fmt = iso => iso ? new Date(iso).toLocaleDateString('cs-CZ') : '';

// Kapitoly s datem odemčení, po kurzech: „Svět vzhůru nohama: 4 kapitoly od 9. 12. 2026“
function soonRows() {
  const by = {};
  for (const x of SOON) { const k = `${x.course}|${x.from}`; (by[k] = by[k] || []).push(x); }
  return Object.entries(by).map(([k, xs]) => {
    const [course, from] = k.split('|');
    return `<div class="stat"><span>${esc(course)}<br><small class="cz">${xs.map(x => esc(x.title)).join(', ')}</small></span><span style="white-space:nowrap">od ${czDate(from)}</span></div>`;
  }).join('');
}

function panel() {
  const rows = PACKS.map(p => {
    const its = ITEMS.filter(i => i.pack === p && i.kind !== 'mission');
    const done = its.filter(i => status(i) === 'done').length;
    return `<div class="stat"><span>${esc(p.title)}<br><small class="cz">${esc(p.courseTitle || p.course)}${getUserPacks()[p.id] ? ' · nahraný' : ''}</small></span><span>${done} / ${its.length}</span></div>`;
  }).join('');
  const recent = ITEMS.filter(i => S.prog[i.key]?.doneAt).sort((a, b) => S.prog[b.key].doneAt.localeCompare(S.prog[a.key].doneAt)).slice(0, 10);
  const mis = ITEMS.filter(i => i.kind === 'mission' && S.missions[i.key]);
  const up = getUserPacks();
  app.innerHTML = `<header class="hero"><h1>Pro rodiče</h1><p>Tady nic nevidí ${esc(P.name)}, pokud nezná PIN.</p></header>
   <div class="card"><h2>Postup</h2>${rows || '<p>Žádné balíčky.</p>'}
    <div class="stat"><span>Úlohy „co mi ještě nejde“</span><span>${S.mist.length}</span></div>
    <div class="stat"><span>Můj slovníček</span><span>${pl(S.vocab.length, 'slovo', 'slova', 'slov')} (${S.vocab.filter(v => v.box >= 4).length} umí)</span></div>
    <div class="stat"><span>Hotové texty</span><span>${S.texts.length}</span></div>
    ${recent.length ? `<h3 style="margin-top:1rem">Naposledy dokončené</h3>${recent.map(i => `<div class="stat"><span>${esc(KINDS[i.kind].e)} ${esc(i.data.title)}</span><span>${fmt(S.prog[i.key].doneAt)}</span></div>`).join('')}` : ''}</div>

   <div class="card"><h2>Hotové texty</h2>${S.texts.length ? S.texts.slice().reverse().map(t => `<div class="saved"><small>${esc(t.date)}, ${esc(t.title)}</small><p lang="en">${esc(t.text).replace(/\n/g, '<br>')}</p></div>`).join('') : '<p class="cz">Zatím žádné.</p>'}</div>

   <div class="card"><h2>Mise</h2>${mis.length ? mis.map(i => { const m = S.missions[i.key]; return `<div class="saved"><small>${m.done ? '✅ splněno' : '⏳ rozpracováno'}${m.photo ? ' · 📷 fotka' : ''}</small><p><b>${esc(i.data.cz)}</b>${m.note ? `<br>${esc(m.note)}` : ''}</p></div>`; }).join('') : '<p class="cz">Zatím žádné.</p>'}</div>

   <div class="card"><h2>Nahrát balíček</h2>
    <p>Sem můžete nahrát nový balíček <code>.json</code> přímo do telefonu. Balíček se zkontroluje a při chybě uvidíte, co je špatně.</p>
    <span class="btn filebtn">📦 Vybrat soubor .json<input type="file" accept=".json,application/json" id="pf" aria-label="Vybrat balíček"></span>
    <div id="pres" aria-live="polite"></div>
    ${Object.keys(up).length ? `<h3 style="margin-top:1rem">Nahrané balíčky</h3>${Object.values(up).map(p => `<div class="stat"><span>${esc(p.title)} <small class="cz">(${esc(p.id)})</small></span><span><button class="btn ghost small" data-rm="${esc(p.id)}">Odebrat</button></span></div>`).join('')}` : ''}
    ${LOAD_ERRORS.length ? `<div class="fb try"><h3>Některé balíčky se nenačetly</h3>${LOAD_ERRORS.map(e => `<p><b>${esc(e.file)}</b>: ${e.errors.map(esc).join(' ')}</p>`).join('')}</div>` : ''}</div>

   <div class="card"><h2>Záloha</h2>
    <p>Záloha obsahuje celý postup, slovníček, texty, mise i fotky. Hodí se při výměně telefonu nebo před smazáním dat v Chromu.</p>
    <div class="actions"><button class="btn" id="exp">⬇️ Stáhnout zálohu</button>
    <span class="btn ghost filebtn">⬆️ Obnovit ze zálohy<input type="file" accept=".json,application/json" id="imp" aria-label="Vybrat zálohu"></span></div>
    <div id="bres" aria-live="polite"></div></div>

   <div class="card"><h2>Řeč a soukromí</h2>
    <div class="stat"><span>Hlas telefonu (předčítání)</span><span>${hasTTS ? `funguje${voiceCount() ? ` (${voiceCount()} angl. hlasů)` : ', ale zatím bez anglického hlasu'}` : 'nedostupné'}</span></div>
    <div class="stat"><span>Rozpoznávání řeči</span><span>${micOK ? 'dostupné' : 'nedostupné (cvičení jdou dokončit i bez něj)'}</span></div>
    <label class="toggle" style="margin-top:.6rem"><input type="checkbox" id="snd" ${S.sound ? 'checked' : ''}> Automaticky předčítat správné odpovědi</label>
    <label class="toggle"><input type="checkbox" id="sfx" ${S.sfx !== false ? 'checked' : ''}> Zvukové efekty, potlesk a maskot Kapka</label>
    ${recCount() ? `<h3 style="margin-top:1.2rem">🎙️ Nahrané hlasy</h3>
     <label class="toggle"><input type="checkbox" id="rec" ${S.rec !== false ? 'checked' : ''}> Používat nahrané hlasy (doporučeno)</label>
     <p class="cz">Appka má ${pl(recCount(), 'nahranou větu', 'nahrané věty', 'nahraných vět')}: muži mluví mužským hlasem, ženy ženským, na každém telefonu stejně a i bez internetu. Hlas telefonu (níže) mluví jen tam, kde nahrávka není, např. u slov, která si ${esc(P.name)} přidá ${g('sama', 'sám')}.</p>
     <div class="row"><button class="btn ghost small" type="button" id="tryrec">▶ Poslechnout nahrané hlasy</button></div>` : ''}
    ${hasTTS ? `<h3 style="margin-top:1.2rem">📱 Hlas telefonu</h3>` + voicePicker() : ''}
    <p class="cz">Rozpoznávání řeči v Chromu posílá zvuk z mikrofonu ke zpracování na servery Googlu. Appka sama nic nikam neposílá, nemá analytiku ani reklamy a všechna data zůstávají v telefonu. Když nechcete, aby se mikrofon používal, zakažte ho této stránce v nastavení Chromu. ${esc(P.name)} pak bude mluvit „nanečisto“ a porovnávat se se vzorem.</p>
    <p class="cz">Když chybí anglický hlas: Nastavení Androidu → Usnadnění → Převod textu na řeč → nainstalovat angličtinu (Velká Británie).</p></div>

   ${PROFILES.length > 1 ? `<div class="card"><h2>Komu appka patří</h2>
    <p class="cz">Každé dítě má v zařízení vlastní postup, slovníček i PIN. Přepnutím se nic nesmaže, data ostatních dětí tu zůstávají.</p>
    <div class="items">${PROFILES.map(x => `<label class="item" style="cursor:pointer"><input type="radio" name="kdo" value="${esc(x.id)}" ${x.id === P.id ? 'checked' : ''} style="width:1.3rem;height:1.3rem;flex:none">
     <span class="tx"><b>${esc(x.name)}</b></span></label>`).join('')}</div></div>` : ''}

   ${SOON.length ? `<div class="card"><h2>🔒 Připravuje se</h2>
    <p class="cz">Tyhle kapitoly ${esc(P.name)} uvidí až od uvedeného dne. Telefon si je stahuje už teď, takže na cestě fungují i bez internetu.</p>
    ${soonRows()}
    <label class="toggle" style="margin-top:.6rem"><input type="checkbox" id="nahled" ${previewOn() ? 'checked' : ''}> Ukázat je už teď v tomhle zařízení (náhled pro rodiče)</label>
    <p class="cz">Náhled platí jen v zařízení, kde ho zapnete. V telefonu dítěte ho po kontrole zase vypněte.</p></div>` : ''}

   <div class="card"><h2>Ostatní</h2>
    <p class="cz" id="ver">Verze appky v tomhle telefonu: …</p>
    <div class="actions"><button class="btn ghost" id="upd">Načíst novou verzi</button><button class="btn ghost" id="cpin">Změnit PIN</button><button class="btn ghost" id="rst">Smazat všechna data…</button></div></div>
   <div class="actions"><button class="btn wide" id="out">Zamknout a odejít</button></div>`;

  $('#snd').onchange = e => { S.sound = e.target.checked; save(); };
  const nh = $('#nahled');
  if (nh) nh.onchange = async e => { setPreview(e.target.checked); await loadAll(); toast(e.target.checked ? 'Náhled je zapnutý. Kapitoly jsou vidět v tomhle zařízení.' : 'Náhled je vypnutý. Kapitoly se ukážou až v daný den.'); panel(); };
  $$('[data-try]').forEach(b => b.onclick = e => {
    e.preventDefault();
    speak(SAMPLE[b.dataset.g], { force: true, voice: englishVoices().find(x => x.name === b.dataset.try) });
  });
  $$('input[name=voiceF],input[name=voiceM]').forEach(r => r.onchange = () => {
    S[r.name] = r.value || null; save(); clearCast(); toast('Hlas je vybraný.');
    const g = r.name === 'voiceF' ? 'f' : 'm';
    speak(SAMPLE[g], { force: true, tts: true, who: sampleWho(g) });
  });
  $$('input[name=voiceAll]').forEach(r => r.onchange = () => {
    S.voiceF = S.voiceM = r.value || null; save(); clearCast(); toast('Hlas je vybraný.');
    speak(SAMPLE.f, { force: true, voice: englishVoices().find(x => x.name === r.value) });
  });
  const tc = $('#trycast');
  if (tc) tc.onclick = async () => { const f = sampleWho('f'), m = sampleWho('m'); castVoices([f, m].filter(Boolean)); await speak(SAMPLE.f, { force: true, tts: true, who: f }); await speak(SAMPLE.m, { force: true, tts: true, who: m }); clearCast(); };
  const rc = $('#rec'); if (rc) rc.onchange = e => { S.rec = e.target.checked; save(); };
  // ukázka nahrávek: první věta Mii a Lea z prvního rozhovoru
  const tr = $('#tryrec');
  if (tr) tr.onclick = async () => {
    const d = ITEMS.find(i => i.kind === 'dialog'); if (!d) return;
    for (const l of d.data.lines.slice(0, 3)) await speak(l.en, { force: true, who: l.who });
  };
  const fx = $('#sfx'); if (fx) fx.onchange = e => { S.sfx = e.target.checked; save(); };
  $$('input[name=kdo]').forEach(r => r.onchange = () => {
    const x = PROFILES.find(p => p.id === r.value); if (!x) return;
    const c = modal(`<h2>Přepnout appku?</h2><p>V tomhle zařízení se appka otevře jako: <b>${esc(x.name)}</b>.</p><p class="cz">Nic se nesmaže. Zpátky přepnete stejnou cestou.</p>
      <div class="actions"><button class="btn" id="yes">Přepnout</button><button class="btn ghost" data-close>Zrušit</button></div>`);
    $('#yes', c).onclick = () => setProfile(x.id);
    $$('[data-close]', c).forEach(b => b.addEventListener('click', () => { $$('input[name=kdo]').forEach(i => { i.checked = i.value === P.id; }); }));
  });
  $('#out').onclick = () => { unlocked = false; toHome(); };
  // verze = jméno offline kopie (klaudie-v17, robin-v16…), pomůže při hledání chyb na dálku
  if (window.caches) caches.keys().then(k => { const el = $('#ver'); if (el) el.textContent = 'Verze appky v tomhle telefonu: ' + (k.filter(x => /-v\d+$/.test(x)).join(', ') || 'zatím bez offline kopie'); }).catch(() => {});
  $('#upd').onclick = async () => {
    // zeptá se webu na novou verzi, chvíli počká na instalaci a obnoví appku (nic se nesmaže)
    toast('Hledám novou verzi…');
    try { const r = await navigator.serviceWorker?.getRegistration(); if (r) { await r.update(); await new Promise(ok => setTimeout(ok, 4000)); } } catch (err) { /* bez internetu */ }
    location.reload();
  };
  $('#cpin').onclick = () => { S.pin = null; save(); unlocked = false; lock(); };
  $$('[data-rm]').forEach(b => b.onclick = async () => {
    const o = getUserPacks(); delete o[b.dataset.rm]; setUserPacks(o); await loadAll(); toast('Balíček odebrán.'); panel();
  });
  $('#pf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const out = $('#pres');
    let p;
    try { p = JSON.parse(await f.text()); } catch (err) { out.innerHTML = `<div class="fb try"><p>Soubor „${esc(f.name)}“ není platný JSON. Většinou chybí čárka nebo uvozovka. Otevřete ho v editoru, nebo si nechte poslat nový.</p></div>`; return; }
    const errs = validatePack(p);
    if (errs.length) { out.innerHTML = `<div class="fb try"><h3>Balíček nejde nahrát</h3><ul>${errs.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`; return; }
    const o = getUserPacks(); o[p.id] = p;
    try { setUserPacks(o); } catch (err) { out.innerHTML = '<div class="fb try"><p>V telefonu už není místo na další balíček.</p></div>'; return; }
    await loadAll();
    toast(`Balíček „${p.title}“ je nahraný.`); panel();
  };
  $('#exp').onclick = async () => {
    try {
      const blob = new Blob([await exportBackup()], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `${P.id}-zaloha-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (err) { $('#bres').innerHTML = '<div class="fb try"><p>Zálohu se nepodařilo vytvořit.</p></div>'; }
  };
  $('#imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const c = modal(`<h2>Obnovit ze zálohy?</h2><p>Současný postup v tomhle telefonu se nahradí obsahem souboru „${esc(f.name)}“.</p>
      <div class="actions"><button class="btn" id="yes">Obnovit</button><button class="btn ghost" data-close>Zrušit</button></div>`);
    $('#yes', c).onclick = async () => {
      document.getElementById('ov').innerHTML = '';
      try { await importBackup(await f.text()); await loadAll(); unlocked = true; toast('Záloha je obnovená.'); panel(); }
      catch (err) { $('#bres').innerHTML = `<div class="fb try"><p>${esc(err.message)}</p></div>`; }
    };
  };
  $('#rst').onclick = () => {
    const c = modal(`<h2>Smazat všechna data?</h2><p>Smaže se celý postup, slovníček, texty, mise, fotky, nahrané balíčky i PIN. <b>Nejde to vrátit.</b> Pokud si nejste jistí, stáhněte nejdřív zálohu.</p>
      <div class="actions"><button class="btn pink" id="yes">Ano, smazat</button><button class="btn ghost" data-close>Zrušit</button></div>`);
    $('#yes', c).onclick = async () => { document.getElementById('ov').innerHTML = ''; await resetAll(); await loadAll(); unlocked = false; toast('Data jsou smazaná.'); toHome(); };
  };
}
