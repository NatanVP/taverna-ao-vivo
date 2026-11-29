// Failed storage writes keep working for this page; another account never shares a key.
export function createDrafts({storage=()=>localStorage}={}) {
 const cache=new Map(),unsaved=new Set(),versions=new Map(),key=(user,channel)=>`tav-draft:${encodeURIComponent(user)}:${encodeURIComponent(channel)}`;
 function read(user,channel){if(!user||!channel)return '';const k=key(user,channel);if(unsaved.has(k))return cache.get(k)||'';try{const text=storage().getItem(k)||'';cache.set(k,text);return text;}catch{return cache.get(k)||'';}}
 function version(user,channel){return versions.get(key(user,channel))||0;}
 function write(user,channel,text,edited=false){if(!user||!channel)return;const k=key(user,channel);if(edited||read(user,channel)!==text)versions.set(k,version(user,channel)+1);cache.set(k,text);try{if(text)storage().setItem(k,text);else storage().removeItem(k);unsaved.delete(k);}catch{unsaved.add(k);}}
 return {read,write,version,sent(user,channel,text,revision=version(user,channel)){if(version(user,channel)!==revision||read(user,channel)!==text)return false;write(user,channel,'');return true;}};
}
