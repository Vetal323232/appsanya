self.addEventListener("push", (e) =>
  e.waitUntil(
    (async () => {
      let body = "Откройте приложение, чтобы посмотреть напоминания.";
      try {
        const res = await fetch("/push", {
          credentials: "include",
          cache: "no-store",
        });
        if (res.ok) body = (await res.json()).message || body;
      } catch {}
      await self.registration.showNotification("На двоих", {
        body,
        icon: "/icon192.png",
        tag: "flat-reminder",
      });
    })(),
  ),
);
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/"));
});
