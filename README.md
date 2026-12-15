<p align="center">
  <img src="docs/hero.png" alt="Sillage: every parcel from your inbox, tracked in one place" width="100%">
</p>

<p align="center">
  <b>A tiny browser extension that finds tracking numbers in your emails and follows every parcel for you.</b><br>
  No account. No server. Your emails never leave your browser.
</p>

<p align="center">
  <a href="https://github.com/ireptorr/sillage/releases/latest"><img alt="Downloads" src="https://img.shields.io/github/downloads/ireptorr/sillage/total?label=downloads&style=flat-square&color=E8602C"></a>
  <img alt="Chrome, Edge, Brave, Opera, Firefox" src="https://img.shields.io/badge/Chrome%20·%20Edge%20·%20Brave%20·%20Opera%20·%20Firefox-1A1814?style=flat-square">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-1A1814?style=flat-square">
</p>

---

## ✨ Why Sillage?

Five shops, five emails, five carrier websites. Sillage reads the emails for you and shows every parcel in one list, with its live status.

- 📬 **Finds parcels on its own** in the Gmail session already open in your browser.
- 🚚 **Live status from the carrier itself**: La Poste, Chronopost, GLS, DHL, Mondial Relay and more. 17TRACK covers the rest.
- 📅 **When it arrives**, down to the delivery window when the carrier gives one.
- 🔑 **Pickup codes and QR codes** right on the card, ready to copy or scan.
- 🔗 **One card per shipment**, even when the parcel changes carrier or goes through a forwarder.
- 🔔 **Notifications** when a parcel is out for delivery, ready for pickup or delivered.
- 🛡️ **Only parcels coming to you**: no ads, and nothing you ship yourself (a sale on Vinted, eBay, Leboncoin…).
- 🪶 **Featherweight**: vanilla JavaScript, no dependencies, light and dark mode, English and French.

## 📸 A quick look

<table>
  <tr>
    <td align="center"><img src="docs/popup-light.png" width="260"><br><sub>Live status, delivery window, pickup code, and parcels grouped by shop</sub></td>
    <td align="center"><img src="docs/popup-done.png" width="260"><br><sub>Where each parcel was left</sub></td>
    <td align="center"><img src="docs/popup-dark.png" width="260"><br><sub>Dark mode</sub></td>
  </tr>
</table>

<p align="center"><img src="docs/settings.png" width="760"><br><sub>Settings, with step-by-step guides</sub></p>

## 🚀 Install

**One package for every browser.** Download **sillage.zip** from the [latest release](../../releases/latest) and unzip it. The same folder works everywhere:

| Browser | Steps |
| --- | --- |
| **Chrome, Edge, Brave, Opera** | Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick the unzipped `sillage` folder. |
| **Firefox** | Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `manifest.json` in the unzipped folder. |

> 💡 Firefox removes temporary add-ons when it restarts. For a permanent install, the add-on needs to be signed on addons.mozilla.org (free, and it can be unlisted).

You can also clone this repository and load its folder the same way.

## 📦 Supported carriers

| Carrier | Detected in emails | Live status |
| --- | :---: | --- |
| La Poste · Colissimo | ✅ | ✅ built in |
| Chronopost | ✅ | ✅ built in |
| GLS | ✅ | ✅ built in (full history with the delivery postcode) |
| DHL (Paket, Deutsche Post) | ✅ | ✅ built in |
| Mondial Relay · Colis Privé | ✅ | ✅ built in, with your postcode |
| Relais Colis | ✅ | ✅ built in |
| Cainiao (AliExpress) | ✅ | ✅ built in |
| UPS · FedEx · DPD · Amazon | ✅ | ✅ via 17TRACK |
| USPS · Royal Mail · PostNL · bpost | ✅ | ✅ via 17TRACK |
| Global-e (international shops) | ✅ | ✅ when you open its tracking page |

Built-in carriers fall back on 17TRACK, if you have a key, whenever their own service doesn't answer. Without a key, every other parcel still links straight to the carrier's own tracking page.

## ⚙️ Optional setup

Both options have a full step-by-step guide inside the extension's settings.

**🔑 17TRACK key, for live status on every carrier.** Free account, 200 parcels included, and refreshes don't count against it. The key stays in your browser.

**📨 Gmail advanced mode, to also search older emails you have already read.** Uses Google's official Gmail API in read-only mode with your own OAuth Client ID (about 5 minutes, one time only).

**🖥️ Outlook, Yahoo, Proton, iCloud and other webmails.** Open the email and click **Scan page** in Sillage.

## 🔒 Privacy

- Everything is stored locally with `storage.local`. There is no Sillage server.
- Emails are read, never stored: only tracking numbers, carrier and shop name are kept.
- Tracking numbers are only sent to the carrier itself (La Poste, GLS, DHL, Mondial Relay, Colis Privé, Relais Colis, Cainiao) or to 17TRACK if you add a key. GLS, DHL, Mondial Relay and Colis Privé also get the delivery postcode, as their own tracking pages ask for it. Sillage never reads the recipient name, address or signature these services return.
- Carrier updates that are not in your language are translated by the browser's built-in translator, or else by Google Translate. Only the update text is sent, never the email or the tracking number.
- On sites other than Gmail, Sillage only reads a page when you click **Scan page** (`activeTab`).

## 🛠️ Development

```bash
git clone https://github.com/ireptorr/sillage.git
cd sillage
node scripts/build.mjs   # needs the `zip` command
```

This creates:

- `dist/sillage.zip`, the universal package for Chromium browsers and Firefox
- `dist/store/sillage-chrome.zip`, ready for the Chrome Web Store
- `dist/store/sillage-firefox.zip`, ready for addons.mozilla.org

A single `manifest.json` declares both `background.service_worker` (Chromium) and `background.scripts` (Firefox). Each browser uses its own key and ignores the other.

```
manifest.json         one manifest for every browser
background.js         alarms and messages
src/carriers.js       tracking number and shipping email detection
src/gmail-session.js  Gmail through the open session (no setup)
src/content-gmail.js  scans emails opened in Gmail
src/gmail.js          Gmail API, advanced mode
src/providers.js      built-in status straight from the carriers
src/tracker.js        17TRACK API v2.2
src/i18n.js           English and French strings
popup/  options/      the window and the settings page
ui/brand.css          colors, type and theme tokens
```

## 🙏 Credits

- Headings use [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque) (SIL Open Font License, see `fonts/LICENSE.txt`).
- Carrier names and logos belong to their owners. Logos are not bundled: they are loaded from each carrier's own website when the window opens.

## 📄 License

[MIT](LICENSE)
