// LifeLedger service worker: shows risk alerts sent by Web Push.
// The push carries no payload (a "tickle"), so the worker asks the server for the newest alert and shows it.
self.addEventListener("push", (event) => {
  event.waitUntil(
    fetch("/api/alerts/latest", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((alert) =>
        self.registration.showNotification(alert?.title ?? "LifeLedger", {
          body: alert?.body ?? "You have a new money alert.",
          data: { link: alert?.link ?? "/alerts" },
        }),
      ),
  );
});

// Clicking the notification opens the page the alert points to.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data?.link ?? "/alerts"));
});
