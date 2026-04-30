import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Register the service worker for offline cache + Web Push.
// Must run on every page load (not just first visit) so push subscription flows
// can reliably resolve `navigator.serviceWorker.ready`.
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/service-worker.js")
      .catch((err) => {
        // Log only — failure shouldn't block app boot.
        console.warn("[sw] registration failed", err);
      });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
