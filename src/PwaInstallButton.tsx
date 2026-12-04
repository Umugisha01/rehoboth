import { useState } from "react";
import { Download, X } from "lucide-react";

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function installInstructions() {
  const userAgent = navigator.userAgent;
  const isAppleMobile = /iPad|iPhone|iPod/.test(userAgent)
    || (/Macintosh/.test(userAgent) && navigator.maxTouchPoints > 1);

  if (isAppleMobile) return "In Safari, tap Share, then choose Add to Home Screen.";
  if (/Android/.test(userAgent)) return "In Chrome, open the browser menu and choose Install app or Add to Home screen.";
  if (/Macintosh|Mac OS X/.test(userAgent)) {
    return "In Safari, choose File > Add to Dock. In Chrome or Edge, open the browser menu and choose Install ItoreroLink.";
  }
  return "In Chrome or Edge, select the install icon in the address bar, or open the browser menu and choose Install ItoreroLink.";
}

export default function PwaInstallButton({
  installPrompt,
  installed,
  onPromptConsumed,
  onInstalled,
}: {
  installPrompt: InstallPromptEvent | null;
  installed: boolean;
  onPromptConsumed: () => void;
  onInstalled: () => void;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [installError, setInstallError] = useState("");

  const install = async () => {
    setInstallError("");
    if (!installPrompt) {
      setHelpOpen(true);
      return;
    }

    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      onPromptConsumed();
      if (choice.outcome === "accepted") onInstalled();
      else setHelpOpen(true);
    } catch {
      onPromptConsumed();
      setInstallError("The install prompt could not be opened. Use the browser instructions below instead.");
      setHelpOpen(true);
    }
  };

  if (installed) return null;

  return <>
    <button className="secondary-button install-app-button" onClick={() => void install()}>
      <Download size={15} />
      <span>Install app</span>
    </button>
    {helpOpen && <div className="modal-backdrop pwa-install-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) setHelpOpen(false);
    }}>
      <section className="member-modal pwa-install-dialog" role="dialog" aria-modal="true" aria-labelledby="pwa-install-title">
        <header className="modal-header">
          <div><p className="eyebrow">INSTALL ON THIS DEVICE</p><h2 id="pwa-install-title">Install Rehoboth</h2></div>
          <button className="icon-button" onClick={() => setHelpOpen(false)} aria-label="Close install instructions"><X size={18} /></button>
        </header>
        <div className="pwa-install-content">
          {installError && <p className="pwa-install-error" role="alert">{installError}</p>}
          <p>{installInstructions()}</p>
          <p>After installation, open Rehoboth from your home screen or app list. It launches in its own app window.</p>
          <p className="pwa-install-note">An internet connection is still required to sign in and use church records. Sensitive records are not stored for offline use.</p>
        </div>
      </section>
    </div>}
  </>;
}
