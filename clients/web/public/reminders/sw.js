self.addEventListener('push',event=>{
  event.waitUntil(self.registration.showNotification('Blindside',{body:'A practice update is ready.',tag:'blindside-practice'}));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();event.waitUntil(self.clients.openWindow('/notebook/schedule'));
});
