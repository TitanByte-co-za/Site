export function createRateLimiter({maxKeys=20000,clock=Date.now}={}){
  const entries=new Map();
  return {hit(key,{limit,windowMs=60000}){
    const at=clock();
    let entry=entries.get(key);
    if(entry&&entry.until<=at){entries.delete(key);entry=null;}
    if(!entry&&entries.size>=maxKeys){
      for(const [stored,value] of entries) if(value.until<=at) entries.delete(stored);
      if(entries.size>=maxKeys) return false;
    }
    entry??={count:0,until:at+windowMs};
    if(entry.count>=limit) return false;
    entry.count++;
    entries.set(key,entry);
    return true;
  }};
}
