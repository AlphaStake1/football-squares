// Discover local Wallet Standard providers only after an explicit request.
// Request public accounts only. No signing, transaction, balance or RPC code.
const addressPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const onSolana = chains => Array.isArray(chains) && chains.some(c=>typeof c==='string' && c.startsWith('solana:'));

export function walletPicker(root) {
  const wallets = new Set();
  let alive=true, active;
  const status = root.querySelector('[data-wallet-status]');
  const choices = root.querySelector('[data-wallet-choices]');
  const discover = root.querySelector('[data-find]');
  const hide = root.querySelector('[data-forget]');
  const handlers = new AbortController();
  const {signal}=handlers;

  function forget(){
    active=null;
    wallets.clear();choices.replaceChildren();
    status.textContent='Address hidden. To revoke site permission, open your wallet’s connected sites.';
    hide.hidden=true;discover.hidden=false;
  }
  async function choose(wallet){
    if(active || !alive)return;
    active=wallet;
    choices.replaceChildren();discover.hidden=true;
    status.textContent='Check your wallet for a public account request. Decline any transaction or signature request.';
    try {
      const result=await wallet.features['standard:connect'].connect();
      if(!alive||active!==wallet)return;
      const account=result?.accounts?.find(a=>onSolana(a.chains)&&addressPattern.test(a.address));
      if(!account)throw new Error();
      // Intentionally avoid persisting or transmitting the account.
      status.textContent='Account preview · '+account.address.slice(0,5)+'…'+account.address.slice(-5)+
        '. Snapshot only. This does not authenticate a player or show any balance.';
      hide.hidden=false;
    }catch{
      if(!alive)return;
      active=null;wallets.clear();choices.replaceChildren();discover.hidden=false;
      status.textContent='No account shared. Play is still available.';
    }
  }
  const register = (...items) => {
    if (!alive)return ()=>{};
    for(const w of items){
      if(wallets.has(w)||wallets.size>=12||!onSolana(w?.chains)||typeof w.name!=='string' ||
         typeof w.features?.['standard:connect']?.connect!=='function')continue;
      wallets.add(w);
      const b=document.createElement('button');
      b.type='button';b.className='secondary';b.textContent='Request account · '+w.name.slice(0,38);
      b.addEventListener('click',()=>choose(w),{signal});choices.append(b);
    }
    if(wallets.size&&!active)status.textContent='Choose a wallet to request access to its public account. Only approve an extension you recognize.';
    return ()=>{};
  };
  const api = Object.freeze({register});
  const listen = event=>{
    if(typeof event.detail==='function')try{ event.detail(api); }catch{ /* Ignore unsupported extensions. */ }
  };
  function scan(){
    status.textContent='No compatible extension announced itself. You can continue without one.';
    window.addEventListener('wallet-standard:register-wallet',listen,{signal});
    window.dispatchEvent(new CustomEvent('wallet-standard:app-ready',{detail:api}));
  }
  discover.addEventListener('click',scan,{signal});
  hide.addEventListener('click',forget,{signal});
  return ()=>{alive=false;handlers.abort();wallets.clear();active=null;};
}
