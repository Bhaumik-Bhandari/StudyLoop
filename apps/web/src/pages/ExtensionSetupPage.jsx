import { ArrowLeft, Check, Chrome, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { isExtensionConfigured } from "../lib/extensionBridge.js";

export default function ExtensionSetupPage() {
  const connectedToBuild = isExtensionConfigured();
  return <main className="content-page extension-setup-page">
    <Link className="back-link" to="/settings"><ArrowLeft size={15} /> Settings</Link>
    <header className="content-intro"><p className="eyebrow">Optional Chrome companion</p><h1>Keep distracting sites out of a focus session.</h1><p>StudyLoop Focus is included in this project. It applies Chrome rules during a screen or paper focus session, and pauses blocking when you pause the timer.</p></header>
    <aside className="attendance-privacy-note"><ShieldCheck size={18} /><p><strong>What it can access</strong><span>Chrome asks for permission to the sites in your block list. Allow-only mode needs broader website access. The extension does not read page contents or send browsing history to StudyLoop.</span></p></aside>
    <section className="extension-setup-steps" aria-label="Extension setup steps">
      <article><span>01</span><div><h2>Open Chrome extensions</h2><p>In Chrome, visit <code>chrome://extensions</code> and switch on Developer mode.</p></div></article>
      <article><span>02</span><div><h2>Download and unzip StudyLoop Focus</h2><p>Download the extension package below and extract it to a folder that you will keep on this computer.</p><a className="secondary-action extension-download" href="/downloads/studyloop-focus-extension-v0.2.2.zip" download><Chrome size={15} /> Download extension ZIP</a></div></article>
      <article><span>03</span><div><h2>Load the extension once</h2><p>On <code>chrome://extensions</code>, turn on Developer mode, choose <strong>Load unpacked</strong>, and select the extracted folder. The included package uses the same extension ID for every download, so the website connects automatically.</p></div></article>
      <article><span>04</span><div><h2>Select apps and study sites</h2><p>In the StudyLoop Focus popup, tick distracting sites to block. In allow-only mode, type study-site names such as Google Docs, Moodle, or Wikipedia; enter a domain for college-specific portals. These choices apply to websites, not installed desktop or phone apps. Save and approve Chrome’s site-access prompt, then start a screen or paper session.</p></div></article>
    </section>
    <div className="extension-setup-footer"><p className={connectedToBuild ? "extension-configured" : "extension-not-configured"}>{connectedToBuild ? <><Check size={16} /> This web build has an extension ID configured. Reload the extension and refresh StudyLoop if it does not respond.</> : <><Chrome size={16} /> This web build does not have an extension ID configured yet.</>}</p><Link className="secondary-action" to="/settings">Back to Settings</Link></div>
    <p className="settings-note"><strong>One-time browser setup</strong><span>Chrome and Edge require extensions downloaded outside their official stores to be loaded in Developer mode. A future one-click install needs a published Chrome Web Store listing.</span></p>
  </main>;
}
