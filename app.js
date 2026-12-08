(()=>{"use strict";const DB_NAME="folio-reader-db",DB_VERSION=1,ACTIVE_KEY="active",WINDOW_SIZE=9,WINDOW_OVERSCAN=4,TARGET_MIN=250,TARGET_MAX=450,$=id=>document.getElementById(id);const state={db:null,book:null,currentIndex:0,cards:[],saved:[],startIndex:0,endIndex:0,rendered:new Map(),heightIndex:null,raf:0,measureRaf:0,pendingMeasurements:new Map(),progressTimer:null,selection:null,toastTimer:null,resizeObserver:null,lastViewportWidth:0};function openDB(){return new Promise((resolve,reject)=>{const request=indexedDB.open(DB_NAME,DB_VERSION);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("books"))db.createObjectStore("books",{keyPath:"id"});if(!db.objectStoreNames.contains("saved")){const store=db.createObjectStore("saved",{keyPath:"id"});store.createIndex("bookId","bookId",{unique:false})}};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}function tx(store,mode="readonly"){return state.db.transaction(store,mode).objectStore(store)}function dbGet(store,key){return new Promise((resolve,reject)=>{const r=tx(store).get(key);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error)})}function dbPut(store,value){return new Promise((resolve,reject)=>{const r=tx(store,"readwrite").put(value);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}function dbDelete(store,key){return new Promise((resolve,reject)=>{const r=tx(store,"readwrite").delete(key);r.onsuccess=()=>resolve();r.onerror=()=>reject(r.error)})}function dbAll(store){return new Promise((resolve,reject)=>{const r=tx(store).getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error)})}function toast(message){const node=$("ef-toast");node.textContent=message;node.classList.add("ef-toast-visible");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>node.classList.remove("ef-toast-visible"),2200)}function escapeHTML(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}function normalizePath(path){const parts=[];for(const part of path.replace(/\\/g,"/").split("/")){if(!part||part===".")continue;if(part==="..")parts.pop();else parts.push(part)}return parts.join("/")}function resolvePath(baseFile,relative){if(/^[a-z]+:/i.test(relative))return relative;if(relative.startsWith("/"))return normalizePath(relative);return normalizePath(`${baseFile.substring(0,baseFile.lastIndexOf("/")+1)}${relative}`)}function parseXML(text,label){const doc=new DOMParser().parseFromString(text,"application/xml");if(doc.querySelector("parsererror"))throw new Error(`XML invalide : ${label}`);return doc}function cleanText(text){return text.replace(/\u00a0/g," ").replace(/[ \t]+/g," ").replace(/\s+\n/g,"\n").trim()}function splitParagraph(text,chapter,output,notes=[],kind="p"){const normalized=cleanText(text).replace(/\s+/gu," ").trim();if(normalized)output.push({text:normalized,chapter,notes,kind})}async function extractEPUB(file,onProgress){if(!window.JSZip)throw new Error("JSZip n'a pas pu être chargé. Vérifiez votre connexion puis rechargez la page.");const zip=await JSZip.loadAsync(file),containerFile=zip.file("META-INF/container.xml");if(!containerFile)throw new Error("Archive EPUB invalide : container.xml absent.");const container=parseXML(await containerFile.async("text"),"container.xml"),rootfile=container.getElementsByTagNameNS("*","rootfile")[0];if(!rootfile)throw new Error("Fichier OPF introuvable.");const opfPath=normalizePath(rootfile.getAttribute("full-path")||""),opfFile=zip.file(opfPath);if(!opfFile)throw new Error("Le fichier OPF référencé est absent.");const opf=parseXML(await opfFile.async("text"),"content.opf"),metadata=opf.getElementsByTagNameNS("*","metadata")[0],metaValue=localName=>metadata?.getElementsByTagNameNS("*",localName)[0]?.textContent?.trim(),title=metaValue("title")||file.name.replace(/\.epub$/i,""),author=metaValue("creator")||"Auteur inconnu",manifest=new Map(),manifestNode=opf.getElementsByTagNameNS("*","manifest")[0];[...(manifestNode?.getElementsByTagNameNS("*","item")||[])].forEach(item=>manifest.set(item.getAttribute("id"),{href:resolvePath(opfPath,item.getAttribute("href")||""),media:item.getAttribute("media-type")||""}));const spineNode=opf.getElementsByTagNameNS("*","spine")[0],spine=[...(spineNode?.getElementsByTagNameNS("*","itemref")||[])],cards=[];for(let i=0;i<spine.length;i++){const entry=manifest.get(spine[i].getAttribute("idref"));if(!entry||!/xhtml|html/i.test(entry.media)&&! /\.(xhtml|html?)$/i.test(entry.href))continue;const chapterFile=zip.file(entry.href);if(!chapterFile)continue;const chapterDoc=parseXML(await chapterFile.async("text"),entry.href),chapterTitleNode=["h1","h2","h3","title"].map(name=>chapterDoc.getElementsByTagNameNS("*",name)[0]).find(Boolean),chapterTitle=chapterTitleNode?.textContent?.trim()||`Chapitre ${cards.length+1}`,blockNames=new Set(["p","h1","h2","h3","h4","h5","h6","blockquote"]),blocks=[...chapterDoc.getElementsByTagNameNS("*","*")].filter(node=>blockNames.has(node.localName));const chapterBlocks=[];for(const block of blocks){if(block.parentElement?.closest("script,style,nav,header,footer")||block.parentElement?.closest("p,h1,h2,h3,h4,h5,h6,blockquote"))continue;const extracted=window.FolioFootnotes.extract(block,chapterDoc,cleanText);if(extracted.text.length>=2)chapterBlocks.push({text:extracted.text,chapter:chapterTitle,kind:window.FolioParagraphs.contentKind(block),notes:extracted.notes})}for(const paragraph of window.FolioParagraphs.mergeFragments(chapterBlocks))splitParagraph(paragraph.text,paragraph.chapter,cards,paragraph.notes,paragraph.kind);onProgress?.(Math.round((i+1)/spine.length*90),`Extraction du chapitre ${i+1}/${spine.length}`)}if(!cards.length)throw new Error("Aucun paragraphe exploitable n'a été trouvé dans le EPUB.");cards.forEach((card,i)=>card.id=`${Date.now().toString(36)}-${i}`);return{title,author,cards}}function estimateHeight(card,index){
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
function persistProgress(){
  if(!state.book||!state.heightIndex||!state.db)return;
  const scroller=$("ef-virtual-scroll"),index=findIndexAtOffset(scroller.scrollTop);
  const offset=Math.max(0,scroller.scrollTop-state.heightIndex.prefix(index));
  state.currentIndex=index;
  state.book.currentIndex=index;
  state.book.currentOffset=offset;
  dbPut("books",state.book).catch(error=>console.error("Folio: progress save failed",error));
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
function noteFieldsHTML(note={},prefix="end"){const fields=[["summary","Résumé personnel","Ce que raconte le livre, avec vos mots…"],["themes","Thèmes et idées","Les idées principales, les questions soulevées…"],["characters","Personnages / éléments marquants","Personnages, lieux, concepts…"],["favoriteQuote","Passage ou citation à retenir","Le passage que vous souhaitez garder en mémoire…"],["opinion","Avis critique","Votre appréciation, ce qui fonctionne ou non…"]];return fields.map(([key,label,placeholder])=>`<div class="ef-note-field"><label for="ef-${prefix}-${key}">${label}</label><textarea id="ef-${prefix}-${key}" data-note-field="${key}" placeholder="${placeholder}">${escapeHTML(note[key]||"")}</textarea></div>`).join("")}
function createEndcap(){const note=getReadingNote()||{},section=document.createElement("section");section.className="ef-endcap";section.innerHTML=`<div class="ef-endcap-kicker">FIN DE LECTURE</div><h2>Fiche de lecture</h2><p class="ef-endcap-intro">${escapeHTML(state.book.title)} · Prenez quelques minutes pour fixer ce que vous retenez de cet ouvrage.</p><form class="ef-note-form" data-note-form="end">${noteFieldsHTML(note,"end")}<div class="ef-note-field"><label for="ef-end-rating">Appréciation personnelle</label><select id="ef-end-rating" data-note-field="rating"><option value="">Sans note</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${String(note.rating||"")===String(n)?"selected":""}>${n} / 5</option>`).join("")}</select></div><button class="ef-note-save" type="submit">${note.id?"Mettre à jour ma fiche":"Enregistrer ma fiche"}</button><div class="ef-note-saved" data-note-status>${note.id?"Fiche déjà enregistrée — modifiable à tout moment.":""}</div></form><div class="ef-endcap-count">${state.cards.length.toLocaleString("fr-FR")} cartes · Fiche conservée avec vos citations enregistrées.</div>`;return section}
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
function navigate(view){document.querySelectorAll(".ef-view").forEach(node=>node.classList.toggle("ef-view-active",node.id===`ef-view-${view}`));document.querySelectorAll(".ef-nav-item").forEach(node=>node.classList.toggle("ef-nav-active",node.dataset.view===view));if(view==="saved")renderSaved();if(view==="feed"&&state.cards.length)requestAnimationFrame(()=>renderWindow(true))}function updateSavedBadge(){const count=state.saved.length;$("ef-saved-badge").hidden=!count;$("ef-saved-count").textContent=`${count} élément${count>1?"s":""} enregistré${count>1?"s":""}` }async function toggleLike(index,withAnimation=false){const card=state.cards[index];if(!card)return;const existing=state.saved.find(item=>item.type==="like"&&item.cardId===card.id);if(existing){await dbDelete("saved",existing.id);state.saved=state.saved.filter(item=>item.id!==existing.id)}else{const item={id:`like-${card.id}`,type:"like",bookId:state.book.uid,cardId:card.id,text:card.text,chapter:card.chapter,bookTitle:state.book.title,createdAt:Date.now()};await dbPut("saved",item);state.saved.push(item)}refreshCard(index);updateSavedBadge();if(withAnimation&&!existing){const node=state.rendered.get(index);if(node){const heart=document.createElement("div");heart.className="ef-heart-pop";heart.textContent="♥";node.appendChild(heart);setTimeout(()=>heart.remove(),750)}}}function hideSelectionMenu(){$("ef-selection-menu").hidden=true}function showSelectionMenu(){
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
  refreshCard(selection.cardIndex);
  updateSavedBadge();
  state.selection=null;
  hideSelectionMenu();
  window.getSelection()?.removeAllRanges();
  toast("Passage enregistré.");
}async function removeHighlight(id){const item=state.saved.find(x=>x.id===id);if(!item)return;await dbDelete("saved",id);state.saved=state.saved.filter(x=>x.id!==id);const index=state.cards.findIndex(c=>c.id===item.cardId);if(index>=0)refreshCard(index);updateSavedBadge();renderSaved()}function wrapCanvasText(ctx,text,maxWidth){const words=text.split(/\s+/),lines=[];let line="";for(const word of words){const test=line?`${line} ${word}`:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word}else line=test}if(line)lines.push(line);return lines}async function shareCard(index){const card=state.cards[index],canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1350;const ctx=canvas.getContext("2d");ctx.fillStyle="#000";ctx.fillRect(0,0,1080,1350);ctx.fillStyle="#1d9bf0";ctx.font="500 100px Georgia, serif";ctx.fillText("“",120,245);ctx.fillStyle="#e7e9ea";const fontSize=card.text.length>500?39:card.text.length>300?45:52;ctx.font=`400 ${fontSize}px -apple-system, BlinkMacSystemFont, Arial, sans-serif`;const lines=wrapCanvasText(ctx,card.text,820),lineHeight=fontSize*1.48,shown=lines.slice(0,15);let y=Math.max(420,(1350-shown.length*lineHeight)/2);for(const line of shown){ctx.fillText(line,(1080-ctx.measureText(line).width)/2,y);y+=lineHeight}if(lines.length>15){ctx.font="30px Arial";ctx.fillStyle="#999";ctx.fillText("…",540,y+10)}ctx.fillStyle="#aab0b6";ctx.font="600 25px Inter, Arial, sans-serif";ctx.fillText(state.book.title.slice(0,55),120,1165);ctx.fillStyle="#71767b";ctx.font="400 22px Inter, Arial, sans-serif";ctx.fillText(state.book.author.slice(0,65),120,1208);ctx.fillStyle="#71767b";ctx.font="600 17px Inter, Arial, sans-serif";ctx.fillText("FOLIO  /  READ",120,1255);const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob){toast("Impossible de générer l’image.");return}const file=new File([blob],"folio-citation.png",{type:"image/png"});try{if(navigator.share&&navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:state.book.title,text:state.book.author});else{const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="folio-citation.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast("Image PNG téléchargée.")}}catch(error){if(error.name!=="AbortError")toast("Le partage a échoué.")}}async function saveReadingNote(form,statusNode){if(!state.book)return;const fields=form.querySelectorAll("[data-note-field]");if(fields.length){const existing=form.dataset.noteId?state.saved.find(item=>item.id===form.dataset.noteId):getReadingNote(),data={};fields.forEach(field=>{data[field.dataset.noteField]=field.value.trim()});if(!Object.values(data).some(Boolean)){if(statusNode)statusNode.textContent="Renseignez au moins un champ avant d’enregistrer.";return}const item={id:existing?.id||`reading-note-${state.book.uid}`,type:"reading-note",bookId:state.book.uid,bookTitle:state.book.title,author:state.book.author,chapter:"Fiche de lecture",text:data.summary||"Fiche de lecture",...data,createdAt:existing?.createdAt||Date.now(),updatedAt:Date.now()};await dbPut("saved",item);state.saved=state.saved.filter(entry=>entry.id!==item.id);state.saved.push(item);form.dataset.noteId=item.id;if(statusNode)statusNode.textContent="Fiche enregistrée.";updateSavedBadge();toast("Fiche de lecture enregistrée.");return}const data=new FormData(form),title=String(data.get("note-title")||"").trim(),content=String(data.get("note-content")||"").trim();if(!title&&!content){if(statusNode)statusNode.textContent="Ajoutez un titre ou un contenu à votre fiche.";return}const itemId=form.dataset.noteId||`note-${state.book.uid}-${Date.now()}`,existing=state.saved.find(item=>item.id===itemId),item={id:itemId,type:"note",bookId:state.book.uid,bookTitle:state.book.title,title,content,createdAt:existing?.createdAt||Date.now(),updatedAt:Date.now()};await dbPut("saved",item);state.saved=state.saved.filter(x=>x.id!==itemId);state.saved.push(item);updateSavedBadge();if(statusNode)statusNode.textContent="Fiche enregistrée.";form.dataset.noteId=itemId}function noteForm(note={}){return `<form class="ef-note-form" data-note-form ${note.id?`data-note-id="${escapeHTML(note.id)}"`:""}><label>Titre de la fiche</label><input name="note-title" maxlength="120" placeholder="Ex. Les idées essentielles" value="${escapeHTML(note.title||"")}"><label>Résumé, analyse et réflexions</label><textarea name="note-content" placeholder="Ce que je retiens de ce livre…">${escapeHTML(note.content||"")}</textarea><p data-note-status aria-live="polite"></p><button type="submit">Enregistrer la fiche</button></form>`}function renderSaved(){const list=$("ef-saved-list"),filter=$("ef-saved-filter").value;let items=state.saved.filter(item=>filter==="all"||filter==="likes"&&item.type==="like"||filter==="highlights"&&item.type==="highlight"||filter==="notes"&&(item.type==="note"||item.type==="reading-note"));items.sort((a,b)=>b.createdAt-a.createdAt);list.replaceChildren();if(!items.length){const empty=document.createElement("p");empty.className="ef-feed-status";empty.textContent="Aucun élément enregistré.";list.appendChild(empty)}for(const item of items){const card=document.createElement("article");card.className="ef-saved-item";const isReadingNote=item.type==="note"||item.type==="reading-note",noteContent=item.type==="reading-note"?[["Résumé",item.summary],["Thèmes",item.themes],["Personnages",item.characters],["Citation",item.favoriteQuote],["Avis critique",item.opinion],["Note",item.rating?`${item.rating}/5`:""]].filter(([,value])=>value).map(([label,value])=>`<div class="ef-saved-note-line"><b>${label}</b><p>${escapeHTML(value)}</p></div>`).join(""):escapeHTML(item.content||""),meta=isReadingNote?`Fiche de lecture · ${escapeHTML(item.bookTitle||"")}`:`${item.type==="like"?"Passage aimé":"Citation surlignée"} · ${escapeHTML(item.bookTitle||"")} · ${escapeHTML(item.chapter||"")}`;card.innerHTML=`<div class="ef-saved-meta">${meta}</div>${isReadingNote?`<strong>${escapeHTML(item.title||"Fiche de lecture")}</strong>${item.type==="reading-note"?noteContent:`<p>${noteContent}</p>`}${item.type==="note"?noteForm(item):""}`:`<p>${escapeHTML(item.text||"")}</p><div class="ef-saved-actions">${item.type==="highlight"?`<button type="button" data-remove-highlight="${escapeHTML(item.id)}">Retirer</button>`:`<button type="button" data-remove-like="${escapeHTML(item.id)}">Retirer</button>`}<button type="button" data-copy="${escapeHTML(item.id)}">Copier</button></div>`}`;list.appendChild(card)}}async function importBook(file){
  if(!file)return;
  if(!/\.epub$/i.test(file.name)){toast("Sélectionnez un fichier .epub.");return}
  const progress=$("ef-import-progress");
  progress.hidden=false;
  $("ef-import-progress-bar").style.width="0%";
  try{
    const extracted=await extractEPUB(file,(percent,message)=>{
      $("ef-import-progress-bar").style.width=`${percent}%`;
      $("ef-import-status").textContent=message;
    });
    const book={id:ACTIVE_KEY,uid:`book-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`,title:extracted.title,author:extracted.author,fileName:file.name,cards:extracted.cards,currentIndex:0,currentOffset:0,importedAt:Date.now()};
    await dbPut("books",book);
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
  }
}
async function restore(){
  state.book=await dbGet("books",ACTIVE_KEY);
  state.saved=await dbAll("saved");
  updateSavedBadge();
  if(!state.book){
    $("ef-current-book").textContent="Aucun livre actif.";
    $("ef-view-feed").classList.remove("ef-book-loaded");
    $("ef-feed-status").hidden=false;
    navigate("import");
    return;
  }
  if(!state.book.uid){
    state.book.uid=`book-legacy-${Date.now().toString(36)}`;
    await dbPut("books",state.book);
  }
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
}
function bindEvents(){
  document.querySelectorAll(".ef-nav-item").forEach(button=>button.addEventListener("click",()=>navigate(button.dataset.view)));
  $("ef-file").addEventListener("change",event=>importBook(event.target.files?.[0]));
  const scroller=$("ef-virtual-scroll");
  scroller.addEventListener("scroll",()=>{
    if(!state.raf)state.raf=requestAnimationFrame(()=>{
      state.raf=0;
      renderWindow();
    });
    scheduleProgressPersist();
  },{passive:true});

  $("ef-window").addEventListener("submit",async event=>{
    const form=event.target.closest("[data-note-form]");
    if(!form)return;
    event.preventDefault();
    await saveReadingNote(form,form.querySelector("[data-note-status]"));
  });
  $("ef-window").addEventListener("click",async event=>{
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

  $("ef-saved-filter").addEventListener("change",renderSaved);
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

  const saveOnHide=()=>persistProgress();
  window.addEventListener("pagehide",saveOnHide);
  window.addEventListener("beforeunload",saveOnHide);
  document.addEventListener("visibilitychange",()=>{
    if(document.visibilityState==="hidden")saveOnHide();
  });
}
async function init(){try{state.db=await openDB();bindEvents();await restore()}catch(error){console.error(error);toast("IndexedDB est indisponible sur ce navigateur.");$("ef-feed-status").textContent="Le stockage local est indisponible. Activez le stockage du navigateur."}}document.addEventListener("DOMContentLoaded",init,{once:true})})();