import { initializeApp } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, addDoc, collection, getDocs, onSnapshot, writeBatch, deleteDoc, serverTimestamp, query, where, updateDoc } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

// ShareSpace Firebase web configuration
const firebaseConfig = {
  apiKey: "AIzaSyD1UHUvyXiiKeeXYko8_Iv01dTpYEVyN2A",
  authDomain: "sharespace-38149.firebaseapp.com",
  projectId: "sharespace-38149",
  storageBucket: "sharespace-38149.firebasestorage.app",
  messagingSenderId: "180170066452",
  appId: "1:180170066452:web:21a8b93b40c49a0b2a7501"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let user = null, session = null, workspaceId = null, workspaceName = "", workspaceInviteCode = "", activeUserName = "", currentRole = "Member";
let authMode = "login", unsubscribers = [];
let data = {resources:[], requests:[], loans:[], members:[], activity:[], notifications:[], chatMessages:[]};
const initialsFor = name => String(name || "User").trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()||"").join("");
function toast(message){
  if(window.Swal){
    window.Swal.fire({toast:true,position:"top-end",icon:"success",title:String(message),showConfirmButton:false,timer:2600,timerProgressBar:true});
    return;
  }
  const t=$("#toast");t.textContent=message;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2400);
}
function showNotice(message,icon="info"){
  if(window.Swal)return window.Swal.fire({icon,title:message,confirmButtonText:"OK",customClass:{popup:"sharespace-swal"}});
  toast(message);return Promise.resolve({isConfirmed:true});
}
function askConfirmation(title,text,confirmText="Continue"){
  if(window.Swal)return window.Swal.fire({icon:"warning",title,text,showCancelButton:true,confirmButtonText:confirmText,cancelButtonText:"Cancel",reverseButtons:true,focusCancel:true,customClass:{popup:"sharespace-swal"}});
  return Promise.resolve({isConfirmed:window.confirm(`${title}\n${text}`)});
}
function escapeHTML(v){return String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function statusClass(s){return String(s).toLowerCase().replaceAll(" ","-")}
function setError(message){$("#authError").textContent=message}
function setAuthMode(mode){authMode=mode;setError("");$("#loginTab").classList.toggle("active",mode==="login");$("#signupTab").classList.toggle("active",mode==="signup");$("#authTitle").textContent=mode==="login"?"Welcome back":"Create your account";$("#authSubtitle").textContent=mode==="login"?"Sign in to your organization's ShareSpace.":"Create your secure ShareSpace account.";$("#nameField").classList.toggle("hidden-field",mode==="login");$("#authPassword").autocomplete=mode==="login"?"current-password":"new-password";$("#authSubmit").textContent=mode==="login"?"Log in":"Create account"}
function showAuth(){unsubscribers.forEach(fn=>fn());unsubscribers=[];$("#appShell").style.display="none";$("#workspaceSetup").classList.add("hidden");$("#authScreen").classList.remove("hidden");}
function showWorkspaceSetup(){ $("#authScreen").classList.add("hidden");$("#appShell").style.display="none";$("#workspaceSetup").classList.remove("hidden");$("#setupError").textContent=""; }
async function handleAuth(e){e.preventDefault();setError("");const email=$("#authEmail").value.trim().toLowerCase(),password=$("#authPassword").value;try{if(authMode==="signup"){const name=$("#authName").value.trim();if(!name)throw new Error("Enter your name.");const cred=await createUserWithEmailAndPassword(auth,email,password);await updateProfile(cred.user,{displayName:name});user=cred.user;activeUserName=name;await setDoc(doc(db,"users",user.uid),{name,email,workspaceId:null,role:null,createdAt:serverTimestamp()});showWorkspaceSetup();}else{await signInWithEmailAndPassword(auth,email,password);}}catch(err){setError(friendlyError(err));}}
function friendlyError(err){
  const code=err?.code||"";
  if(code.includes("auth/email-already-in-use"))return "That email already has an account. Log in instead.";
  if(code.includes("auth/weak-password"))return "Use a password with at least 6 characters.";
  if(code.includes("auth/invalid-credential"))return "Email or password is incorrect.";
  if(code.includes("auth/invalid-email"))return "Enter a valid email address.";
  if(code.includes("auth/quota-exceeded"))return "Firebase temporarily limited password verification. Stop retrying and wait before trying again.";
  if(code.includes("permission-denied"))return "Firestore denied access. If you are joining with an invitation code, publish the updated FIRESTORE_RULES.txt (it allows you to check your own member record before joining). If you are creating a workspace, confirm the complete rules were published to the sharespace-38149 project.";
  if(code.includes("unavailable"))return "Firebase is temporarily unavailable. Check your connection and try again later.";
  return err?.message||"Something went wrong. Please try again.";
}
function makeJoinCode(){const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";const bytes=new Uint8Array(10);crypto.getRandomValues(bytes);return [...bytes].map(b=>chars[b%chars.length]).join("")}
async function createWorkspace(){
  const name=$("#newWorkspaceName").value.trim();
  if(!name){$("#setupError").textContent="Enter an organization name.";return;}
  if(!user){$("#setupError").textContent="Please log in again.";return;}
  const button=$("#createWorkspaceBtn");
  button.disabled=true;
  $("#setupError").textContent="";
  try{
    const wsRef=doc(collection(db,"workspaces"));
    const code=makeJoinCode();
    const displayName=activeUserName||user.displayName||user.email;
    const batch=writeBatch(db);
    batch.set(wsRef,{name,ownerUid:user.uid,joinCode:code,createdAt:serverTimestamp()});
    batch.set(doc(db,"workspaces",wsRef.id,"members",user.uid),{
      uid:user.uid,name:displayName,email:user.email,role:"Administrator",
      initials:initialsFor(displayName),joinedAt:serverTimestamp()
    });
    batch.set(doc(db,"workspaceInvites",code),{
      workspaceId:wsRef.id,createdBy:user.uid,active:true,createdAt:serverTimestamp()
    });
    batch.set(doc(db,"users",user.uid),{
      name:displayName,email:user.email,workspaceId:wsRef.id,updatedAt:serverTimestamp()
    },{merge:true});
    await batch.commit();
    await enterWorkspace(wsRef.id);
  }catch(err){
    $("#setupError").textContent=friendlyError(err);
  }finally{button.disabled=false;}
}
async function joinWorkspace(){
  const code=$("#joinWorkspaceCode").value.trim().toUpperCase();
  if(!code){$("#setupError").textContent="Enter the invitation code.";return;}
  if(!user){$("#setupError").textContent="Please log in again.";return;}
  const button=$("#joinWorkspaceBtn");
  button.disabled=true;
  $("#setupError").textContent="";
  try{
    const invSnap=await getDoc(doc(db,"workspaceInvites",code));
    if(!invSnap.exists()||invSnap.data().active!==true)throw new Error("That invitation code is invalid or inactive.");
    const invite=invSnap.data();
    if(typeof invite.workspaceId!=="string"||!invite.workspaceId)throw new Error("This invitation is missing its workspace ID. Ask the administrator to create a new invitation.");
    const name=activeUserName||user.displayName||user.email;
    const memberRef=doc(db,"workspaces",invite.workspaceId,"members",user.uid);
    const existing=await getDoc(memberRef);
    const batch=writeBatch(db);
    if(existing.exists()){
      if(existing.data().uid!==user.uid)throw new Error("A conflicting member record already exists. Ask the workspace administrator to review it.");
      if(existing.data().role!=="Member"&&existing.data().role!=="Administrator")throw new Error("This account has an invalid workspace role.");
    }else{
      batch.set(memberRef,{
        uid:user.uid,name,email:user.email,role:"Member",initials:initialsFor(name),
        joinedAt:serverTimestamp(),inviteCode:code
      });
    }
    batch.set(doc(db,"users",user.uid),{name,email:user.email,workspaceId:invite.workspaceId,updatedAt:serverTimestamp()},{merge:true});
    await batch.commit();
    await enterWorkspace(invite.workspaceId);
  }catch(err){
    $("#setupError").textContent=friendlyError(err);
  }finally{button.disabled=false;}
}
async function enterWorkspace(expectedWorkspaceId=null){
  if(!user)throw new Error("Please log in again.");
  const profile=await getDoc(doc(db,"users",user.uid));
  if(!profile.exists()||!profile.data().workspaceId){showWorkspaceSetup();return;}
  const u=profile.data();
  workspaceId=u.workspaceId;
  if(expectedWorkspaceId&&workspaceId!==expectedWorkspaceId)throw new Error("The saved account workspace does not match the invitation. Sign out and ask the administrator to check your account.");
  activeUserName=u.name||user.displayName||user.email;
  const memberSnap=await getDoc(doc(db,"workspaces",workspaceId,"members",user.uid));
  if(!memberSnap.exists())throw new Error("Your account profile points to a workspace, but your member record is missing. Ask the administrator to repair the workspace membership.");
  if(memberSnap.data().uid!==user.uid)throw new Error("Your member record does not match your signed-in account.");
  currentRole=memberSnap.data().role||"Member";
  if(!["Administrator","Member"].includes(currentRole))throw new Error("Your workspace role is not recognized. Ask the administrator to correct it.");
  const ws=await getDoc(doc(db,"workspaces",workspaceId));
  if(!ws.exists())throw new Error("Your member record exists, but the parent workspace document is missing. The administrator must restore the document in workspaces/"+workspaceId+".");
  workspaceName=ws.data().name||"Unnamed workspace";
  workspaceInviteCode=ws.data().joinCode||"";
  session={name:activeUserName,role:currentRole};
  $("#authScreen").classList.add("hidden");
  $("#workspaceSetup").classList.add("hidden");
  $("#appShell").style.display="flex";
  $(".profile-text strong").textContent=activeUserName;
  $(".avatar").textContent=initialsFor(activeUserName);
  $("#roleLabel").textContent=currentRole;
  $("#workspaceNameLabel").textContent=workspaceName;
  $("#inviteCodeLabel").textContent=currentRole==="Administrator"&&workspaceInviteCode?`Invite code: ${workspaceInviteCode}`:"";
  $(".sync-label").textContent="Connected to Firebase";
  $("#pageTitle").textContent=`Welcome, ${activeUserName} ✦`;
  $("#primaryAction").style.display=currentRole==="Administrator"?"inline-flex":"none";
  listenToWorkspace();
  showView("dashboard");
}
function listenToWorkspace(){
 unsubscribers.forEach(fn=>fn());unsubscribers=[];
 const names=["resources","requests","loans","members","activity"];
 for(const name of names){const ref=collection(db,"workspaces",workspaceId,name);const unsub=onSnapshot(ref,snap=>{data[name]=snap.docs.map(d=>({id:d.id,...d.data()}));if(name==="members"){const mine=data.members.find(m=>(m.uid||m.id)===user.uid);if(mine&&mine.role!==currentRole){currentRole=mine.role;$("#roleLabel").textContent=currentRole;$("#inviteCodeLabel").textContent=currentRole==="Administrator"&&workspaceInviteCode?`Invite code: ${workspaceInviteCode}`:"";}}renderAll();},err=>toast("Sync error: "+err.message));unsubscribers.push(unsub);}
 const notificationQuery=query(collection(db,"workspaces",workspaceId,"notifications"),where("recipientUid","==",user.uid));
 const notificationUnsub=onSnapshot(notificationQuery,snap=>{data.notifications=snap.docs.map(d=>({id:d.id,...d.data()}));renderNotifications();},err=>toast("Notification sync error: "+err.message));
 unsubscribers.push(notificationUnsub);
 const chatUnsub=onSnapshot(collection(db,"workspaces",workspaceId,"chatMessages"),snap=>{data.chatMessages=snap.docs.map(d=>({id:d.id,...d.data()}));renderChatSpace();},err=>toast("Chat sync error: "+err.message));
 unsubscribers.push(chatUnsub);
 const profileUnsub=onSnapshot(doc(db,"users",user.uid),async snap=>{
   if(!snap.exists())return;
   const profileData=snap.data();
   if(profileData.workspaceId===null&&workspaceId){
     const notice=profileData.workspaceNotice;
     unsubscribers.forEach(fn=>fn());unsubscribers=[];workspaceId=null;data.chatMessages=[];
     showWorkspaceSetup();
     if(notice?.message){await showNotice(notice.message,"warning");try{await updateDoc(doc(db,"users",user.uid),{workspaceNotice:null});}catch(e){}}
   }
 });
 unsubscribers.push(profileUnsub);
}
async function syncAdminCollection(name,items){if(currentRole!=="Administrator")throw new Error("Only workspace administrators can make this change.");const ref=collection(db,"workspaces",workspaceId,name);const snap=await getDocs(ref);const batch=writeBatch(db);const keep=new Set(items.map(x=>String(x.id)));snap.docs.forEach(d=>{if(!keep.has(d.id))batch.delete(d.ref)});items.forEach(item=>{const {id,...payload}=item;batch.set(doc(db,"workspaces",workspaceId,name,String(id)),payload,{merge:true})});await batch.commit();}
async function save(){await Promise.all(["resources","requests","loans"].map(n=>syncAdminCollection(n,data[n])));renderAll();}
function showView(name){$$('.view').forEach(v=>v.classList.toggle('active',v.id===`view-${name}`));$$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===name));$("#crumb").textContent=name[0].toUpperCase()+name.slice(1);const titles={dashboard:["Your workspace ✦","Here's what's happening with your shared resources today."],inventory:["Resource inventory","Find, organize, and maintain your shared equipment."],requests:["Manage requests","Review requests and keep resources moving."],loans:["Checkouts & returns","Keep track of who has each resource and when it's due."],members:["Workspace members","A clear view of the people sharing your resources."],reports:["Reports & insights","Understand how your organization uses shared resources."],activity:["Activity history","Review a detailed record of actions across your workspace."],chatspace:["ChatSpace","Message your workspace members and administrators."]};$("#pageTitle").textContent=name==="dashboard"?`Welcome, ${activeUserName} ✦`:titles[name][0];$("#pageSubtitle").textContent=titles[name][1];$("#primaryAction").style.display=name==="inventory"&&currentRole==="Administrator"?"inline-flex":"none";$("#sidebar").classList.remove("open")}
function renderDashboard(){
 const total=data.resources.reduce((a,r)=>a+r.total,0),available=data.resources.reduce((a,r)=>a+r.available,0),pending=data.requests.filter(r=>r.status==="Pending").length,loans=data.loans.length;
 $("#statTotal").textContent=total;$("#statAvailable").textContent=available;$("#statLoans").textContent=loans;$("#statPending").textContent=pending;$("#loanMembers").textContent=new Set(data.loans.map(l=>l.member)).size;$("#requestNavCount").textContent=pending;
 const cats=["Technology","Presentation","Audio","Supplies"];$("#resourceSummary").innerHTML=cats.map(c=>{let n=data.resources.filter(r=>r.category===c).reduce((a,r)=>a+r.total,0);return `<div class="summary-box"><span>${c}</span><strong>${n}</strong></div>`}).join("");
 $("#recentInventory").innerHTML=data.resources.slice(0,4).map(r=>`<tr><td><div class="resource-cell"><span class="resource-emoji">${r.emoji||"📦"}</span>${escapeHTML(r.name)}</div></td><td><span class="status ${r.available===0?"unavailable":(Number(r.lowStockThreshold??2)>0&&r.available<=Number(r.lowStockThreshold??2)?"low":"available")}">${r.available===0?"Out of stock":(Number(r.lowStockThreshold??2)>0&&r.available<=Number(r.lowStockThreshold??2)?"Low stock":"Available")}</span></td><td>${r.available} / ${r.total}</td><td>${escapeHTML(r.location)}</td></tr>`).join("");
 $("#activityList").innerHTML=[...data.activity].sort((a,b)=>activityMillis(b)-activityMillis(a)).slice(0,5).map(a=>`<div class="activity-item"><div class="activity-dot">${escapeHTML(a.icon||"•")}</div><div class="activity-copy">${escapeHTML(a.description||a.text||"Workspace activity")}<small>${escapeHTML(activityDate(a))}</small></div></div>`).join("")||`<div class="empty-state">No activity yet.</div>`;
 const stockAlerts=data.resources.filter(r=>r.available===0||(Number(r.lowStockThreshold??2)>0&&r.available<=Number(r.lowStockThreshold??2))).sort((a,b)=>a.available-b.available);
 $("#lowStockCount").textContent=`${stockAlerts.length} ${stockAlerts.length===1?"alert":"alerts"}`;
 $("#lowStockList").innerHTML=stockAlerts.length?stockAlerts.map(r=>`<div class="stock-alert-row"><div class="stock-alert-icon">${r.available===0?"!":"↓"}</div><div class="stock-alert-main"><strong>${escapeHTML(r.name)}</strong><small>${r.available===0?"Out of stock":`${r.available} available · alert threshold ${Number(r.lowStockThreshold??2)}`} · ${escapeHTML(r.location||"No location")}</small></div><span class="status ${r.available===0?"unavailable":"low"}">${r.available===0?"Restock now":"Low stock"}</span></div>`).join(""):`<div class="empty-state">All resources are above their low-stock thresholds.</div>`;
 const pend=data.requests.filter(r=>r.status==="Pending").slice(0,2);$("#dashboardRequests").innerHTML=pend.length?pend.map(r=>`<div class="request-card"><div class="request-avatar">${r.initials}</div><div class="request-info"><strong>${escapeHTML(r.resource)}</strong><small>${escapeHTML(r.member)} · ${escapeHTML(r.purpose)}</small></div>${currentRole==="Administrator"?`<div class="mini-actions"><button class="approve-btn" data-approve="${r.id}">Approve</button><button class="reject-btn" data-reject="${r.id}">×</button></div>`:`<span class="status pending">Pending</span>`}</div>`).join(""):`<div class="empty-state">No requests need review right now.</div>`;
}
function renderInventory(){
 const locationSelect=$("#locationFilter"),selectedLocation=locationSelect?.value||"all";
 if(locationSelect){const locations=[...new Set(data.resources.map(r=>String(r.location||"").trim()).filter(Boolean))].sort();locationSelect.innerHTML='<option value="all">All locations</option>'+locations.map(v=>`<option value="${escapeHTML(v)}">${escapeHTML(v)}</option>`).join("");locationSelect.value=locations.includes(selectedLocation)?selectedLocation:"all";}
 const q=($("#inventorySearch")?.value||"").toLowerCase(),cat=$("#categoryFilter")?.value||"all",av=$("#availabilityFilter")?.value||"all",loc=$("#locationFilter")?.value||"all",sort=$("#inventorySort")?.value||"name";
 const list=data.resources.filter(r=>{const threshold=Number(r.lowStockThreshold??2),low=r.available>0&&threshold>0&&r.available<=threshold,out=r.available===0;const hay=[r.name,r.location,r.category].join(" ").toLowerCase();return hay.includes(q)&&(cat==="all"||r.category===cat)&&(loc==="all"||r.location===loc)&&(av==="all"||(av==="available"?r.available>0:av==="unavailable"?out:(low||out)));});
 list.sort((a,b)=>sort==="available"?b.available-a.available:sort==="quantity"?b.total-a.total:sort==="category"?String(a.category).localeCompare(String(b.category)):String(a.name).localeCompare(String(b.name)));
 $("#inventoryCount").textContent=`Showing ${list.length} of ${data.resources.length} resources.`;
 $("#inventoryTable").innerHTML=list.length?list.map(r=>`<tr><td><div class="resource-cell"><span class="resource-emoji">${r.emoji||"📦"}</span>${escapeHTML(r.name)}</div></td><td>${escapeHTML(r.category)}</td><td>${escapeHTML(r.location)}</td><td>${r.total}</td><td><strong>${r.available}</strong></td><td><span class="status ${r.available===0?"unavailable":(Number(r.lowStockThreshold??2)>0&&r.available<=Number(r.lowStockThreshold??2)?"low":"available")}">${r.available===0?"Out of stock":(Number(r.lowStockThreshold??2)>0&&r.available<=Number(r.lowStockThreshold??2)?"Low stock":"Available")}</span></td><td><div class="row-actions">${currentRole==="Administrator"?`<button class="action-btn" data-edit="${r.id}">Edit</button><button class="action-btn danger" data-delete="${r.id}">Delete</button>`:`<button class="action-btn" data-request-resource="${r.id}" ${r.available===0?"disabled":""}>Request</button>`}</div></td></tr>`).join(""):`<tr><td colspan="7" class="empty-state">No resources match your search.</td></tr>`;
}
function loanDueDate(loan){
 if(loan.dueDate&&/^\d{4}-\d{2}-\d{2}$/.test(loan.dueDate))return loan.dueDate;
 const parsed=new Date(loan.due||"");if(Number.isNaN(parsed.getTime()))return "";
 return `${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,"0")}-${String(parsed.getDate()).padStart(2,"0")}`;
}
function loanStatus(loan){
 const due=loanDueDate(loan);if(!due)return loan.status||"Checked out";
 const today=new Date(),todayKey=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;
 if(due<todayKey)return "Overdue";
 const soon=new Date(today);soon.setDate(soon.getDate()+2);const soonKey=`${soon.getFullYear()}-${String(soon.getMonth()+1).padStart(2,"0")}-${String(soon.getDate()).padStart(2,"0")}`;
 return due<=soonKey?"Due soon":"Checked out";
}
function formatDueDate(loan){const due=loanDueDate(loan);return due?new Intl.DateTimeFormat(undefined,{year:"numeric",month:"short",day:"numeric"}).format(new Date(due+"T12:00:00")):loan.due||"Not set";}

function renderRequests(){
 const q=($("#requestSearch")?.value||"").toLowerCase(),f=$("#requestFilter")?.value||"all",list=data.requests.filter(r=>(r.member+" "+r.resource).toLowerCase().includes(q)&&(f==="all"||r.status===f));
 $("#requestCount").textContent=`${list.length} requests`;
 $("#requestsList").innerHTML=list.length?list.map(r=>`<div class="full-request"><div class="request-avatar">${r.initials}</div><div class="full-request-main"><strong>${escapeHTML(r.resource)}</strong><small>${escapeHTML(r.member)} · ${escapeHTML(r.purpose)} · ${r.date}</small></div><span class="status ${statusClass(r.status)}">${r.status}</span>${currentRole==="Administrator"&&r.status==="Pending"?`<div class="mini-actions"><button class="approve-btn" data-approve="${r.id}">Approve</button><button class="reject-btn" data-reject="${r.id}">Reject</button></div>`:""}</div>`).join(""):`<div class="empty-state">No requests found.</div>`;
}
function renderLoans(){
 const q=($("#loanSearch")?.value||"").toLowerCase(),list=data.loans.filter(l=>(l.member+" "+l.resource).toLowerCase().includes(q));
 $("#loansTable").innerHTML=list.length?list.map(l=>{const status=loanStatus(l);return `<tr><td><div class="resource-cell"><span class="resource-emoji">📦</span>${escapeHTML(l.resource)}</div></td><td>${escapeHTML(l.member)}</td><td>${escapeHTML(l.date||"—")}</td><td>${escapeHTML(formatDueDate(l))}</td><td><span class="status ${status==="Overdue"?"unavailable":status==="Due soon"?"low":"pending"}">${status}</span></td><td>${currentRole==="Administrator"?`<div class="row-actions"><button class="action-btn" data-set-due="${escapeHTML(l.id)}">Change due date</button><button class="action-btn" data-return="${escapeHTML(l.id)}">Mark returned</button></div>`:"—"}</td></tr>`}).join(""):`<tr><td colspan="6" class="empty-state">No active checkouts found.</td></tr>`;
}

function renderMembers(){
 const q=($("#memberSearch")?.value||"").toLowerCase(),role=$("#memberRoleFilter")?.value||"all";
 const list=data.members.filter(m=>([m.name,m.email,m.role].join(" ").toLowerCase().includes(q))&&(role==="all"||m.role===role));
 $("#memberCount").textContent=`${list.length} of ${data.members.length} members`;
 $("#memberGrid").innerHTML=list.length?list.map(m=>{const uid=m.uid||m.id,loans=data.loans.filter(l=>l.member===m.name).length,requests=data.requests.filter(r=>r.uid===uid).length;const controls=currentRole==="Administrator"&&uid!==user.uid?`<div class="member-controls"><select aria-label="Role for ${escapeHTML(m.name)}" data-member-role-select="${escapeHTML(uid)}"><option value="Member" ${m.role==="Member"?"selected":""}>Member</option><option value="Administrator" ${m.role==="Administrator"?"selected":""}>Administrator</option></select><button class="action-btn" data-save-role="${escapeHTML(uid)}">Save role</button><button class="action-btn danger" data-remove-member="${escapeHTML(uid)}">Remove</button></div>`:"";return `<div class="member-card"><div class="avatar">${escapeHTML(m.initials||initialsFor(m.name))}</div><div class="member-card-main"><strong>${escapeHTML(m.name||"Workspace member")}</strong><small>${escapeHTML(m.email||"No email provided")}</small><small>${escapeHTML(m.role||"Member")} · ${loans} active checkout${loans===1?"":"s"} · ${requests} request${requests===1?"":"s"}</small></div>${controls}</div>`}).join(""):`<div class="empty-state">No members match your search.</div>`;
}

function timestampMillis(value){return value?.toMillis?.()??(value?.seconds?value.seconds*1000:0)}
function requestMillis(r){const stamped=timestampMillis(r.createdAt);if(stamped)return stamped;const parsed=new Date(r.date||"").getTime();return Number.isFinite(parsed)?parsed:0}
function renderReports(){
 const total=data.resources.reduce((a,r)=>a+Number(r.total||0),0),avail=data.resources.reduce((a,r)=>a+Number(r.available||0),0),checked=Math.max(0,total-avail);
 const approved=data.requests.filter(r=>r.status==="Approved").length,decided=data.requests.filter(r=>r.status!=="Pending").length;
 const now=new Date(),monthStart=new Date(now.getFullYear(),now.getMonth(),1).getTime(),monthRequests=data.requests.filter(r=>requestMillis(r)>=monthStart);
 $("#reportRequests").textContent=monthRequests.length;$("#fulfillmentRate").textContent=(decided?Math.round(approved/decided*100):0)+"%";
 const popular=data.requests.reduce((counts,r)=>{counts[r.resource]=(counts[r.resource]||0)+1;return counts;},{});$("#mostRequested").textContent=Object.keys(popular).length?Object.entries(popular).sort((a,b)=>b[1]-a[1])[0][0]:"—";
 $("#overdueCount").textContent=data.loans.filter(l=>loanStatus(l)==="Overdue").length;
 const memberCounts={};data.requests.forEach(r=>{const key=r.member||"Unknown";memberCounts[key]=(memberCounts[key]||0)+1;});const active=Object.entries(memberCounts).sort((a,b)=>b[1]-a[1])[0];$("#mostActiveMember").textContent=active?active[0]:"—";
 const cats=["Technology","Presentation","Audio","Supplies"],counts=cats.map(c=>data.requests.filter(r=>{const res=data.resources.find(x=>String(x.id)===String(r.resourceId));return res?.category===c}).length),max=Math.max(...counts,1);
 $("#categoryChart").innerHTML=cats.map((c,i)=>`<div class="bar-row"><span>${c}</span><div class="bar-track"><div class="bar-fill" style="width:${counts[i]/max*100}%"></div></div><strong>${counts[i]}</strong></div>`).join("");
 const pct=total?Math.round(avail/total*100):0;$("#donutPct").textContent=pct+"%";$("#donut").style.background=`conic-gradient(#4e85e9 0 ${pct}%,#8a77db ${pct}% ${Math.min(100,pct+checked/Math.max(total,1)*100)}%,#e9edf3 100%)`;
}
function exportReports(){
 const monthStart=new Date(new Date().getFullYear(),new Date().getMonth(),1).getTime();
 const rows=[["ShareSpace Workspace Report",workspaceName],["Generated",new Date().toLocaleString()],[],["Metric","Value"],["Total resources",data.resources.reduce((n,r)=>n+Number(r.total||0),0)],["Available items",data.resources.reduce((n,r)=>n+Number(r.available||0),0)],["Requests this month",data.requests.filter(r=>requestMillis(r)>=monthStart).length],["Total requests",data.requests.length],["Overdue checkouts",data.loans.filter(l=>loanStatus(l)==="Overdue").length],[],["Resource","Category","Location","Total","Available","Low-stock threshold"],...data.resources.map(r=>[r.name,r.category,r.location,r.total,r.available,r.lowStockThreshold??2]),[],["Member","Email","Role","Requests","Active checkouts"],...data.members.map(m=>[m.name,m.email,m.role,data.requests.filter(r=>r.uid===(m.uid||m.id)).length,data.loans.filter(l=>l.member===m.name).length]),[],["Request","Member","Status","Date"],...data.requests.map(r=>[r.resource,r.member,r.status,r.date])];
 const csv=rows.map(row=>row.map(value=>`"${String(value??"").replaceAll('"','""')}"`).join(",")).join("\r\n"),blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8;"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`ShareSpace-Report-${new Date().toISOString().slice(0,10)}.csv`;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);toast("CSV report exported.");
}

function activityMillis(a){const v=a.createdAt?.toMillis?.()??(a.createdAt?.seconds? a.createdAt.seconds*1000:Date.parse(a.time||0));return Number.isFinite(v)?v:0}
function activityDate(a){const ms=activityMillis(a);return ms?new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(ms)):String(a.time||"Date unavailable")}
async function recordActivity(action,description,icon="•",resourceName=""){
 const entry={action,description,icon,resourceName,actorName:activeUserName,actorUid:user.uid,createdAt:serverTimestamp()};
 await addDoc(collection(db,"workspaces",workspaceId,"activity"),entry);
}
function renderActivity(){
 const q=( $("#activitySearch")?.value||"" ).toLowerCase(),f=$("#activityFilter")?.value||"all";
 const list=[...data.activity].sort((a,b)=>activityMillis(b)-activityMillis(a)).filter(a=>{
  const hay=[a.description,a.text,a.actorName,a.resourceName,a.action].join(" ").toLowerCase();
  return hay.includes(q)&&(f==="all"||a.action===f);
 });
 $("#activityCount").textContent=`${list.length} ${list.length===1?"event":"events"}`;
 $("#activityHistoryList").innerHTML=list.length?list.map(a=>`<div class="history-row"><div class="activity-dot">${escapeHTML(a.icon||"•")}</div><div class="history-main"><strong>${escapeHTML(a.description||a.text||"Workspace activity")}</strong><small>${escapeHTML(a.actorName||"Workspace member")} · ${escapeHTML(a.action||"Activity")}</small></div><time>${escapeHTML(activityDate(a))}</time></div>`).join(""):`<div class="empty-state">No activity matches your filters.</div>`;
}
function notificationMillis(n){const v=n.createdAt?.toMillis?.()??(n.createdAt?.seconds?n.createdAt.seconds*1000:0);return Number.isFinite(v)?v:0}
function notificationDate(n){const ms=notificationMillis(n);return ms?new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(ms)):"Just now"}
async function createNotification(recipientUid,type,title,message){
 if(!recipientUid||recipientUid===user.uid)return;
 await addDoc(collection(db,"workspaces",workspaceId,"notifications"),{recipientUid,actorUid:user.uid,actorName:activeUserName,type,title,message,read:false,createdAt:serverTimestamp()});
}
async function notifyAdmins(title,message){
 // Read the current member list so a just-opened workspace still notifies every administrator.
 const memberSnapshot=await getDocs(collection(db,"workspaces",workspaceId,"members"));
 const admins=memberSnapshot.docs.map(d=>d.data()).filter(m=>m.role==="Administrator"&&m.uid&&m.uid!==user.uid);
 await Promise.all(admins.map(m=>createNotification(m.uid,"new-request",title,message)));
}
function renderNotifications(){
 const list=[...data.notifications].sort((a,b)=>notificationMillis(b)-notificationMillis(a));
 const unread=list.filter(n=>!n.read).length;
 const badge=$("#notificationCount");badge.textContent=unread>99?"99+":String(unread);badge.classList.toggle("hidden",unread===0);
 const panel=$("#notificationList");
 panel.innerHTML=list.length?list.slice(0,30).map(n=>`<button class="notification-row ${n.read?"read":"unread"}" data-notification="${escapeHTML(n.id)}"><span class="notification-icon">${n.type==="new-request"?"↗":n.type==="role-change"?"♙":n.type==="chat-message"?"💬":"✓"}</span><span class="notification-copy"><strong>${escapeHTML(n.title||"Notification")}</strong><small>${escapeHTML(n.message||"")}</small><time>${escapeHTML(notificationDate(n))}</time></span><i class="notification-unread-dot"></i></button>`).join(""):`<div class="notification-empty">You're all caught up. New updates will appear here.</div>`;
 $("#markAllReadBtn").disabled=unread===0;
}
async function markNotificationRead(id){const n=data.notifications.find(x=>x.id===id);if(!n||n.read)return;try{await updateDoc(doc(db,"workspaces",workspaceId,"notifications",id),{read:true,readAt:serverTimestamp()});}catch(e){toast("Could not update notification.");}}
async function markAllNotificationsRead(){const unread=data.notifications.filter(n=>!n.read);try{await Promise.all(unread.map(n=>updateDoc(doc(db,"workspaces",workspaceId,"notifications",n.id),{read:true,readAt:serverTimestamp()})));}catch(e){toast("Some notifications could not be marked as read.");}}
function chatMillis(m){return m.createdAt?.toMillis?.()??(m.createdAt?.seconds?m.createdAt.seconds*1000:0)}
function renderChatSpace(){
 const box=$("#chatMessages");if(!box)return;
 const messages=[...data.chatMessages].sort((a,b)=>chatMillis(a)-chatMillis(b));
 box.innerHTML=messages.length?messages.map(m=>`<div class="chat-message ${m.senderUid===user.uid?"mine":"theirs"}"><div class="chat-message-meta"><strong>${escapeHTML(m.senderName||"Workspace member")}</strong><span>${escapeHTML(m.senderRole||"Member")} · ${chatMillis(m)?escapeHTML(new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(chatMillis(m)))):"Just now"}</span></div><p>${escapeHTML(m.text||"")}</p></div>`).join(""):`<div class="empty-state">No messages yet. Start a conversation with your workspace.</div>`;
 box.scrollTop=box.scrollHeight;
}
async function sendChatMessage(textValue){
 const message=String(textValue||"").trim();if(!message)return;
 try{
   await addDoc(collection(db,"workspaces",workspaceId,"chatMessages"),{senderUid:user.uid,senderName:activeUserName,senderRole:currentRole,text:message,createdAt:serverTimestamp()});
   if(currentRole==="Member"){await notifyAdmins("New ChatSpace message",`${activeUserName} sent a message in ChatSpace.`);}
   else{
     const members=data.members.filter(m=>(m.uid||m.id)!==user.uid&&m.role==="Member");
     await Promise.all(members.map(m=>createNotification(m.uid,"chat-message","New ChatSpace message",`${activeUserName} posted a message in ChatSpace.`)));
   }
   $("#chatMessageInput").value="";
 }catch(e){showNotice(friendlyError(e),"error");}
}
function renderAll(){renderDashboard();renderInventory();renderRequests();renderLoans();renderMembers();renderReports();renderActivity()}
async function approveRequest(id){const r=data.requests.find(x=>String(x.id)===String(id));if(!r||r.status!=="Pending")return;const item=data.resources.find(x=>String(x.id)===String(r.resourceId));if(!item||item.available<1){toast("This resource is no longer available.");return;}r.status="Approved";item.available--;const dueDate=new Date();dueDate.setDate(dueDate.getDate()+7);const dueISO=`${dueDate.getFullYear()}-${String(dueDate.getMonth()+1).padStart(2,"0")}-${String(dueDate.getDate()).padStart(2,"0")}`;const loan={id:String(Date.now()),resourceId:item.id,resource:item.name,member:r.member,date:new Date().toLocaleDateString(),due:dueDate.toLocaleDateString(),dueDate:dueISO,status:"Checked out"};data.loans.push(loan);try{await save();await recordActivity("Request approved",`${r.member}'s request for ${r.resource} was approved`,"✓",r.resource);if(r.uid)await createNotification(r.uid,"request-decision","Request approved",`Your request for ${r.resource} was approved. Your checkout is ready.`);toast("Request approved and checkout recorded.");}catch(e){toast(e.message)}}
async function rejectRequest(id){const r=data.requests.find(x=>String(x.id)===String(id));if(!r||r.status!=="Pending")return;r.status="Rejected";try{await save();await recordActivity("Request rejected",`${r.member}'s request for ${r.resource} was rejected`,"×",r.resource);if(r.uid)await createNotification(r.uid,"request-decision","Request not approved",`Your request for ${r.resource} was rejected. Contact an administrator if you have questions.`);toast("Request rejected.")}catch(e){toast(e.message)}}
async function changeLoanDueDate(id){
  if(currentRole!=="Administrator")return;
  const loan=data.loans.find(l=>String(l.id)===String(id));if(!loan)return;
  let value;
  if(window.Swal){
    const result=await window.Swal.fire({title:"Change return due date",text:`Choose a new return date for ${loan.resource}.`,input:"date",inputValue:loanDueDate(loan)||new Date().toISOString().slice(0,10),showCancelButton:true,confirmButtonText:"Save due date",cancelButtonText:"Cancel",customClass:{popup:"sharespace-swal"},inputValidator:v=>!v?"Choose a return date.":undefined});
    if(!result.isConfirmed)return;value=result.value;
  }else{value=window.prompt("Enter the new return due date (YYYY-MM-DD):",loanDueDate(loan)||new Date().toISOString().slice(0,10));if(value===null)return;}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(new Date(value+"T12:00:00").getTime())||new Date(value+"T12:00:00").toISOString().slice(0,10)!==value){await showNotice("Enter a valid return date.","error");return;}
  try{await updateDoc(doc(db,"workspaces",workspaceId,"loans",String(id)),{dueDate:value,due:new Date(value+"T12:00:00").toLocaleDateString(),status:"Checked out"});await recordActivity("Due date updated",`${activeUserName} changed the return date for ${loan.resource} borrowed by ${loan.member}`,"◷",loan.resource);toast("Return due date updated.");}catch(e){showNotice(friendlyError(e),"error");}
}
async function updateMemberRole(uid){
 if(currentRole!=="Administrator"||uid===user.uid)return;
 const select=[...document.querySelectorAll("[data-member-role-select]")].find(x=>x.dataset.memberRoleSelect===uid);
 if(!select)return;
 const member=data.members.find(m=>(m.uid||m.id)===uid),newRole=select.value;
 if(!member||!["Member","Administrator"].includes(newRole)||newRole===member.role)return;
 try{
   await updateDoc(doc(db,"workspaces",workspaceId,"members",uid),{role:newRole});
   await createNotification(uid,"role-change","Workspace role updated",`Your workspace role has been changed to ${newRole}.`);
   await recordActivity("Member role updated",`${activeUserName} changed ${member.name}'s role to ${newRole}`,"♙");
   toast("Member role updated and notification sent.");
 }catch(e){toast(friendlyError(e));}
}
async function removeMember(uid){
 if(currentRole!=="Administrator"||uid===user.uid)return;
 const member=data.members.find(m=>(m.uid||m.id)===uid);if(!member)return;
 if(data.loans.some(l=>l.member===member.name)){await showNotice("This member has an active checkout. Record the return before removing them.","warning");return;}
 const decision=await askConfirmation(`Remove ${member.name}?`,"They will lose access to this workspace and its ChatSpace. They will receive a removal notice.","Remove member");
 if(!decision.isConfirmed)return;
 try{
   const message=`You have been removed from the ${workspaceName} workspace by an administrator. You no longer have access to its resources, requests, or ChatSpace.`;
   await updateDoc(doc(db,"users",uid),{workspaceId:null,workspaceNotice:{message,workspaceName,removedAt:serverTimestamp()},updatedAt:serverTimestamp()});
   await deleteDoc(doc(db,"workspaces",workspaceId,"members",uid));
   await recordActivity("Member removed",`${activeUserName} removed ${member.name} from the workspace`,"−");
   toast("Member removed and notified.");
 }catch(e){showNotice(friendlyError(e),"error");}
}
async function returnLoan(id){const loan=data.loans.find(x=>String(x.id)===String(id));if(!loan)return;const item=data.resources.find(x=>String(x.id)===String(loan.resourceId));if(item)item.available=Math.min(item.total,item.available+1);data.loans=data.loans.filter(x=>String(x.id)!==String(id));try{await save();await recordActivity("Item returned",`${loan.member} returned ${loan.resource}`,"↩",loan.resource);toast("Return recorded. Inventory updated.")}catch(e){toast(e.message)}}
function openModal(resource=null){$("#resourceForm").dataset.editId=resource?.id||"";$("#modalTitle").textContent=resource?"Edit resource":"Add resource";$("#resourceName").value=resource?.name||"";$("#resourceCategory").value=resource?.category||"Technology";$("#resourceQuantity").value=resource?.total||1;$("#resourceLowStock").value=resource?.lowStockThreshold??2;$("#resourceLocation").value=resource?.location||"";$("#modalBackdrop").classList.add("open");$("#resourceName").focus()}
function closeModal(){$("#modalBackdrop").classList.remove("open")}
async function requestResource(id){const r=data.resources.find(x=>String(x.id)===String(id));if(!r||r.available<1)return;const req={resourceId:r.id,resource:r.name,member:activeUserName,uid:user.uid,initials:initialsFor(activeUserName),date:new Date().toLocaleDateString(),purpose:"Resource request",status:"Pending",createdAt:serverTimestamp()};try{await addDoc(collection(db,"workspaces",workspaceId,"requests"),req);await recordActivity("Request submitted",`${activeUserName} requested ${r.name}`,"↗",r.name);try{await notifyAdmins("New resource request",`${activeUserName} requested ${r.name}. Review it in Requests.`);}catch(notificationError){console.warn("Admin notification could not be sent:",notificationError);}toast("Request submitted for administrator review.");}catch(e){toast(friendlyError(e))}}
$("#notificationBell").addEventListener("click",()=>{$("#notificationPopover").classList.toggle("open");$("#notificationBell").setAttribute("aria-expanded",String($("#notificationPopover").classList.contains("open")));});
$("#markAllReadBtn").addEventListener("click",markAllNotificationsRead);
$("#notificationList").addEventListener("click",async e=>{const row=e.target.closest("[data-notification]");if(!row)return;await markNotificationRead(row.dataset.notification);$("#notificationPopover").classList.remove("open");const n=data.notifications.find(x=>x.id===row.dataset.notification);showView(n?.type==="chat-message"?"chatspace":n?.type==="role-change"?"members":"requests");});
document.addEventListener("click",e=>{if(!e.target.closest(".notification-wrap")){$("#notificationPopover").classList.remove("open");$("#notificationBell").setAttribute("aria-expanded","false");}});
document.addEventListener("click",e=>{const nav=e.target.closest("[data-view]");if(nav)showView(nav.dataset.view);const go=e.target.closest("[data-goto]");if(go)showView(go.dataset.goto);const ap=e.target.closest("[data-approve]");if(ap)approveRequest(ap.dataset.approve);const re=e.target.closest("[data-reject]");if(re)rejectRequest(re.dataset.reject);const ret=e.target.closest("[data-return]");if(ret)returnLoan(ret.dataset.return);const due=e.target.closest("[data-set-due]");if(due)changeLoanDueDate(due.dataset.setDue);const role=e.target.closest("[data-save-role]");if(role)updateMemberRole(role.dataset.saveRole);const remove=e.target.closest("[data-remove-member]");if(remove)removeMember(remove.dataset.removeMember);const ed=e.target.closest("[data-edit]");if(ed){const r=data.resources.find(x=>String(x.id)===ed.dataset.edit);openModal(r)}const del=e.target.closest("[data-delete]");if(del){const id=del.dataset.delete,r=data.resources.find(x=>String(x.id)===id);if(data.loans.some(l=>String(l.resourceId)===id)){showNotice("Return active checkouts before deleting this resource.","warning");return;}askConfirmation(`Delete ${r.name}?`,"This resource will be removed from the workspace inventory.","Delete resource").then(result=>{if(!result.isConfirmed)return;data.resources=data.resources.filter(x=>String(x.id)!==id);save().then(()=>recordActivity("Resource deleted",`${activeUserName} deleted ${r.name} from inventory`,"−",r.name)).then(()=>toast("Resource deleted.")).catch(err=>showNotice(err.message,"error"));});}const req=e.target.closest("[data-request-resource]");if(req)requestResource(req.dataset.requestResource);});
$("#primaryAction").addEventListener("click",()=>openModal());$("#addResourceBtn").addEventListener("click",()=>openModal());$("#closeModal").addEventListener("click",closeModal);$("#cancelModal").addEventListener("click",closeModal);$("#modalBackdrop").addEventListener("click",e=>{if(e.target.id==="modalBackdrop")closeModal()});
$("#resourceForm").addEventListener("submit",async e=>{e.preventDefault();const id=e.currentTarget.dataset.editId,name=$("#resourceName").value.trim(),category=$("#resourceCategory").value,qty=Number($("#resourceQuantity").value),lowStock=Number($("#resourceLowStock").value),location=$("#resourceLocation").value.trim();if(currentRole!=="Administrator"){toast("Only administrators can manage inventory.");return;}if(!Number.isInteger(lowStock)||lowStock<0||lowStock>500){toast("Enter a low-stock threshold from 0 to 500.");return;}const wasEdit=!!id;if(id){const r=data.resources.find(x=>String(x.id)===String(id)),used=r.total-r.available;r.name=name;r.category=category;r.total=qty;r.available=Math.max(0,qty-used);r.lowStockThreshold=lowStock;r.location=location;}else{data.resources.push({id:String(Date.now()),name,category,total:qty,available:qty,lowStockThreshold:lowStock,location,emoji:({Technology:"💻",Presentation:"📽️",Audio:"🎤",Supplies:"📦"})[category]});}try{await save();await recordActivity(wasEdit?"Resource updated":"Resource added",`${activeUserName} ${wasEdit?"updated":"added"} ${name} ${wasEdit?"in":"to"} inventory`,wasEdit?"✎":"＋",name);closeModal();toast("Inventory saved to your workspace.");}catch(err){toast(friendlyError(err));}});
["inventorySearch","categoryFilter","availabilityFilter","locationFilter","inventorySort"].forEach(id=>$("#"+id).addEventListener("input",renderInventory));["requestSearch","requestFilter"].forEach(id=>$("#"+id).addEventListener("input",renderRequests));$("#loanSearch").addEventListener("input",renderLoans);["activitySearch","activityFilter"].forEach(id=>$("#"+id).addEventListener("input",renderActivity));["memberSearch","memberRoleFilter"].forEach(id=>$("#"+id).addEventListener("input",renderMembers));$("#exportReportBtn").addEventListener("click",exportReports);
$("#chatForm").addEventListener("submit",e=>{e.preventDefault();sendChatMessage($("#chatMessageInput").value);});
$("#mobileMenu").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
$("#logoutBtn").addEventListener("click",async()=>{try{await signOut(auth);showAuth();}catch(e){toast(e.message)}});
$("#loginTab").addEventListener("click",()=>setAuthMode("login"));$("#signupTab").addEventListener("click",()=>setAuthMode("signup"));$("#authForm").addEventListener("submit",handleAuth);
$("#createWorkspaceBtn").addEventListener("click",createWorkspace);$("#joinWorkspaceBtn").addEventListener("click",joinWorkspace);
$("#dateLabel").textContent=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"}).format(new Date()).toUpperCase()+" · ORGANIZATION WORKSPACE";
setAuthMode("login");
onAuthStateChanged(auth,async current=>{
  user=current;
  if(!current){showAuth();return;}
  try{
    const profile=await getDoc(doc(db,"users",current.uid));
    if(!profile.exists()||!profile.data().workspaceId){
      activeUserName=current.displayName||current.email;
      showWorkspaceSetup();
      if(profile.exists()&&profile.data().workspaceNotice?.message){
        await showNotice(profile.data().workspaceNotice.message,"warning");
        try{await updateDoc(doc(db,"users",current.uid),{workspaceNotice:null});}catch(e){}
      }
    }else{
      await enterWorkspace();
    }
  }catch(e){
    showWorkspaceSetup();
    $("#setupError").textContent=friendlyError(e);
  }
});
