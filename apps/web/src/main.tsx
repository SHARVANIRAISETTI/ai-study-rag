import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BookOpen, ChevronRight, FileText, UploadCloud, Plus, Trash2, ArrowUp, Sparkles, CheckCircle2, AlertCircle, Search, BarChart3, CircleHelp, X, Shield, RefreshCcw, Loader2, Database, ChevronDown } from 'lucide-react';
import './style.css';

interface Doc { id: string; name: string; pages: number; chunks: number }
interface Source { id: string; documentName: string; documentId: string; page: number; text: string; score: number }
interface Reply { mode: 'generated'|'retrieval-only'|'insufficient'; answer: string|null; sources: Source[]; citedSourceIds: string[]; model: string|null; elapsedMs: number; notice?: string }
interface Health { available: boolean; modelInstalled: boolean; model: string }
interface Eval { dataset: string; evaluated: number; hitAt3: number; mrr: number; abstentionAccuracy: number; cases: {question:string; expectedPage: number|null; predictedPages:number[]; pass:boolean}[] }
type ChatItem = { question: string; result: Reply };
const SUGGESTIONS = ['What are the four Coffman conditions for deadlock?', 'What does ACID stand for?', 'What is the difference between TCP and UDP?', 'How does retrieval-augmented generation work?'];
async function api<T>(path:string, options?:RequestInit):Promise<T>{
  const res = await fetch('/api'+path,options);
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(Array.isArray(data.message)?data.message.join(', '):data.message||'Request failed');
  return data as T;
}
function Message({entry,onSource}:{entry:ChatItem;onSource:(s:Source)=>void}){
 const {result,question} = entry;
 const parts = result.answer?.split(/(\[S\d+\])/g) ?? [];
 return <article className="message">
   <div className="question"><span className="user-icon">You</span><p>{question}</p></div>
   <div className="assistant-answer">
     <div className="answer-title"><div className="assistant-icon"><Sparkles size={15}/></div><strong>StudyLens</strong><span className={'pill '+(result.mode==='generated'?'success':'neutral')}>{result.mode==='generated'?'Model answer':result.mode==='retrieval-only'?'Retrieved evidence':'Insufficient evidence'}</span><span className="latency">{(result.elapsedMs/1000).toFixed(1)}s</span></div>
     {result.answer&&<p className="answer-text">{parts.map((part,i)=>{const match=part.match(/^\[(S\d+)\]$/); const source=match&&result.sources.find(x=>x.id===match[1]);return source?<button key={i} onClick={()=>onSource(source)} className="citation">{source.id}</button>:<React.Fragment key={i}>{part}</React.Fragment>})}</p>}
     {result.notice&&<p className="notice"><AlertCircle size={16}/><span>{result.notice}</span></p>}
     {result.sources.length>0&&<div className="evidence-list"><h4><Search size={14}/> Retrieved evidence <span>{result.sources.length} passages</span></h4>{result.sources.map(source=><button key={source.id} className="evidence" onClick={()=>onSource(source)}><span className="source-marker">{source.id}</span><div><strong>{source.documentName} · page {source.page}</strong><p>{source.text.length>140?source.text.slice(0,140)+'…':source.text}</p></div><ChevronRight size={16}/></button>)}</div>}
   </div>
 </article>;
}
function App(){
 const [session,setSession]=useState<string|null>(null), [docs,setDocs]=useState<Doc[]>([]),[health,setHealth]=useState<Health|null>(null),[healthPending,setHealthPending]=useState(false);
 const [messages,setMessages]=useState<ChatItem[]>([]),[question,setQuestion]=useState(''),[loading,setLoading]=useState(false),[uploading,setUploading]=useState(false),[err,setErr]=useState('');
 const [active,setActive]=useState<'ask'|'evaluation'>('ask'),[evaluation,setEvaluation]=useState<Eval|null>(null),[evalLoading,setEvalLoading]=useState(false),[selected,setSelected]=useState<Source|null>(null),[dragging,setDragging]=useState(false);
 const fileInput=useRef<HTMLInputElement>(null),scrollEnd=useRef<HTMLDivElement>(null);
 const init=useCallback(async()=>{
   try {setErr('');const s=await api<{id:string}>('/collections',{method:'POST'});setSession(s.id);setDocs([]);setMessages([]);}
   catch(e){setErr((e as Error).message);}
 },[]);
 const refreshHealth=useCallback(async()=>{setHealthPending(true);try{setHealth(await api<Health>('/health'));}catch{setHealth(null);}finally{setHealthPending(false);}},[]);
 useEffect(()=>{void init();void refreshHealth();},[init,refreshHealth]);
 useEffect(()=>{scrollEnd.current?.scrollIntoView({behavior:'smooth',block:'end'});},[messages,loading]);
 const refreshDocs=async(id:string)=>{const r=await api<{documents:Doc[]}>('/collections/'+id);setDocs(r.documents);};
 async function addFile(file:File){
   if(!session||uploading)return;setUploading(true);setErr('');
   try{const data=new FormData();data.append('file',file);await api('/collections/'+session+'/documents',{method:'POST',body:data});await refreshDocs(session);}
   catch(e){setErr((e as Error).message);}finally{setUploading(false);if(fileInput.current)fileInput.current.value='';}
 }
 async function useSample(){
   if(!session||uploading)return;setUploading(true);setErr('');
   try{await api('/collections/'+session+'/sample',{method:'POST'});await refreshDocs(session);}
   catch(e){setErr((e as Error).message);}finally{setUploading(false);}
 }
 async function removeDoc(id:string){
   if(!session||loading||uploading)return;try{await api('/collections/'+session+'/documents/'+id,{method:'DELETE'});await refreshDocs(session);}catch(e){setErr((e as Error).message);}
 }
 async function ask(text:string){
   if(!session||loading||!text.trim()||docs.length===0||text.length>500)return;setLoading(true);setErr('');setQuestion('');setActive('ask');
   try{const result=await api<Reply>('/collections/'+session+'/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:text.trim()})});setMessages(items=>[...items,{question:text.trim(),result}]);}
   catch(e){setQuestion(text);setErr((e as Error).message);}finally{setLoading(false);}
 }
 async function showEvaluation(){setActive('evaluation');if(evaluation||evalLoading)return;setEvalLoading(true);try{setEvaluation(await api<Eval>('/evaluate'));}catch(e){setErr((e as Error).message);}finally{setEvalLoading(false);}}
 const ready=health?.available&&health.modelInstalled;
 return <div className="app-shell">
  <header className="topbar"><div className="brand"><div className="brand-icon"><BookOpen size={20}/></div><span>StudyLens</span><div className="brand-separator"/><span className="brand-sub">AI study workspace</span></div><div className="top-right"><span className={'status '+(ready?'online':'offline')}><i/>{healthPending?'Checking model':ready?'Local model ready':'Retrieval-only mode'}</span><button className="icon-button" aria-label="Refresh model status" onClick={refreshHealth}><RefreshCcw size={16} className={healthPending?'spin':''}/></button></div></header>
  <div className="layout">
   <aside className="sidebar"><div className="aside-header"><div className="eyebrow">WORKSPACE</div><h2>Study library</h2></div>
    <nav><button className={active==='ask'?'nav active':'nav'} onClick={()=>setActive('ask')}><BookOpen size={17}/> Ask your notes<ChevronRight size={15}/></button><button className={active==='evaluation'?'nav active':'nav'} onClick={showEvaluation}><BarChart3 size={17}/> Retrieval evaluation<ChevronRight size={15}/></button></nav>
    <div className="library-header"><h3>Documents</h3><span>{docs.length}</span></div>
    <input ref={fileInput} type="file" accept=".pdf,.txt,.md" hidden onChange={e=>{if(e.target.files?.[0])void addFile(e.target.files[0]);}}/>
    <button className={'drop-zone '+(dragging?'dragging':'')} disabled={!session||uploading} onClick={()=>fileInput.current?.click()} onDragOver={e=>{e.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);if(e.dataTransfer.files[0])void addFile(e.dataTransfer.files[0]);}}>
     {uploading?<Loader2 className="spin" size={24}/>:<UploadCloud size={24}/>}<strong>{uploading?'Indexing…':'Drop or upload file'}</strong><span>PDF, TXT, MD · Up to 8 MB</span>
    </button>
    {docs.length===0?<div className="empty-files"><p>No documents yet</p><button className="small-link" disabled={!session||uploading} onClick={useSample}><Plus size={15}/> Load sample CS notes</button></div>:<ul className="docs">{docs.map(d=><li key={d.id}><div className="file-icon"><FileText size={17}/></div><div className="doc-info"><strong title={d.name}>{d.name}</strong><span>{d.pages} pages · {d.chunks} passages</span></div><button className="icon-button remove" aria-label={'Remove '+d.name} disabled={loading||uploading} onClick={()=>removeDoc(d.id)}><Trash2 size={14}/></button></li>)}</ul>}
    <div className="model-info"><div className="model-label"><Database size={15}/><strong>Local model</strong></div><code>{health?.model||'llama3.2:3b'}</code><p>{ready?'Answers use Ollama and retrieved passages.':'Start Ollama and pull the model to generate answers. Retrieval still works without it.'}</p><span><Shield size={13}/> No document upload to a cloud service</span></div>
   </aside>
   <main className="main">
    {err&&<div className="error-banner" role="alert"><AlertCircle size={18}/><span>{err}</span><button className="icon-button" onClick={()=>setErr('')} aria-label="Dismiss"><X size={16}/></button></div>}
    {active==='ask'?<><div className="main-head"><div><div className="eyebrow"><BookOpen size={13}/> STUDY ASSISTANT</div><h1>Ask your notes.</h1><p>Get source-grounded answers from your own documents.</p></div><button className="secondary" onClick={()=>{setMessages([]);setQuestion('')}} disabled={loading}><Plus size={16}/> New conversation</button></div>
      {messages.length===0&&!loading?<div className="welcome"><div className="welcome-icon"><Sparkles size={30}/></div><h2>Understand more. Memorize less.</h2><p>{docs.length===0?'Upload a document or try the sample notes to get started.':'Ask a question about your indexed notes. Each answer includes supporting excerpts.'}</p>{docs.length===0&&<button className="primary" disabled={uploading||!session} onClick={useSample}><BookOpen size={16}/> Try sample notes <ChevronRight size={16}/></button>}
      <div className="suggestions"><div className="suggestion-label">Try asking</div>{SUGGESTIONS.map(s=><button key={s} className="suggestion" disabled={!docs.length||loading} onClick={()=>ask(s)}>{s}<ChevronRight size={15}/></button>)}</div></div>:<div className="message-stack">{messages.map((entry,i)=><Message key={i} entry={entry} onSource={setSelected}/>)}{loading&&<div className="loading"><Loader2 className="spin" size={19}/> Retrieving relevant passages…</div>}<div ref={scrollEnd}/></div>}
      <div className="composer-wrap"><form className="composer" onSubmit={e=>{e.preventDefault();void ask(question);}}><textarea aria-label="Ask a question" placeholder={docs.length?'Ask a question about your notes…':'Add documents to start asking…'} rows={2} maxLength={500} value={question} disabled={!docs.length||loading} onChange={e=>setQuestion(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void ask(question);}}}/><div className="composer-bottom"><span><FileText size={14}/>{docs.length} document{docs.length===1?'':'s'} indexed</span><div className="send-area"><span>{question.length}/500</span><button aria-label="Send question" type="submit" className="send" disabled={!docs.length||loading||!question.trim()}><ArrowUp size={19}/></button></div></div></form><p className="disclaimer">Retrieved citations support verification; model answers may still be wrong.</p></div></>:<><div className="main-head"><div><div className="eyebrow"><BarChart3 size={13}/> BENCHMARK</div><h1>Retrieval evaluation</h1><p>Measured on a fixed set of hand-labelled questions, independent of Ollama.</p></div><button className="secondary" onClick={()=>{setEvaluation(null);setEvalLoading(true);api<Eval>('/evaluate').then(setEvaluation).catch(e=>setErr(e.message)).finally(()=>setEvalLoading(false));}} disabled={evalLoading}><RefreshCcw size={16}/> Run again</button></div>{evalLoading?<div className="loading"><Loader2 className="spin" size={18}/> Running evaluation…</div>:evaluation&&<><div className="metrics">{[['Hit@3',evaluation.hitAt3,'Relevant page in top 3'],['MRR',evaluation.mrr,'First relevant result rank'],['Abstention',evaluation.abstentionAccuracy,'Unrelated queries rejected']].map(([label,value,caption])=><div className="metric" key={String(label)}><span>{label}</span><strong>{Math.round(Number(value)*100)}<small>%</small></strong><p>{caption}</p></div>)}</div><div className="evaluation-heading"><h2>Test cases</h2><span>{evaluation.dataset}</span></div><div className="eval-table">{evaluation.cases.map((c,i)=><div className="eval-row" key={i}><span className={c.pass?'pass':'fail'}>{c.pass?<CheckCircle2 size={18}/>:<AlertCircle size={18}/>}</span><div><strong>{c.question}</strong><p>Expected: {c.expectedPage===null?'abstain':'page '+c.expectedPage} · Retrieved: {c.predictedPages.length?c.predictedPages.join(', '):'none'}</p></div></div>)}</div><p className="disclaimer">Synthetic retrieval benchmark, not a measurement of generated answer correctness.</p></>}</>}
   </main>
   <aside className="details"><div className="details-header"><span className="eyebrow">INSPECT</span><h2>Source evidence</h2></div>{selected?<><div className="selected-source"><div className="selected-head"><span className="source-marker">{selected.id}</span><button className="icon-button" aria-label="Close source" onClick={()=>setSelected(null)}><X size={17}/></button></div><h3>{selected.documentName}</h3><p>Page {selected.page} · BM25 score {selected.score.toFixed(2)}</p><div className="source-text">{selected.text}</div></div></>:<div className="detail-empty"><Search size={26}/><h3>Evidence will appear here</h3><p>Ask a question, then select a citation or retrieved passage to inspect its text.</p></div>}<div className="how"><h3><CircleHelp size={15}/> How it works</h3><div><span>1</span>Extract and chunk your notes</div><div><span>2</span>Rank relevant passages with BM25</div><div><span>3</span>Generate using a local LLM</div><div><span>4</span>Validate source references</div></div></aside>
  </div>
 </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
