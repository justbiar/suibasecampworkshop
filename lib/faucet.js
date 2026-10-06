export async function sendTestnetSui(wallet,fetcher=fetch){
 try{
  const response=await fetcher('https://faucet.testnet.sui.io/v2/gas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({FixedAmountRequest:{recipient:wallet}}),signal:AbortSignal.timeout(25000)});
  if(response.status===429)return {status:'limited',message:'The official faucet is rate limited. Wait before trying again.'};
  if(!response.ok)return {status:'unknown',message:'The faucet did not confirm delivery. Check your testnet balance before retrying.'};
  const data=await response.json();
  if(data.status!=='Success')return {status:'failed',message:'The official faucet could not fulfil this request. Try again later.'};
  const coins=data.coins_sent;
  const digest=Array.isArray(coins)&&coins.find(c=>typeof c.transferTxDigest==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,64}$/.test(c.transferTxDigest))?.transferTxDigest;
  if(!digest)return {status:'unknown',message:'No transfer receipt received. Check your testnet balance before retrying.'};
  return {status:'sent',message:'The official faucet returned a transfer receipt. Check your testnet balance.',digest};
 }catch{return {status:'unknown',message:'The request timed out or disconnected. Delivery is unconfirmed; check your balance before retrying.'};}
}
