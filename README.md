# Anti-Scat

Android-first, local gambling-domain and redirect filtering with an Expo SDK 52 interface. The simulator works on web and Expo Go; real filtering requires an Android native build and explicit VPN and Accessibility consent.

## Run

Use Node 20 LTS and Java 17 for Android builds.

```sh
npm ci
npm test -- --coverage
npx tsc --noEmit
npm run web
# With Android SDK installed and an emulator or USB device connected:
npm run android
```

The **Build Android APK** workflow is manually triggered and uploads an installable release-mode test APK. Expo prebuild's generated development signing key is not a production distribution identity. For a privately signed APK, configure your EAS project and credentials, then use `eas build --platform android --profile preview`. No build, signing, or publication is triggered by this repository's implementation alone.

## Protection and consent

The VPN routes DNS traffic to a local resolver and drops selected known encrypted-DNS endpoint IPs. It does not inspect TLS or forward all internet traffic. Browser Secure DNS, Android Private DNS, IPv6 resolvers outside the configured routes, new DoH endpoints, cached addresses, and direct IP connections can bypass DNS filtering. Accessibility adds visible URL and redirect checks in supported browsers and social WebViews, but apps may hide or change their address controls. This is a best-effort aid, not a guaranteed firewall.

Enable the shield from Home, accept Android's VPN prompt, and enable Anti-Scat in Android Accessibility settings after reading the disclosure. Only one Android VPN can be active at a time. The app processes visible addresses locally and stores bounded activity information locally; it does not upload browsing history. Remote rule sync contacts only the GitHub raw URL you supply. Rules are curated seeds and can become stale or overblock shared infrastructure; inspect categories and the simulator before starting a commitment.

Commitment mode prevents supported in-app disable/rule-weakening actions until cooldown expiry or accountability PIN unlock. Its Settings guard intervenes only on identifiable Anti-Scat settings/removal screens. Android's user and operating system remain in control: service disablement, safe mode, system removal, device reboot and OEM differences prevent tamper-proof enforcement. Keep your accountability PIN recoverable with your partner. iOS is an unavailable stub; a Network Extension entitlement and implementation are separate work.

Savings are an estimate based on the daily PHP amount entered by the user and elapsed protected time, not measured financial savings. Simulator matches do not increment real block statistics.

## Remote rules

Supply an HTTPS `raw.githubusercontent.com` JSON URL. The Blocklist screen validates domains/categories and rejects executable patterns; remote data never becomes code. Use an array such as:

```json
[{"label":"Additional operator roots","category":"operators","domains":["example-gambling.invalid"]}]
```

Categories are `operators`, `providers`, `ads`, and `custom`. Only domain rules are accepted; wildcard roots such as `*.example.invalid` mean the root and its subdomains. Validation limits are defined in `src/services/remoteSync.ts`. Remote updates and category/custom-rule mutations are rejected while commitment is locked.

## Device acceptance checklist

On a physical Android device, verify VPN allow/cancel/revoke, allowed DNS connectivity, blocked A/AAAA answers, upstream failure, native restart, browser and social WebView redirects, Accessibility enable/disable, PIN and cooldown persistence, Settings guard scope, and coexistence with Private DNS. Check generated Android services and permissions after prebuild. TypeScript/unit/bundle checks alone do not establish native runtime correctness.
