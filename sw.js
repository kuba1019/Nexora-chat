/* NEXORA Web Push service worker */
self.addEventListener('push',event=>{
 let data={title:'NEXORA',body:'Masz nowe powiadomienie.',url:'/'};
 try{if(event.data){const incoming=event.data.json();data={...data,...incoming};}}catch(e){try{data.body=event.data.text()||data.body;}catch(_){}}
 event.waitUntil(self.registration.showNotification(data.title||'NEXORA',{body:data.body||'Masz nowe powiadomienie.',icon:'/icon-192.png',badge:'/icon-192.png',data:{url:data.url||'/'},tag:data.tag||undefined,renotify:false}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||'/',self.location.origin).href;
 event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
  for(const client of list){if(new URL(client.url).origin===self.location.origin){client.navigate(target);return client.focus();}}
  return clients.openWindow(target);
 }));
});
