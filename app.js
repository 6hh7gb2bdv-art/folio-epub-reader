(()=>{"use strict";const DB_NAME="folio-reader-db",DB_VERSION=2,ACTIVE_KEY="active",WINDOW_SIZE=9,WINDOW_OVERSCAN=4,TARGET_MIN=250,TARGET_MAX=450,$=id=>document.getElementById(id);const state={db:null,book:null,library:[],collection:"library",achievements:[],achievementCheck:null,backupBooks:[],sessions:[],readingSession:null,lastSessionTick:0,lastInteractionAt:0,sessionInterval:null,timeWrite:null,currentIndex:0,cards:[],saved:[],startIndex:0,endIndex:0,rendered:new Map(),heightIndex:null,raf:0,measureRaf:0,pendingMeasurements:new Map(),progressTimer:null,noteTimers:new WeakMap(),selection:null,toastTimer:null,resizeObserver:null,lastViewportWidth:0};const ACHIEVEMENT_CATALOG=[{key:"first-reading",name:"Première lecture",description:"Commencer votre premier ouvrage",category:"Lecture",icon:"◉",kind:"sessions",threshold:1},{key:"first-book",name:"Premier ouvrage",description:"Terminer votre premier livre",category:"Lecture",icon:"▤",kind:"books",threshold:1},{key:"books-5",name:"Bibliothèque constituée",description:"Terminer 5 livres",category:"Lecture",icon:"▥",kind:"books",threshold:5},{key:"books-10",name:"Lecteur régulier",description:"Terminer 10 livres",category:"Lecture",icon:"▦",kind:"books",threshold:10},{key:"books-25",name:"Parcours de lecture",description:"Terminer 25 livres",category:"Lecture",icon:"▧",kind:"books",threshold:25},{key:"first-passage",name:"Premier souvenir",description:"Enregistrer un premier passage",category:"Collection",icon:"♡",kind:"passages",threshold:1},{key:"passages-25",name:"Collectionneur",description:"Conserver 25 passages",category:"Collection",icon:"◇",kind:"passages",threshold:25},{key:"passages-50",name:"Bibliothèque de citations",description:"Conserver 50 passages",category:"Collection",icon:"◈",kind:"passages",threshold:50},{key:"passages-100",name:"Mémoire constituée",description:"Conserver 100 passages",category:"Collection",icon:"✧",kind:"passages",threshold:100},{key:"first-note",name:"Première réflexion",description:"Rédiger une première fiche",category:"Réflexion",icon:"✎",kind:"notes",threshold:1},{key:"notes-5",name:"Lecteur réflexif",description:"Rédiger 5 fiches",category:"Réflexion",icon:"✧",kind:"notes",threshold:5},{key:"notes-10",name:"Carnet constitué",description:"Rédiger 10 fiches",category:"Réflexion",icon:"▧",kind:"notes",threshold:10}];
async function refreshAchievements(){if(state.achievementCheck)return state.achievementCheck;state.achievementCheck=(async()=>{const books=state.library.filter(book=>book.status==="completed").length,passages=state.saved.filter(item=>item.type==="like"||item.type==="highlight").length,notes=new Set(state.saved.filter(item=>item.type==="reading-note"||item.type==="note").map(item=>item.bookId||item.id)).size,sessions=(await dbAll("sessions")).length;state.achievements=await dbAll("achievements");for(const item of ACHIEVEMENT_CATALOG){const value={books,passages,notes,sessions}[item.kind];if(value>=item.threshold&&!state.achievements.some(unlocked=>unlocked.key===item.key)){const unlocked={key:item.key,name:item.name,description:item.description,category:item.category,icon:item.icon,threshold:item.threshold,unlockedAt:Date.now()};await dbPut("achievements",unlocked);state.achievements.push(unlocked);toast(`Accomplissement obtenu : ${item.name}`)}}})();try{await state.achievementCheck}finally{state.achievementCheck=null}}
function openDB(){return new Promise((resolve,reject)=>{const request=indexedDB.open(DB_NAME,DB_VERSION);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("books"))db.createObjectStore("books",{keyPath:"id"});if(!db.objectStoreNames.contains("saved")){const store=db.createObjectStore("saved",{keyPath:"id"});store.createIndex("bookId","bookId",{unique:false})}if(!db.objectStoreNames.contains("sessions"))db.createObjectStore("sessions",{keyPath:"id"});if(!db.objectStoreNames.contains("achievements"))db.createObjectStore("achievements",{keyPath:"key"})};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}function tx(store,mode="readonly"){return state.db.transaction(store,mode).objectStore(store)}function dbGet(store,key){return new Promise((resolve,reject)=>{const r=tx(store).get(key);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error)})}function dbPut(store,value){return new Promise((resolve,reject)=>{const transaction=state.db.transaction(store,"readwrite"),request=transaction.objectStore(store).put(value);transaction.oncomplete=()=>resolve(request.result);transaction.onerror=()=>reject(transaction.error||request.error);transaction.onabort=()=>reject(transaction.error||request.error||new Error("Écriture IndexedDB annulée."))})}function dbDelete(store,key){return new Promise((resolve,reject)=>{const r=tx(store,"readwrite").delete(key);r.onsuccess=()=>resolve();r.onerror=()=>reject(r.error)})}function dbAll(store){return new Promise((resolve,reject)=>{const r=tx(store).getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error)})}function bookMetadata(book){const{cards,...metadata}=book;return metadata}function dbBookMetadata(){return new Promise((resolve,reject)=>{const rows=[],request=tx("books").openCursor();request.onsuccess=()=>{const cursor=request.result;if(!cursor){resolve(rows);return}const book=cursor.value;if(book&&book.id!==ACTIVE_KEY)rows.push(bookMetadata(book));cursor.continue()};request.onerror=()=>reject(request.error)})}function toast(message){const node=$("ef-toast");node.textContent=message;node.classList.add("ef-toast-visible");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>node.classList.remove("ef-toast-visible"),2200)}function escapeHTML(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}function normalizePath(path){const parts=[];for(const part of path.replace(/\\/g,"/").split("/")){if(!part||part===".")continue;if(part==="..")parts.pop();else parts.push(part)}return parts.join("/")}function resolvePath(baseFile,relative){if(/^[a-z]+:/i.test(relative))return relative;if(relative.startsWith("/"))return normalizePath(relative);return normalizePath(`${baseFile.substring(0,baseFile.lastIndexOf("/")+1)}${relative}`)}function parseXML(text,label){const doc=new DOMParser().parseFromString(text,"application/xml");if(doc.querySelector("parsererror"))throw new Error(`XML invalide : ${label}`);return doc}function cleanText(text){return text.replace(/\u00a0/g," ").replace(/[ \t]+/g," ").replace(/\s+\n/g,"\n").trim()}function splitParagraph(text,chapter,output,notes=[],kind="p"){const normalized=cleanText(text).replace(/\s+/gu," ").trim();if(!normalized)return;const passages=kind==="p"?window.FolioSentenceSplitter.split(normalized,{min:TARGET_MIN,max:TARGET_MAX}):[normalized];passages.forEach((passage,index)=>output.push({text:passage,chapter,notes:index===0?notes:[],kind}))}async function extractEPUB(file,onProgress){if(!window.JSZip)throw new Error("JSZip n'a pas pu être chargé. Vérifiez votre connexion puis rechargez la page.");const zip=await JSZip.loadAsync(file),containerFile=zip.file("META-INF/container.xml");if(!containerFile)throw new Error("Archive EPUB invalide : container.xml absent.");const container=parseXML(await containerFile.async("text"),"container.xml"),rootfile=container.getElementsByTagNameNS("*","rootfile")[0];if(!rootfile)throw new Error("Fichier OPF introuvable.");const opfPath=normalizePath(rootfile.getAttribute("full-path")||""),opfFile=zip.file(opfPath);if(!opfFile)throw new Error("Le fichier OPF référencé est absent.");const opf=parseXML(await opfFile.async("text"),"content.opf"),metadata=opf.getElementsByTagNameNS("*","metadata")[0],metaValue=localName=>metadata?.getElementsByTagNameNS("*",localName)[0]?.textContent?.trim(),title=metaValue("title")||file.name.replace(/\.epub$/i,""),author=metaValue("creator")||"Auteur inconnu",manifest=new Map(),manifestNode=opf.getElementsByTagNameNS("*","manifest")[0];[...(manifestNode?.getElementsByTagNameNS("*","item")||[])].forEach(item=>manifest.set(item.getAttribute("id"),{href:resolvePath(opfPath,item.getAttribute("href")||""),media:item.getAttribute("media-type")||""}));const spineNode=opf.getElementsByTagNameNS("*","spine")[0],spine=[...(spineNode?.getElementsByTagNameNS("*","itemref")||[])],cards=[];for(let i=0;i<spine.length;i++){const entry=manifest.get(spine[i].getAttribute("idref"));if(!entry||!/xhtml|html/i.test(entry.media)&&! /\.(xhtml|html?)$/i.test(entry.href))continue;const chapterFile=zip.file(entry.href);if(!chapterFile)continue;const chapterDoc=parseXML(await chapterFile.async("text"),entry.href),chapterTitleNode=["h1","h2","h3","title"].map(name=>chapterDoc.getElementsByTagNameNS("*",name)[0]).find(Boolean),chapterTitle=chapterTitleNode?.textContent?.trim()||`Chapitre ${cards.length+1}`,blockNames=new Set(["p","h1","h2","h3","h4","h5","h6","blockquote"]),blocks=[...chapterDoc.getElementsByTagNameNS("*","*")].filter(node=>blockNames.has(node.localName));const chapterBlocks=[];for(const block of blocks){if(block.parentElement?.closest("script,style,nav,header,footer")||block.parentElement?.closest("p,h1,h2,h3,h4,h5,h6,blockquote"))continue;const extracted=window.FolioFootnotes.extract(block,chapterDoc,cleanText);if(extracted.text.length>=2)chapterBlocks.push({text:extracted.text,chapter:chapterTitle,kind:window.FolioParagraphs.contentKind(block),notes:extracted.notes})}for(const paragraph of window.FolioParagraphs.mergeFragments(chapterBlocks))splitParagraph(paragraph.text,paragraph.chapter,cards,paragraph.notes,paragraph.kind);onProgress?.(Math.round((i+1)/spine.length*90),`Extraction du chapitre ${i+1}/${spine.length}`)}if(!cards.length)throw new Error("Aucun paragraphe exploitable n'a été trouvé dans le EPUB.");cards.forEach((card,i)=>card.id=`${Date.now().toString(36)}-${i}`);return{title,author,cards}}function estimateHeight(card,index){
  const scroller=$("ef-virtual-scroll");
  const width=Math.max(220,scroller.clientWidth-36);
  const charsPerLine=Math.max(18,Math.floor(width/8.2));
  const lines=String(card.text||"").split("\n").reduce((total,line)=>total+Math.max(1,Math.ceil(line.length/charsPerLine)),0);
  const chapterStart=index===0||state.cards[index-1]?.chapter!==card.chapter;
  return Math.max(132,92+Math.max(1,lines)*27+(chapterStart?19:0));
}
function createHeightIndex(){state.heightIndex=new window.FolioHeightIndex(state.cards.length,index=>estimateHeight(state.cards[index],index))}
function heightAt(index){return state.heightIndex?.get(index)||estimateHeight(state.cards[index],index)}
function sumHeights(from,to){if(!state.heightIndex)return 0;return state.heightIndex.prefix(to)-state.heightIndex.prefix(from)}
function findIndexAtOffset(offset){return state.heightIndex?state.heightIndex.lowerBound(offset):0}
function syncSpacers(){
  if(!state.heightIndex)return;
  $("ef-top-spacer").style.height=`${state.heightIndex.prefix(state.startIndex)}px`;
  $("ef-bottom-spacer").style.height=`${Math.max(0,state.heightIndex.total()-state.heightIndex.prefix(state.endIndex))}px`;
}
function shouldTrackReading(){return Boolean(state.book&&document.visibilityState==="visible"&&$("ef-view-feed").classList.contains("ef-view-active")&&state.lastInteractionAt&&Date.now()-state.lastInteractionAt<60000)}
async function startReadingSession(){if(state.book&&!state.lastInteractionAt)state.lastInteractionAt=Date.now();if(!shouldTrackReading()||state.readingSession)return;const now=Date.now();state.readingSession={id:`session-${now}-${Math.random().toString(36).slice(2,7)}`,bookId:state.book.uid,startedAt:now,endedAt:null,duration:0,status:"active"};state.lastSessionTick=now;await dbPut("sessions",state.readingSession);state.sessions.push({...state.readingSession});refreshAchievements()}
async function recordReadingTime(force=false){if(!force&&!shouldTrackReading())return;if(state.timeWrite)return state.timeWrite;if(!state.readingSession||!state.book)return;const now=Date.now(),delta=Math.max(0,Math.min(20000,now-state.lastSessionTick));state.lastSessionTick=now;if(!delta)return;const session=state.readingSession,book=state.book;session.duration+=delta;state.sessions=state.sessions.filter(item=>item.id!==session.id);state.sessions.push({...session});book.accumulatedReadingTime=(Number(book.accumulatedReadingTime)||0)+delta;state.timeWrite=Promise.all([dbPut("sessions",session),dbPut("books",book)]).then(()=>{state.library=state.library.filter(item=>item.uid!==book.uid);state.library.push(bookMetadata(book))});try{await state.timeWrite}finally{state.timeWrite=null}}
async function stopReadingSession(){if(!state.readingSession)return;await recordReadingTime(true);state.readingSession.endedAt=Date.now();state.readingSession.status="paused";await dbPut("sessions",state.readingSession);state.readingSession=null}
function persistProgress(){
  if(!state.book||!state.heightIndex||!state.db)return;
  const scroller=$("ef-virtual-scroll"),index=findIndexAtOffset(scroller.scrollTop);
  const offset=Math.max(0,scroller.scrollTop-state.heightIndex.prefix(index));
  state.currentIndex=index;
  state.book.currentIndex=index;
  state.book.currentOffset=offset;state.book.readingProgress=state.book.status==="completed"?100:(state.cards.length?Math.min(100,Math.round((index+1)/state.cards.length*100)):0);state.book.lastReadAt=Date.now();
  return dbPut("books",state.book).then(()=>{state.library=state.library.filter(book=>book.uid!==state.book.uid);state.library.push(bookMetadata(state.book))}).catch(error=>console.error("Folio: progress save failed",error))
}
function scheduleProgressPersist(){
  if(state.progressTimer)clearTimeout(state.progressTimer);
  state.progressTimer=setTimeout(()=>{state.progressTimer=null;persistProgress()},450);
}
function highlightsFor(cardId){return state.saved.filter(item=>item.type==="highlight"&&item.cardId===cardId)}function renderBody(card){const marks=highlightsFor(card.id).sort((a,b)=>a.start-b.start);let cursor=0,html="";for(const mark of marks){if(mark.start<cursor||mark.end>card.text.length)continue;html+=escapeHTML(card.text.slice(cursor,mark.start));html+=`<mark class="ef-highlight" data-saved-id="${escapeHTML(mark.id)}">${escapeHTML(card.text.slice(mark.start,mark.end))}</mark>`;cursor=mark.end}return html+escapeHTML(card.text.slice(cursor))}function footnotesHTML(notes=[]){if(!notes.length)return "";return `<aside class="ef-footnotes" aria-label="Notes de bas de page"><div class="ef-footnotes-title">NOTES</div><ol>${notes.map(note=>`<li>${escapeHTML(note.text)}</li>`).join("")}</ol></aside>`}function createCard(index){
  const card=state.cards[index];
  const liked=state.saved.some(item=>item.type==="like"&&item.cardId===card.id);
  const chapterStart=index===0||state.cards[index-1]?.chapter!==card.chapter;
  const article=document.createElement("article");
  const contentKind=["title","subtitle","section-title"].includes(card.kind)?card.kind:"paragraph";
  article.className=`ef-post ef-post--${contentKind}`;
  article.dataset.contentKind=contentKind;
  article.dataset.index=String(index);
  article.dataset.cardId=card.id;
  article.innerHTML=`
    ${chapterStart?`<header class="ef-post-head"><span class="ef-chapter-marker">${escapeHTML(card.chapter)}</span></header>`:""}
    <div class="ef-post-body" data-card-body>${renderBody(card)}</div>
    ${footnotesHTML(card.notes)}
    <footer class="ef-post-actions">
      <button class="ef-action ${liked?"ef-action-liked":""}" data-action="like" type="button" aria-label="${liked?"Retirer des passages aimés":"Aimer ce passage"}" aria-pressed="${liked}">
        <span class="ef-action-symbol" aria-hidden="true">${liked?"♥":"♡"}</span><span>${liked?"Aimé":"J’aime"}</span>
      </button>
      <button class="ef-action ${highlightsFor(card.id).length?"ef-action-highlighted":""}" data-action="highlight" type="button" aria-label="Surligner le texte sélectionné">
        <span class="ef-action-symbol" aria-hidden="true">▧</span><span>Surligner</span>
      </button>
      <button class="ef-action" data-action="share" type="button" aria-label="Partager ce passage">
        <span class="ef-action-symbol" aria-hidden="true">↗</span><span>Partager</span>
      </button>
    </footer>`;
  return article;
}
function getReadingNote(){if(!state.book)return null;return state.saved.find(item=>item.type==="reading-note"&&item.bookId===state.book.uid)||null}
function noteFieldsHTML(note={},prefix="end"){const fields=[["centralIdea","Idée centrale","Quelle est l’idée centrale du livre ?"],["retainedIdeas","Ce que je retiens","Qu’est-ce que je retiens ?"],["personalReflection","Ma réflexion","Qu’est-ce que ce livre a changé dans ma réflexion ?"],["criticisms","Points discutables","Quels points me semblent discutables ?"],["openQuestions","Questions ouvertes","Quelles questions restent ouvertes ?"],["favoritePassage","Passage préféré","Un passage que je souhaite garder en mémoire…"]];return fields.map(([key,label,placeholder])=>`<div class="ef-note-field"><label for="ef-${prefix}-${key}">${label}</label><textarea id="ef-${prefix}-${key}" data-note-field="${key}" placeholder="${placeholder}">${escapeHTML(note[key]||note[{centralIdea:"summary",retainedIdeas:"themes",criticisms:"opinion",favoritePassage:"favoriteQuote"}[key]]||"")}</textarea></div>`).join("")}
function createEndcap(){const note=getReadingNote()||{},passages=state.saved.filter(item=>item.bookId===state.book.uid&&(item.type==="like"||item.type==="highlight")),section=document.createElement("section");section.className="ef-endcap";section.innerHTML=`<div class="ef-endcap-kicker">FIN DE LECTURE</div><h2>Un moment pour refermer ce livre</h2><p class="ef-endcap-intro">${escapeHTML(state.book.title)} · Votre lecture reste disponible dans la bibliothèque, et cette fiche pourra être complétée plus tard.</p><div class="ef-endcap-stats"><span>${state.cards.length.toLocaleString("fr-FR")} passages lus</span><span>${passages.length} passage${passages.length===1?"":"s"} conservé${passages.length===1?"":"s"}</span></div>${passages.length?`<div class="ef-endcap-keeps"><h3>Quelques passages conservés</h3>${passages.slice(0,5).map(item=>`<blockquote>${escapeHTML(item.text)}<cite>${escapeHTML(item.chapter||"")} · ${item.type==="like"?"Aimé":"Surligné"}</cite></blockquote>`).join("")}</div>`:""}<h3>Fiche de lecture</h3><form class="ef-note-form" data-note-form="end" data-note-book-id="${escapeHTML(state.book.uid)}" ${note.id?`data-note-id="${escapeHTML(note.id)}"`:""}>${noteFieldsHTML(note,"end")}<div class="ef-note-field"><label for="ef-end-rating">Appréciation personnelle</label><select id="ef-end-rating" data-note-field="rating"><option value="">Sans note</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${String(note.rating||"")===String(n)?"selected":""}>${n} / 5</option>`).join("")}</select></div><button class="ef-note-save" type="submit">${note.id?"Mettre à jour ma fiche":"Enregistrer ma fiche"}</button><div class="ef-note-saved" data-note-status>${note.id?"Fiche déjà enregistrée — modifiable à tout moment.":"Tous les champs sont facultatifs."}</div></form><button class="ef-note-save" type="button" data-complete-book>${state.book.status==="completed"?"Livre terminé":"Terminer ce livre"}</button><div class="ef-note-saved">Vous pouvez aussi revenir à la lecture plus tard.</div>`;return section}
function renderWindow(force=false){
  if(!state.cards.length||!state.heightIndex)return;
  const scroller=$("ef-virtual-scroll");
  const scrollTop=scroller.scrollTop;
  const first=Math.max(0,findIndexAtOffset(scrollTop)-WINDOW_OVERSCAN);
  const visible=Math.max(WINDOW_SIZE,Math.ceil(scroller.clientHeight/260)+WINDOW_OVERSCAN*2);
  const last=Math.min(state.cards.length,first+visible);
  if(!force&&first===state.startIndex&&last===state.endIndex){
    state.currentIndex=findIndexAtOffset(scrollTop);
    const sameProgress=Math.min(100,Math.round((state.currentIndex+1)/state.cards.length*100));
    $("ef-progress").style.width=`${sameProgress}%`;
    $("ef-top-meta").textContent=state.book?`${sameProgress}%`:"Aucun livre";
    return;
  }

  const oldRendered=state.rendered;
  const next=new Map();
  const fragment=document.createDocumentFragment();
  for(let index=first;index<last;index+=1){
    const previous=oldRendered.get(index);
    const node=previous?previous.cloneNode(true):createCard(index);
    next.set(index,node);
    fragment.appendChild(node);
  }
  if(last===state.cards.length)fragment.appendChild(createEndcap());

  if(state.resizeObserver){
    for(const node of oldRendered.values())state.resizeObserver.unobserve(node);
  }
  state.startIndex=first;
  state.endIndex=last;
  state.rendered=next;
  syncSpacers();
  $("ef-window").replaceChildren(fragment);
  if(state.resizeObserver){
    for(const node of next.values())state.resizeObserver.observe(node);
  }

  state.currentIndex=findIndexAtOffset(scrollTop);
  const progress=state.cards.length?Math.min(100,Math.round((state.currentIndex+1)/state.cards.length*100)):0;
  $("ef-progress").style.width=`${progress}%`;
  $("ef-top-meta").textContent=state.book?`${progress}%`:"Aucun livre";
}
function refreshCard(index){
  const node=state.rendered.get(index);
  if(!node)return;
  const replacement=createCard(index);
  if(state.resizeObserver)state.resizeObserver.unobserve(node);
  node.replaceWith(replacement);
  state.rendered.set(index,replacement);
  if(state.resizeObserver)state.resizeObserver.observe(replacement);
}
function navigate(view){document.querySelectorAll(".ef-view").forEach(node=>node.classList.toggle("ef-view-active",node.id===`ef-view-${view}`));document.querySelectorAll(".ef-nav-item").forEach(node=>node.classList.toggle("ef-nav-active",node.dataset.view===view));if(view==="saved")renderSaved();if(view==="feed"&&state.cards.length){state.lastInteractionAt=Date.now();requestAnimationFrame(()=>renderWindow(true));startReadingSession()}else stopReadingSession()}
function updateSavedBadge(){const count=state.saved.filter(item=>item.type==="like"||item.type==="highlight").length;$("ef-saved-badge").hidden=!count;$("ef-saved-count").textContent=`${state.library.length} ouvrage${state.library.length===1?"":"s"} · ${count} passage${count===1?"":"s"}`}
function formatDate(value){return value?new Date(value).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"}):"—"}
function selectCollection(name){state.collection=name;document.querySelectorAll(".ef-collection-tab").forEach(button=>button.classList.toggle("ef-collection-tab-active",button.dataset.collection===name));renderSaved()}
function backupPayload(){return {format:"folio-backup",schemaVersion:DB_VERSION,exportedAt:new Date().toISOString(),books:state.backupBooks.map(book=>({...book})),saved:state.saved.map(item=>({...item})),sessions:state.sessions.map(item=>({...item})),achievements:state.achievements.map(item=>({...item}))}}
async function downloadBackup(){if(state.book)await persistProgress();await stopReadingSession();state.backupBooks=await dbAll("books");state.saved=await dbAll("saved");state.sessions=await dbAll("sessions");state.achievements=await dbAll("achievements");const content=JSON.stringify(backupPayload(),null,2);state.backupBooks=[];const blob=new Blob([content],{type:"application/json"}),url=URL.createObjectURL(blob),anchor=document.createElement("a");anchor.href=url;anchor.download=`folio-backup-${new Date().toISOString().slice(0,10)}.json`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function replaceAllData(data){return new Promise((resolve,reject)=>{const stores=["books","saved","sessions","achievements"],transaction=state.db.transaction(stores,"readwrite");for(const name of stores)transaction.objectStore(name).clear();for(const book of data.books)transaction.objectStore("books").put(book);for(const item of data.saved)transaction.objectStore("saved").put(item);for(const item of data.sessions)transaction.objectStore("sessions").put(item);for(const item of data.achievements)transaction.objectStore("achievements").put(item);transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error||new Error("Restauration annulée."))})}
async function restoreBackup(file){if(!file)return;try{const parsed=JSON.parse(await file.text()),data=window.FolioBackupFormat.validateBackup(parsed,{schemaVersion:DB_VERSION,activeKey:ACTIVE_KEY});if(!window.confirm(`Remplacer les données Folio de cet appareil par la sauvegarde du ${new Date(parsed.exportedAt||Date.now()).toLocaleDateString("fr-FR")} ?`))return;await stopReadingSession();await replaceAllData(data);toast("Sauvegarde restaurée.");window.location.reload()}catch(error){toast(error.message||"Sauvegarde invalide.")}}
function renderLibrary(){const list=$("ef-saved-list"),tools=$("ef-collection-tools");tools.innerHTML=`<div class="ef-backup-actions"><button type="button" data-export-backup>Exporter la sauvegarde</button><label class="ef-backup-import">Restaurer<input type="file" accept="application/json,.json" data-import-backup></label></div>`;tools.querySelector("[data-export-backup]").addEventListener("click",downloadBackup);tools.querySelector("[data-import-backup]").addEventListener("change",event=>restoreBackup(event.target.files?.[0]));const books=[...state.library].sort((a,b)=>(b.lastReadAt||b.importedAt||0)-(a.lastReadAt||a.importedAt||0));list.replaceChildren();if(!books.length){list.innerHTML="<p class=\"ef-feed-status\">Votre bibliothèque se construira au fil de vos lectures.</p>";return}for(const book of books){const passages=state.saved.filter(item=>item.bookId===book.uid&&(item.type==="like"||item.type==="highlight")),notes=state.saved.filter(item=>item.bookId===book.uid&&(item.type==="note"||item.type==="reading-note")),article=document.createElement("article");article.className="ef-saved-item ef-book-item";article.innerHTML=`<div class="ef-saved-meta">${book.status==="completed"?"TERMINÉ":"EN COURS"} · Importé le ${formatDate(book.importedAt)}</div><h2>${escapeHTML(book.title||"Sans titre")}</h2><p class="ef-book-author">${escapeHTML(book.author||"Auteur inconnu")}</p><div class="ef-book-progress"><span style="width:${Math.max(0,Math.min(100,Number(book.readingProgress)||0))}%"></span></div><div class="ef-saved-meta">${Math.max(0,Math.min(100,Number(book.readingProgress)||0))}% lu · ${passages.length} passage${passages.length===1?"":"s"} · ${notes.length} fiche${notes.length===1?"":"s"} · Dernière lecture : ${formatDate(book.lastReadAt)}</div>${book.status==="completed"?`<div class="ef-saved-meta">Terminé le ${formatDate(book.completedAt)}</div>`:""}<div class="ef-saved-actions"><button type="button" data-open-book="${escapeHTML(book.uid)}">${book.id===ACTIVE_KEY?"Reprendre la lecture":"Ouvrir ce livre"}</button></div>`;article.querySelector("[data-open-book]").addEventListener("click",()=>openLibraryBook(book.uid));list.appendChild(article)}}
async function openLibraryBook(uid){const target=state.library.find(book=>book.uid===uid);if(!target)return;if(target.id===ACTIVE_KEY){navigate("feed");return}if(state.book)await persistProgress();await stopReadingSession();const targetBook=await dbGet("books",target.id);if(!targetBook){toast("Le livre archivé est introuvable.");return}const previous=state.book;if(previous){const archived={...previous,id:previous.uid};await dbPut("books",archived)}const active={...targetBook,id:ACTIVE_KEY};await dbPut("books",active);state.book=active;state.library=state.library.filter(book=>book.uid!==active.uid&&book.uid!==previous?.uid);if(previous&&previous.uid!==active.uid)state.library.push(bookMetadata({...previous,id:previous.uid}));state.library.push(bookMetadata(active));state.cards=active.cards||[];state.currentIndex=Math.max(0,Math.min(state.cards.length-1,Number(active.currentIndex)||0));if(!state.cards.length){toast("Le contenu de ce livre n’est plus disponible. Réimportez son EPUB pour le lire.");return}if(state.resizeObserver){for(const node of state.rendered.values())state.resizeObserver.unobserve(node)}state.rendered.clear();state.startIndex=0;state.endIndex=0;state.heightIndex=null;$("ef-window").replaceChildren();createHeightIndex();const scroller=$("ef-virtual-scroll"),offset=Math.max(0,Number(active.currentOffset)||0),targetTop=sumHeights(0,state.currentIndex)+Math.min(offset,heightAt(state.currentIndex)*0.95);scroller.scrollTop=0;$("ef-current-book").textContent=`Actuellement chargé : ${active.title} — ${active.author} (${state.cards.length.toLocaleString("fr-FR")} passages).`;$("ef-view-feed").classList.add("ef-book-loaded");$("ef-feed-status").hidden=true;renderWindow(true);scroller.scrollTop=targetTop;renderWindow(true);navigate("feed");toast("Livre ouvert.")}
function monthlyActivityMarkup(){const monthKey=value=>{const date=new Date(Number(value));return Number.isFinite(date.getTime())?date.toISOString().slice(0,7):""},now=new Date(),months=[];for(let offset=5;offset>=0;offset--){const date=new Date(now.getFullYear(),now.getMonth()-offset,1);months.push({key:`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`,label:date.toLocaleDateString("fr-FR",{month:"short"}).replace(".","")})}const rows=months.map(month=>{const sessions=state.sessions.filter(item=>monthKey(item.startedAt)===month.key),minutes=Math.round(sessions.reduce((sum,item)=>sum+(Number(item.duration)||0),0)/60000),books=state.library.filter(item=>item.completedAt&&monthKey(item.completedAt)===month.key).length,passages=state.saved.filter(item=>(item.type==="like"||item.type==="highlight")&&monthKey(item.createdAt)===month.key).length;return {...month,minutes,books,passages}}),max=Math.max(1,...rows.map(row=>row.minutes));return `<section class="ef-monthly-activity" aria-label="Activité mensuelle"><h2 class="ef-history-title">Activité mensuelle</h2><div class="ef-month-bars">${rows.map(row=>`<div class="ef-month-bar"><div class="ef-month-bar-track"><span style="height:${row.minutes?Math.max(4,Math.round(row.minutes/max*100)):0}%" title="${row.minutes} minutes de lecture"></span></div><b>${row.label}</b><small>${row.minutes} min<br>${row.books} livre${row.books===1?"":"s"} · ${row.passages} passage${row.passages===1?"":"s"}</small></div>`).join("")}</div></section>`}
async function openSavedPassage(id){const item=state.saved.find(entry=>entry.id===id);if(!item?.cardId)return;let book=state.library.find(entry=>entry.uid===item.bookId);if(!book){toast("Ouvrage introuvable dans la bibliothèque.");return}if(book.id!==ACTIVE_KEY){await openLibraryBook(book.uid);book=state.book}const index=state.cards.findIndex(card=>card.id===item.cardId);if(index<0){toast("Le contexte de ce passage n’est pas disponible.");return}navigate("feed");requestAnimationFrame(()=>{const scroller=$("ef-virtual-scroll");scroller.scrollTop=sumHeights(0,index);renderWindow(true);scheduleProgressPersist()})}
function renderJourney(){const list=$("ef-saved-list"),tools=$("ef-collection-tools"),done=state.library.filter(book=>book.status==="completed"),active=state.library.filter(book=>book.status!=="completed"),readingMinutes=Math.round(state.library.reduce((sum,book)=>sum+(Number(book.accumulatedReadingTime)||0),0)/60000),authors=new Set(state.library.map(book=>book.author).filter(author=>author&&author!=="Auteur inconnu")),likes=state.saved.filter(item=>item.type==="like").length,highlights=state.saved.filter(item=>item.type==="highlight").length,notes=new Set(state.saved.filter(item=>item.type==="reading-note"||item.type==="note").map(item=>item.bookId||item.id)).size;tools.replaceChildren();list.innerHTML=`<div class="ef-stat-grid"><article class="ef-stat-card"><b>${done.length}</b><span>Livres terminés</span></article><article class="ef-stat-card"><b>${active.length}</b><span>En cours</span></article><article class="ef-stat-card"><b>${likes+highlights}</b><span>Passages conservés</span></article><article class="ef-stat-card"><b>${notes}</b><span>Fiches rédigées</span></article><article class="ef-stat-card"><b>${authors.size}</b><span>Auteurs explorés</span></article><article class="ef-stat-card"><b>${readingMinutes}</b><span>Minutes de lecture</span></article></div>${monthlyActivityMarkup()}<h2 class="ef-history-title">Accomplissements</h2><div class="ef-achievement-grid">${ACHIEVEMENT_CATALOG.map(item=>{const earned=state.achievements.find(entry=>entry.key===item.key);return `<article class="ef-achievement-card ${earned?"ef-achievement-earned":""}"><span>${item.icon}</span><div><strong>${item.name}</strong><small>${earned?`Obtenu le ${formatDate(earned.unlockedAt)}`:item.description}</small></div></article>`}).join("")}</div><h2 class="ef-history-title">Historique des lectures</h2>${[...state.library].sort((a,b)=>(b.lastReadAt||b.importedAt||0)-(a.lastReadAt||a.importedAt||0)).map(book=>`<article class="ef-saved-item"><div class="ef-saved-meta">${book.status==="completed"?`Terminé le ${formatDate(book.completedAt)}`:`Progression · ${Number(book.readingProgress)||0}%`}</div><strong>${escapeHTML(book.title)}</strong><p class="ef-book-author">${escapeHTML(book.author||"")}</p></article>`).join("")||"<p class=\"ef-feed-status\">Votre parcours apparaîtra ici.</p>"}`}
function renderSaved(){const name=state.collection;if(name==="library"){renderLibrary();return}if(name==="journey"){renderJourney();return}const list=$("ef-saved-list"),tools=$("ef-collection-tools");tools.replaceChildren();const filter=name==="notes"?"notes":state.passageFilter||"all";let items=state.saved.filter(item=>name==="notes"?(item.type==="note"||item.type==="reading-note"):item.type==="like"||item.type==="highlight");if(filter==="likes")items=items.filter(item=>item.type==="like");if(filter==="highlights")items=items.filter(item=>item.type==="highlight");items.sort((a,b)=>b.createdAt-a.createdAt);list.replaceChildren();if(name==="passages"){const controls=document.createElement("div");controls.className="ef-passage-tools";const typeFilter=document.createElement("select");typeFilter.className="ef-select";typeFilter.setAttribute("aria-label","Filtrer les passages par type");typeFilter.innerHTML='<option value="all">Tous les passages</option><option value="likes">Aimés</option><option value="highlights">Surlignés</option>';typeFilter.value=filter;typeFilter.addEventListener("change",()=>{state.passageFilter=typeFilter.value;renderSaved()});const search=document.createElement("input");search.className="ef-search";search.type="search";search.placeholder="Rechercher dans vos passages";search.setAttribute("aria-label","Rechercher dans vos passages");search.value=state.passageQuery||"";search.addEventListener("input",()=>{state.passageQuery=search.value;renderSaved();const next=$("ef-collection-tools").querySelector("input");next?.focus();next?.setSelectionRange(next.value.length,next.value.length)});controls.append(typeFilter,search);tools.appendChild(controls);if(search.value){const query=search.value.toLocaleLowerCase("fr-FR");items=items.filter(item=>`${item.text||""} ${item.bookTitle||""} ${item.chapter||""}`.toLocaleLowerCase("fr-FR").includes(query))}}if(!items.length){const empty=document.createElement("p");empty.className="ef-feed-status";empty.textContent="Aucun élément dans cet espace.";list.appendChild(empty)}for(const item of items){const card=document.createElement("article");card.className="ef-saved-item";const isReadingNote=item.type==="note"||item.type==="reading-note",noteContent=item.type==="reading-note"?[["Idée centrale",item.centralIdea||item.summary],["Ce que je retiens",item.retainedIdeas||item.themes],["Ma réflexion",item.personalReflection],["Points discutables",item.criticisms||item.opinion],["Questions ouvertes",item.openQuestions],["Passage préféré",item.favoritePassage||item.favoriteQuote],["Appréciation",item.rating?`${item.rating}/5`:""]].filter(([,value])=>value).map(([label,value])=>`<div class="ef-saved-note-line"><b>${label}</b><p>${escapeHTML(value)}</p></div>`).join(""):escapeHTML(item.content||""),meta=isReadingNote?`Fiche de lecture · ${escapeHTML(item.bookTitle||"")}`:`${item.type==="like"?"Passage aimé":"Surlignage"} · ${escapeHTML(item.bookTitle||"")} · ${escapeHTML(item.chapter||"")} · ${formatDate(item.createdAt)}`;card.innerHTML=`<div class="ef-saved-meta">${meta}</div>${isReadingNote?`<strong>${escapeHTML(item.title||"Fiche de lecture")}</strong>${item.type==="reading-note"?noteContent:`<p>${noteContent}</p>`}${item.type==="reading-note"?`<form class="ef-note-form" data-note-form="collection" data-note-id="${escapeHTML(item.id)}" data-note-book-id="${escapeHTML(item.bookId||"")}">${noteFieldsHTML(item,"collection-${escapeHTML(item.id)}")}<div class="ef-note-field"><label>Appréciation personnelle</label><select data-note-field="rating"><option value="">Sans note</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${String(item.rating||"")===String(n)?"selected":""}>${n} / 5</option>`).join("")}</select></div><p data-note-status aria-live="polite"></p><button type="submit">Mettre à jour la fiche</button></form>`:item.type==="note"?noteForm(item):""}`:`<p>${escapeHTML(item.text||"")}</p><div class="ef-saved-actions"><button type="button" data-remove-${item.type==="highlight"?"highlight":"like"}="${escapeHTML(item.id)}">Supprimer</button><button type="button" data-open-passage="${escapeHTML(item.id)}">Ouvrir dans le livre</button><button type="button" data-copy="${escapeHTML(item.id)}">Copier</button></div>`}`;list.appendChild(card)}}
async function toggleLike(index,withAnimation=false){const card=state.cards[index];if(!card)return;const existing=state.saved.find(item=>item.type==="like"&&item.cardId===card.id);if(existing){await dbDelete("saved",existing.id);state.saved=state.saved.filter(item=>item.id!==existing.id)}else{const item={id:`like-${card.id}`,type:"like",bookId:state.book.uid,cardId:card.id,text:card.text,chapter:card.chapter,bookTitle:state.book.title,createdAt:Date.now()};await dbPut("saved",item);state.saved.push(item)}refreshCard(index);updateSavedBadge();refreshAchievements();if(withAnimation&&!existing){const node=state.rendered.get(index);if(node){const heart=document.createElement("div");heart.className="ef-heart-pop";heart.textContent="♥";node.appendChild(heart);setTimeout(()=>heart.remove(),750)}}}function hideSelectionMenu(){$("ef-selection-menu").hidden=true}function showSelectionMenu(){
  const selection=window.getSelection();
  if(!selection||selection.isCollapsed||!selection.toString().trim()){
    hideSelectionMenu();
    state.selection=null;
    return;
  }
  const range=selection.getRangeAt(0);
  const elementFor=node=>node.nodeType===Node.ELEMENT_NODE?node:node.parentElement;
  const startPost=elementFor(range.startContainer)?.closest(".ef-post");
  const endPost=elementFor(range.endContainer)?.closest(".ef-post");
  if(!startPost||startPost!==endPost){hideSelectionMenu();state.selection=null;return}
  const index=Number(startPost.dataset.index);
  const body=startPost.querySelector("[data-card-body]");
  if(!body||!body.contains(range.startContainer)||!body.contains(range.endContainer)){
    hideSelectionMenu();state.selection=null;return;
  }
  const pre=range.cloneRange();
  pre.selectNodeContents(body);
  pre.setEnd(range.startContainer,range.startOffset);
  const start=pre.toString().length;
  const text=selection.toString();
  state.selection={cardIndex:index,start,end:start+text.length,text};
  const rect=range.getBoundingClientRect();
  const menu=$("ef-selection-menu");
  menu.hidden=false;
  menu.style.left=`${Math.max(8,Math.min(window.innerWidth-132,rect.left))}px`;
  menu.style.top=`${Math.max(8,rect.top-46)}px`;
}
async function saveSelection(){
  const selection=state.selection;
  if(!selection)return;
  const card=state.cards[selection.cardIndex];
  if(!card||!selection.text.trim())return;
  const duplicate=state.saved.some(item=>item.type==="highlight"&&item.cardId===card.id&&item.start===selection.start&&item.end===selection.end);
  if(duplicate){hideSelectionMenu();toast("Ce passage est déjà enregistré.");return}
  const item={id:`highlight-${card.id}-${selection.start}-${Date.now()}`,type:"highlight",bookId:state.book.uid,cardId:card.id,text:selection.text,start:selection.start,end:selection.end,chapter:card.chapter,bookTitle:state.book.title,createdAt:Date.now()};
  await dbPut("saved",item);
  state.saved.push(item);
  refreshAchievements();
  refreshCard(selection.cardIndex);
  updateSavedBadge();
  state.selection=null;
  hideSelectionMenu();
  window.getSelection()?.removeAllRanges();
  toast("Passage enregistré.");
}async function removeHighlight(id){const item=state.saved.find(x=>x.id===id);if(!item)return;await dbDelete("saved",id);state.saved=state.saved.filter(x=>x.id!==id);const index=state.cards.findIndex(c=>c.id===item.cardId);if(index>=0)refreshCard(index);updateSavedBadge();renderSaved()}function wrapCanvasText(ctx,text,maxWidth){const words=text.split(/\s+/),lines=[];let line="";for(const word of words){const test=line?`${line} ${word}`:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word}else line=test}if(line)lines.push(line);return lines}async function shareCard(index){const card=state.cards[index],canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1350;const ctx=canvas.getContext("2d");ctx.fillStyle="#000";ctx.fillRect(0,0,1080,1350);ctx.fillStyle="#1d9bf0";ctx.font="500 100px Georgia, serif";ctx.fillText("“",120,245);ctx.fillStyle="#e7e9ea";const fontSize=card.text.length>500?39:card.text.length>300?45:52;ctx.font=`400 ${fontSize}px -apple-system, BlinkMacSystemFont, Arial, sans-serif`;const lines=wrapCanvasText(ctx,card.text,820),lineHeight=fontSize*1.48,shown=lines.slice(0,15);let y=Math.max(420,(1350-shown.length*lineHeight)/2);for(const line of shown){ctx.fillText(line,(1080-ctx.measureText(line).width)/2,y);y+=lineHeight}if(lines.length>15){ctx.font="30px Arial";ctx.fillStyle="#999";ctx.fillText("…",540,y+10)}ctx.fillStyle="#aab0b6";ctx.font="600 25px Inter, Arial, sans-serif";ctx.fillText(state.book.title.slice(0,55),120,1165);ctx.fillStyle="#71767b";ctx.font="400 22px Inter, Arial, sans-serif";ctx.fillText(state.book.author.slice(0,65),120,1208);ctx.fillStyle="#71767b";ctx.font="600 17px Inter, Arial, sans-serif";ctx.fillText("FOLIO  /  READ",120,1255);const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob){toast("Impossible de générer l’image.");return}const file=new File([blob],"folio-citation.png",{type:"image/png"});try{if(navigator.share&&navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:state.book.title,text:state.book.author});else{const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="folio-citation.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast("Image PNG téléchargée.")}}catch(error){if(error.name!=="AbortError")toast("Le partage a échoué.")}}function queueNoteAutosave(form){const previous=state.noteTimers.get(form);if(previous)clearTimeout(previous);const status=form.querySelector("[data-note-status]"),hasValue=[...form.querySelectorAll("[data-note-field], [name=note-title], [name=note-content]")].some(field=>String(field.value||"").trim());if(!hasValue&&!form.dataset.noteId){if(status)status.textContent="Les champs sont facultatifs.";return}if(status)status.textContent="Modifications en attente…";const timer=setTimeout(()=>{state.noteTimers.delete(form);saveReadingNote(form,status).catch(error=>{console.error(error);if(status)status.textContent="La sauvegarde a échoué."})},700);state.noteTimers.set(form,timer)}async function saveReadingNote(form,statusNode){const fields=form.querySelectorAll("[data-note-field]");if(fields.length){const existing=form.dataset.noteId?state.saved.find(item=>item.id===form.dataset.noteId):(state.saved.find(item=>item.type==="reading-note"&&item.bookId===form.dataset.noteBookId)||getReadingNote()),targetBook=existing?state.library.find(book=>book.uid===existing.bookId)||state.book:(state.library.find(book=>book.uid===form.dataset.noteBookId)||state.book),data={};fields.forEach(field=>{data[field.dataset.noteField]=field.value.trim()});if(!Object.values(data).some(Boolean)&&!existing){if(statusNode)statusNode.textContent="La fiche reste vide.";return}const item={id:existing?.id||`reading-note-${targetBook?.uid||form.dataset.noteBookId}`,type:"reading-note",bookId:existing?.bookId||form.dataset.noteBookId||targetBook?.uid,bookTitle:existing?.bookTitle||targetBook?.title,author:existing?.author||targetBook?.author,chapter:"Fiche de lecture",text:data.summary||"Fiche de lecture",...data,createdAt:existing?.createdAt||Date.now(),updatedAt:Date.now()};await dbPut("saved",item);state.saved=state.saved.filter(entry=>entry.id!==item.id);state.saved.push(item);form.dataset.noteId=item.id;if(statusNode)statusNode.textContent="Fiche enregistrée.";updateSavedBadge();toast("Fiche de lecture enregistrée.");refreshAchievements();return}const data=new FormData(form),title=String(data.get("note-title")||"").trim(),content=String(data.get("note-content")||"").trim();if(!title&&!content){if(statusNode)statusNode.textContent="Ajoutez un titre ou un contenu à votre fiche.";return}const itemId=form.dataset.noteId||`note-${state.book?.uid||"book"}-${Date.now()}`,existing=state.saved.find(item=>item.id===itemId),targetBook=existing?(state.library.find(book=>book.uid===existing.bookId)||state.book):state.book,item={id:itemId,type:"note",bookId:existing?.bookId||targetBook?.uid,bookTitle:existing?.bookTitle||targetBook?.title,title,content,createdAt:existing?.createdAt||Date.now(),updatedAt:Date.now()};await dbPut("saved",item);state.saved=state.saved.filter(x=>x.id!==itemId);state.saved.push(item);updateSavedBadge();if(statusNode)statusNode.textContent="Fiche enregistrée.";form.dataset.noteId=itemId}function noteForm(note={}){return `<form class="ef-note-form" data-note-form ${note.id?`data-note-id="${escapeHTML(note.id)}"`:""} ${note.bookId?`data-note-book-id="${escapeHTML(note.bookId)}"`:""}><label>Titre de la fiche</label><input name="note-title" maxlength="120" placeholder="Ex. Les idées essentielles" value="${escapeHTML(note.title||"")}"><label>Résumé, analyse et réflexions</label><textarea name="note-content" placeholder="Ce que je retiens de ce livre…">${escapeHTML(note.content||"")}</textarea><p data-note-status aria-live="polite"></p><button type="submit">Enregistrer la fiche</button></form>`}async function importBook(file){
  if(!file)return;
  if(!/\.epub$/i.test(file.name)){toast("Sélectionnez un fichier .epub.");return}
  if(state.book)await persistProgress();
  await stopReadingSession();
  const progress=$("ef-import-progress");
  progress.hidden=false;
  $("ef-import-progress-bar").style.width="0%";
  try{
    const extracted=await extractEPUB(file,(percent,message)=>{
      $("ef-import-progress-bar").style.width=`${percent}%`;
      $("ef-import-status").textContent=message;
    });
    if(state.book){const previous={...state.book,id:state.book.uid,status:state.book.status||"in-progress",readingProgress:Math.min(100,Math.round(((state.book.currentIndex||0)+1)/Math.max(1,(state.book.cards||[]).length)*100)),lastReadAt:state.book.lastReadAt||Date.now()};await dbPut("books",previous);state.library=state.library.filter(item=>item.uid!==previous.uid);state.library.push(bookMetadata(previous))}
    const uid=`book-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`,cards=extracted.cards.map((card,index)=>({...card,id:`${uid}-${index}`})),book={id:ACTIVE_KEY,uid,title:extracted.title,author:extracted.author,fileName:file.name,cards,currentIndex:0,currentOffset:0,importedAt:Date.now(),lastReadAt:Date.now(),readingProgress:0,status:"in-progress",completedAt:null};
    await dbPut("books",book);
    state.library=state.library.filter(item=>item.uid!==book.uid);state.library.push(bookMetadata(book));
    state.book=book;
    state.cards=book.cards;
    state.currentIndex=0;
    state.heightIndex=null;
    if(state.resizeObserver){for(const node of state.rendered.values())state.resizeObserver.unobserve(node)}
    $("ef-window").replaceChildren();
    state.startIndex=0;
    state.endIndex=0;
    state.rendered.clear();
    createHeightIndex();
    $("ef-virtual-scroll").scrollTop=0;
    $("ef-view-feed").classList.add("ef-book-loaded");
    $("ef-feed-status").hidden=true;
    $("ef-import-progress-bar").style.width="100%";
    $("ef-import-status").textContent=`${book.cards.length.toLocaleString("fr-FR")} passages prêts.`;
    $("ef-current-book").textContent=`Actuellement chargé : ${book.title} — ${book.author} (${book.cards.length.toLocaleString("fr-FR")} passages).`;
    renderWindow(true);
    navigate("feed");
    toast("Livre importé. Bonne lecture.");
  }catch(error){
    console.error(error);
    $("ef-import-status").textContent=error.message||"Erreur pendant l'import.";
    toast(error.message||"Import impossible.");
    startReadingSession();
  }
}
async function restore(){
  state.book=await dbGet("books",ACTIVE_KEY);
  state.library=await dbBookMetadata();
  state.saved=await dbAll("saved");
  const previousSessions=await dbAll("sessions");state.sessions=previousSessions;for(const session of previousSessions.filter(item=>item.status==="active")){session.status="interrupted";session.endedAt=Date.now();await dbPut("sessions",session)}
  updateSavedBadge();
  await refreshAchievements();
  if(!state.book){
    $("ef-current-book").textContent="Aucun livre actif.";
    $("ef-view-feed").classList.remove("ef-book-loaded");
    $("ef-feed-status").hidden=false;
    navigate("import");
    return;
  }
  if(!state.book.uid){state.book.uid=`book-legacy-${Date.now().toString(36)}`;state.book.status="in-progress";state.book.importedAt=state.book.importedAt||Date.now();state.book.lastReadAt=state.book.lastReadAt||Date.now();await dbPut("books",state.book)}
  state.book.status=state.book.status||"in-progress";state.book.readingProgress=state.book.readingProgress||0;state.library=state.library.filter(book=>book.uid!==state.book.uid);state.library.push(bookMetadata(state.book));await refreshAchievements();
  state.cards=state.book.cards||[];
  if(!state.cards.length){navigate("import");return}
  state.currentIndex=Math.max(0,Math.min(state.cards.length-1,Number(state.book.currentIndex)||0));
  $("ef-current-book").textContent=`Actuellement chargé : ${state.book.title} — ${state.book.author} (${state.cards.length.toLocaleString("fr-FR")} passages).`;
  $("ef-view-feed").classList.add("ef-book-loaded");
  $("ef-feed-status").hidden=true;
  createHeightIndex();
  const offset=Math.max(0,Number(state.book.currentOffset)||0);
  const targetTop=sumHeights(0,state.currentIndex)+Math.min(offset,heightAt(state.currentIndex)*0.95);
  const scroller=$("ef-virtual-scroll");
  scroller.scrollTop=0;
  renderWindow(true);
  scroller.scrollTop=targetTop;
  renderWindow(true);
  startReadingSession();
}
function bindEvents(){
  document.querySelectorAll(".ef-nav-item").forEach(button=>button.addEventListener("click",()=>navigate(button.dataset.view)));
  document.querySelectorAll(".ef-collection-tab").forEach(button=>button.addEventListener("click",()=>selectCollection(button.dataset.collection)));
  $("ef-file").addEventListener("change",event=>importBook(event.target.files?.[0]));
  const scroller=$("ef-virtual-scroll");
  const markReaderActivity=()=>{state.lastInteractionAt=Date.now();startReadingSession()};
  ["pointerdown","touchstart","keydown","wheel"].forEach(type=>scroller.addEventListener(type,markReaderActivity,{passive:true}));
  scroller.addEventListener("scroll",()=>{
    state.lastInteractionAt=Date.now();
    if(!state.raf)state.raf=requestAnimationFrame(()=>{
      state.raf=0;
      renderWindow();
    });
    scheduleProgressPersist();
  },{passive:true});

  $("ef-window").addEventListener("input",event=>{const form=event.target.closest("[data-note-form]");if(form)queueNoteAutosave(form)});
  $("ef-window").addEventListener("submit",async event=>{
    const form=event.target.closest("[data-note-form]");
    if(!form)return;
    event.preventDefault();
    await saveReadingNote(form,form.querySelector("[data-note-status]"));
  });
  $("ef-window").addEventListener("click",async event=>{
    const complete=event.target.closest("[data-complete-book]");
    if(complete&&state.book){state.book.status="completed";state.book.completedAt=state.book.completedAt||Date.now();state.book.readingProgress=100;await dbPut("books",state.book);state.library=state.library.filter(book=>book.uid!==state.book.uid);state.library.push(bookMetadata(state.book));toast("Livre ajouté à votre parcours.");refreshAchievements();renderWindow(true);return}
    const mark=event.target.closest(".ef-highlight");
    if(mark){await removeHighlight(mark.dataset.savedId);return}
    const action=event.target.closest("[data-action]");
    if(!action)return;
    const post=action.closest(".ef-post");
    if(!post)return;
    const index=Number(post.dataset.index);
    if(action.dataset.action==="like"){
      await toggleLike(index,true);
      return;
    }
    if(action.dataset.action==="highlight"){
      if(!state.selection||state.selection.cardIndex!==index){
        toast("Sélectionnez d’abord un passage dans le texte.");
      }else{
        await saveSelection();
      }
      return;
    }
    if(action.dataset.action==="share")await shareCard(index);
  });

  document.addEventListener("selectionchange",()=>{
    clearTimeout(window.__efSelectionTimer);
    window.__efSelectionTimer=setTimeout(showSelectionMenu,100);
  });
  document.addEventListener("pointerup",()=>setTimeout(showSelectionMenu,40));
  $("ef-highlight-action").addEventListener("click",saveSelection);
  document.addEventListener("scroll",hideSelectionMenu,true);

  $("ef-saved-filter")?.addEventListener("change",renderSaved);
  $("ef-saved-list").addEventListener("input",event=>{const form=event.target.closest("[data-note-form]");if(form)queueNoteAutosave(form)});
  $("ef-saved-list").addEventListener("submit",async event=>{
    const form=event.target.closest("[data-note-form]");
    if(!form)return;
    event.preventDefault();
    await saveReadingNote(form,null);
    renderSaved();
  });
  $("ef-saved-list").addEventListener("click",async event=>{
    const removeHighlightId=event.target.dataset.removeHighlight;
    const removeLikeId=event.target.dataset.removeLike;
    const copyId=event.target.dataset.copy;
    const openPassageId=event.target.dataset.openPassage;
    if(openPassageId)await openSavedPassage(openPassageId);
    if(removeHighlightId)await removeHighlight(removeHighlightId);
    if(removeLikeId){
      await dbDelete("saved",removeLikeId);
      state.saved=state.saved.filter(item=>item.id!==removeLikeId);
      renderSaved();
      updateSavedBadge();
    }
    if(copyId){
      const item=state.saved.find(entry=>entry.id===copyId);
      if(item){
        const textToCopy=item.text||[item.summary,item.themes,item.characters,item.favoriteQuote,item.opinion].filter(Boolean).join("\n\n");
        if(navigator.clipboard?.writeText){
          navigator.clipboard.writeText(textToCopy).then(()=>toast("Copié.")).catch(()=>toast("Copie indisponible."));
        }else toast("Copie indisponible sur ce navigateur.");
      }
    }
  });

  state.resizeObserver=new ResizeObserver(entries=>{
    if(!state.heightIndex)return;
    const currentTop=scroller.scrollTop;
    const anchorIndex=findIndexAtOffset(currentTop);
    const offsetWithinAnchor=currentTop-state.heightIndex.prefix(anchorIndex);
    let changedAboveAnchor=false;
    for(const entry of entries){
      const index=Number(entry.target.dataset.index);
      if(!Number.isInteger(index)||index<0||index>=state.cards.length)continue;
      const measured=Math.ceil(entry.target.getBoundingClientRect().height);
      if(!measured)continue;
      const delta=state.heightIndex.set(index,measured);
      if(delta&&index<anchorIndex)changedAboveAnchor=true;
    }
    if(changedAboveAnchor){
      const anchoredTop=state.heightIndex.prefix(anchorIndex)+offsetWithinAnchor;
      if(Math.abs(scroller.scrollTop-anchoredTop)>0.5)scroller.scrollTop=anchoredTop;
    }
    syncSpacers();
  });

  state.lastViewportWidth=scroller.clientWidth;
  window.addEventListener("resize",()=>{
    if(!state.heightIndex||!state.cards.length)return;
    const width=scroller.clientWidth;
    if(Math.abs(width-state.lastViewportWidth)<2)return;
    const oldIndex=findIndexAtOffset(scroller.scrollTop);
    const oldHeight=Math.max(1,heightAt(oldIndex));
    const offsetFraction=Math.max(0,Math.min(0.95,(scroller.scrollTop-state.heightIndex.prefix(oldIndex))/oldHeight));
    state.lastViewportWidth=width;
    createHeightIndex();
    syncSpacers();
    scroller.scrollTop=state.heightIndex.prefix(oldIndex)+heightAt(oldIndex)*offsetFraction;
    renderWindow(true);
    scheduleProgressPersist();
  },{passive:true});

  const saveOnHide=()=>{persistProgress();stopReadingSession()};
  window.addEventListener("pagehide",saveOnHide);
  window.addEventListener("beforeunload",saveOnHide);
  document.addEventListener("visibilitychange",()=>{
    if(document.visibilityState==="hidden")saveOnHide();else{state.lastInteractionAt=Date.now();startReadingSession()}
  });
}
async function init(){try{state.db=await openDB();bindEvents();state.sessionInterval=setInterval(()=>{if(shouldTrackReading()){if(state.readingSession)recordReadingTime();else startReadingSession()}else stopReadingSession()},10000);await restore()}catch(error){console.error(error);toast("IndexedDB est indisponible sur ce navigateur.");$("ef-feed-status").textContent="Le stockage local est indisponible. Activez le stockage du navigateur."}}document.addEventListener("DOMContentLoaded",init,{once:true})})();