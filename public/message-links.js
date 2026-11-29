import { markdown } from './markdown.js';
// Only web URLs become links; all message content remains DOM text.
export function messageText(text) {
 const node=document.createElement('div');node.className='message-text';node.append(markdown(text,webLink));node.normalize();return node;
}
// `length` is how much of the match was used: closing punctuation (and, inside emphasis, asterisks) goes back to the parser.
function webLink(match,emphasis){
 const pairs={')':'(',']':'[','}':'{'},count={};for(const c of match)count[c]=(count[c]||0)+1;
 let length=match.length;
 for(;;){const c=match[length-1];if('.,!?;:…'.includes(c)||(emphasis&&c==='*'))length--;else if(pairs[c]&&count[c]>(count[pairs[c]]||0)){count[c]--;length--;}else break;}
 const value=match.slice(0,length);
 let url;try{const u=new URL(value);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)url=u;}catch{}
 if(!url)return {length,node:document.createTextNode(value)};
 const a=document.createElement('a');a.href=url.href;a.textContent=value;a.target='_blank';a.rel='noopener noreferrer';return {length,node:a};
}
