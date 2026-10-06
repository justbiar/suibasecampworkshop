const $=id=>document.getElementById(id),form=$('join-form');
let saved=null,busy=false,faucet=null;
const mode=new URLSearchParams(location.search).get('mode');if(['human','agent'].includes(mode))form.elements.mode.value=mode;
async function api(path,body){const r=await fetch(path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(65000)});const data=await r.json();if(!r.ok)throw Error(data.error||'Please retry.');return data;}
function faucetReady(){
 const changed=saved&&form.elements.wallet.value.trim().toLowerCase()!==saved.wallet;
 const state=faucet?.claim;
 const used=state?.status==='sent',legacyBlocked=state?.legacy;
 const checking=state?.status==='pending';
 $('request-faucet').textContent=used?'Already claimed':checking?'Check claim status':'Claim 3 Testnet SUI';
 $('request-faucet').disabled=busy||!saved?.wallet||changed||used||legacyBlocked||!faucet?.available||(!faucet?.funded&&!checking);
 $('refresh-faucet').disabled=busy;
 if(changed)$('faucet-status').textContent='Save your changed agent wallet address first.';
}
form.elements.wallet.addEventListener('input',faucetReady);
// Early hint only; the server rejects a taken name on save.
let nameTimer,nameCheck=0;
form.elements.name.addEventListener('input',()=>{
 clearTimeout(nameTimer);const value=form.elements.name.value.trim(),run=++nameCheck;
 if(value.length<2){$('name-status').textContent='Each name can be used by one pass.';return;}
 if(saved&&value===saved.name){$('name-status').textContent='This is your saved name.';return;}
 $('name-status').textContent='Checking name…';
 nameTimer=setTimeout(async()=>{
  try{const {available}=await api('/api/participants?name='+encodeURIComponent(value));if(run===nameCheck)$('name-status').textContent=available?'This name is available.':'This name is already taken. Choose another one.';}
  catch{if(run===nameCheck)$('name-status').textContent='Could not check the name. It will be checked when you save.';}
 },400);
});
function renderHistory(requests){
 $('faucet-history').replaceChildren();
 for(const r of requests){
  const box=document.createElement('div');box.className='request';
  const state=document.createElement('strong');state.textContent=r.status;
  const text=document.createElement('p');text.textContent=r.message;
  const wallet=document.createElement('small');wallet.textContent=`${r.wallet.slice(0,8)}…${r.wallet.slice(-6)} · ${r.created_at||'Just now'}`;
  box.append(state,text,wallet);
  if(r.digest){const receipt=document.createElement('a');receipt.href='https://suiscan.xyz/testnet/tx/'+encodeURIComponent(r.digest);receipt.target='_blank';receipt.rel='noopener noreferrer';receipt.textContent='View testnet transaction ↗';box.append(receipt);}
  $('faucet-history').append(box);
 }
}
async function history(showMessage=true){
 try{
  faucet=await api('/api/faucet');renderHistory(faucet.requests);
  if(showMessage){
   const claim=faucet.claim;
   $('faucet-status').textContent=claim?.legacy?(claim.status==='sent'?'This profile or wallet has already received workshop SUI.':'An earlier request is unconfirmed. Ask the team to check it.'):
    claim?.status==='sent'?claim.message:
    claim?.status==='pending'?'Your transfer is processing. Select Check claim status to confirm it.':
    !faucet.available?'Faucet status is temporarily unavailable. Select Refresh status.':
    !faucet.funded?'Waiting for the organizer to fund the Testnet faucet. Your claim has not been used.':
    saved?.wallet?'Ready: claim 3 Testnet SUI once for your saved agent wallet.':'Save your agent-generated public wallet address to claim 3 Testnet SUI.';
  }
 }catch{faucet=null;if(showMessage)$('faucet-status').textContent='Could not check the faucet. Select Refresh status.';}
 faucetReady();
}
form.onsubmit=async event=>{
 event.preventDefault();$('save-pass').disabled=true;$('join-status').textContent='Saving your pass…';
 try{const values=Object.fromEntries(new FormData(form));values.listed=form.elements.listed.checked;values.walletPublic=values.listed;saved=(await api('/api/participants',values)).profile;$('join-status').textContent='Pass saved. You can update it here in this browser.';await history();}
 catch(e){$('join-status').textContent=e.message;}
 finally{$('save-pass').disabled=false;faucetReady();}
};
$('request-faucet').onclick=async()=>{
 busy=true;faucetReady();$('faucet-status').textContent='Processing your one-time claim…';
 try{const data=await api('/api/faucet',{action:faucet?.claim?.status==='pending'?'status':'claim'});$('faucet-status').textContent=data.message;}
 catch(e){$('faucet-status').textContent=e.message;}
 finally{busy=false;await history(false);faucetReady();}
};
$('refresh-faucet').onclick=()=>history();
try{
 saved=(await api('/api/participants?me')).profile;
 if(saved){for(const key of ['name','mode','wallet'])form.elements[key].value=saved[key];form.elements.listed.checked=Boolean(saved.listed&&saved.wallet_public);$('join-status').textContent=saved.listed&&!saved.wallet_public?'Your name is listed. To also show your public wallet address, tick the visibility option and save again.':'Welcome back. Your workshop pass is saved.';}
}catch{$('join-status').textContent='Registration is temporarily unavailable. Reload to retry.';}
await history();
