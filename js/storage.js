import {seed} from './data.js';
const KEY='flowdock-demo-v1';export function load(){try{const raw=localStorage.getItem(KEY);return raw?JSON.parse(raw):seed()}catch{return seed()}}
export function save(state){localStorage.setItem(KEY,JSON.stringify(state));dispatchEvent(new Event('flowdock-change'))}
export function reset(){const data=seed();save(data);return data}
export function getSession(){try{return JSON.parse(sessionStorage.getItem('flowdock-session')||localStorage.getItem('flowdock-session')||'null')}catch{return null}}
export function setSession(user,remember){sessionStorage.removeItem('flowdock-session');localStorage.removeItem('flowdock-session');if(user)(remember?localStorage:sessionStorage).setItem('flowdock-session',JSON.stringify({id:user.id,role:user.role}));}
export function event(state,type,detail={}){state.events.push({type,detail,at:new Date().toISOString()});if(!navigator.onLine)state.pending.push({type,at:new Date().toISOString()});}
