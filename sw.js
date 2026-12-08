/* NEXORA service worker — safe app-shell caching; never cache private API/auth traffic */
const NX_CACHE='nexora-shell-v5';
const NX_SHELL=['/','/manifest.json','/nexora-modern.css','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(NX_CACHE);
  await Promise.all(NX_SHELL.map(async path=>{try{await cache.add(new Request(path,{cache:'reload'}));}catch(_){}}));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('nexora-shell-')&&key!==NX_CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 if(url.pathname.startsWith('/rest/')||url.pathname.startsWith('/auth/')||url.pathname.startsWith('/functions/')||url.pathname.includes('/storage/')||url.pathname.includes('/realtime'))return;
 if(request.mode==='navigate'){
  event.respondWith((async()=>{
   const cache=await caches.open(NX_CACHE);
   try{
    const response=await fetch(request);
    if(response&&response.ok)await cache.put('/',response.clone());
    return response;
   }catch(_){return (await cache.match('/'))||new Response('Brak połączenia. Połącz się z internetem i odśwież NEXORĘ.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}
  })());
  return;
 }
 if(/\.(?:css|js|png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(url.pathname)){
  event.respondWith((async()=>{
   const cache=await caches.open(NX_CACHE),cached=await cache.match(request);
   const network=fetch(request,{cache:'no-cache'}).then(async response=>{if(response&&response.ok)await cache.put(request,response.clone());return response;}).catch(()=>null);
   return await network||cached||new Response('',{status:504});
  })());
 }
});
self.addEventListener('push',event=>{
 let data={title:'NEXORA',body:'Masz nowe powiadomienie.',url:'/'};
 try{if(event.data){const incoming=event.data.json();data={...data,...incoming};}}catch(_){try{data.body=event.data?.text()||data.body;}catch(__){}}
 event.waitUntil(self.registration.showNotification(data.title||'NEXORA',{
  body:data.body||'Masz nowe powiadomienie.',icon:'/icon-192.png',badge:'/icon-192.png',
  data:{url:data.url||'/'},tag:data.tag||undefined,renotify:false
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||'/',self.location.origin).href;
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async list=>{
  for(const client of list){if(new URL(client.url).origin===self.location.origin){await client.navigate(target);return client.focus();}}
  return self.clients.openWindow(target);
 }));
});
