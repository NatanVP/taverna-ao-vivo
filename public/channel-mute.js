// A preference belongs to one person on this device, never to the channel on the server.
export function createChannelMute({storage=()=>localStorage}={}) {
 const cache=new Map(),dirty=new Set(),key=(user,channel)=>`tav-muted:${encodeURIComponent(user)}:${encodeURIComponent(channel)}`;
 function muted(user,channel){if(!user||!channel)return false;const k=key(user,channel);if(dirty.has(k))return cache.get(k)===true;try{const value=storage().getItem(k)==='true';cache.set(k,value);return value;}catch{return cache.get(k)===true;}}
 function set(user,channel,value){if(!user||!channel)return;const k=key(user,channel);cache.set(k,!!value);try{if(value)storage().setItem(k,'true');else storage().removeItem(k);dirty.delete(k);}catch{dirty.add(k);}}
 return {muted,set};
}
