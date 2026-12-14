# Use Studio from your phone and other computers

Studio keeps running on your laptop, and the laptop keeps the only copy of your data. Your phone and your
other computers open that same Studio through **Tailscale**, a free private network between your own
devices. Every device sees the same, current data, and nothing needs syncing.

Nobody else can reach it:

- Studio still listens on `127.0.0.1` only. Nothing is opened to the internet or your Wi-Fi network.
- Tailscale Serve, running on the laptop, forwards your private Tailscale address to Studio.
- Studio lets a request in only when Tailscale says it comes from a login you listed in
  `STUDIO_REMOTE_LOGINS`.
- Public Tailscale links (Funnel) are always refused, so even a mistake there cannot expose Studio.
- Studio's own password and 6-digit code are still needed on every device.
- On the private address the sign-in cookie is marked `Secure`. Studio's data is never cached on the
  phone: there is no offline copy, and API answers are `no-store`.

Tailscale cannot read your Studio data: connections between your devices are end-to-end encrypted. It
does know your device names, their Tailscale addresses and your login.

**The one limit:** the laptop has to be on, awake and connected to the internet when you use Studio from
elsewhere.

## One-time setup (about 20 minutes)

### 1. Tailscale account

1. Go to [tailscale.com](https://tailscale.com) and choose **Get started**. Sign in with Google using the
   A&A Gmail, not a company account. The free Personal plan is enough.
2. Make sure that Google account has 2-Step Verification turned on. Whoever controls it controls your
   private network.

### 2. The laptop

1. Install Tailscale for Windows from [tailscale.com/download](https://tailscale.com/download) and sign in
   with the same account.
2. In the admin console, [login.tailscale.com/admin](https://login.tailscale.com/admin):
   - **Machines:** rename the laptop to something short, for example `aa-studio`, so the address is easy
     to read. In its menu, choose **Disable key expiry**, so the laptop does not drop off the network
     every few months.
   - **DNS:** keep **MagicDNS** on and turn on **HTTPS Certificates**.
3. In PowerShell on the laptop, forward your private address to Studio:

   ```powershell
   tailscale serve --bg http://127.0.0.1:4310
   ```

   ```powershell
   tailscale serve status
   ```

   The status shows your address, for example `https://aa-studio.tail1234.ts.net`. The setting survives
   restarts. Never use `tailscale funnel` for Studio.
4. Tell Studio about it. Create `apps/studio/.env` (copy `apps/studio/.env.example`; it is gitignored) and
   set the address and your Tailscale login:

   ```
   STUDIO_REMOTE_ORIGIN=https://aa-studio.tail1234.ts.net
   STUDIO_REMOTE_LOGINS=your-a-and-a-address@gmail.com
   ```

5. Start Studio in the background, and have it start whenever you sign in to Windows:

   ```powershell
   npm run studio:start
   ```

   ```powershell
   powershell -ExecutionPolicy Bypass -File apps/studio/scripts/windows/install-startup.ps1
   ```

   **Settings > About** in Studio now says "Remote access: On".
6. Keep the laptop awake while plugged in. In **Settings > System > Power & battery > Screen, sleep and
   hibernate timeouts**, set "When plugged in, put my device to sleep after" to **Never**. If you keep the
   lid closed, set **Control Panel > Power Options > Choose what closing the lid does > When plugged in**
   to **Do nothing**. After a restart, Studio starts when you sign in to Windows.

### 3. Your phone

1. Install **Tailscale** from the Play Store or App Store, sign in with the same account, and switch it
   on.
2. Open Chrome (Android) or Safari (iPhone) and go to your address, for example
   `https://aa-studio.tail1234.ts.net`.
3. Sign in with the Studio password and the 6-digit code.
4. Add it to the home screen so it opens like an app:
   - **Android:** Chrome menu (three dots) > **Add to Home screen** > **Install**.
   - **iPhone:** Share > **Add to Home Screen**.

### 4. Your other computers

Install Tailscale, sign in with the same account, and open the address in a browser. Only do this on
computers you own. A shared or cyber-cafe computer can carry malware that records passwords; do not install
Tailscale there or sign in to Studio there.

## Everyday use

- Open Studio from the home-screen icon or the address. You are signed out after 30 minutes without
  activity, and after 12 hours in any case.
- **Settings > Sessions** lists every signed-in device. Sign out the ones you do not recognise.
- **Settings > Audit log** records each sign-in, with "via: tailscale" for the phone and other computers.

## Update Studio after pulling new code

```powershell
git pull
```

```powershell
npm run studio:update
```

This stops Studio, rebuilds the UI and starts it again.

## If something goes wrong

| Problem | What to do |
|---|---|
| The phone says the site cannot be reached | Is the laptop on, awake and online? Is Tailscale on in the phone? Run `tailscale serve status` on the laptop. |
| "Remote access is off" | `STUDIO_REMOTE_ORIGIN` is not set in `apps/studio/.env`, or Studio was not restarted (`npm run studio:stop`, then `npm run studio:start`). |
| "This Tailscale account is not allowed to open Studio" | The phone is signed in to Tailscale with a different account. Use the one in `STUDIO_REMOTE_LOGINS`. |
| "Studio only opens on your own Tailscale devices" | The request came without a Tailscale identity, for example through a public Funnel link. Use the private address. |
| Studio does not start | Look at `studio-data/logs/studio-error.log`. |

## Lost a device

- **Phone or other computer:**
  1. Remove it in the Tailscale admin console under **Machines**.
  2. In Studio, **Settings > Sessions > Sign out other sessions**.
  3. Change the Studio password if you think someone saw it.
- **The laptop:** your data goes with it. Keep a recent encrypted backup elsewhere (see
  [backups.md](backups.md)). Turn on Windows **Device encryption** (Settings > Privacy & security) so a
  stolen laptop's disk cannot be read.

## Turn it off

1. Remove the two `STUDIO_REMOTE_` lines from `apps/studio/.env` and restart Studio.
2. Run `tailscale serve reset` on the laptop.
3. To stop the automatic start, run `apps/studio/scripts/windows/uninstall-startup.ps1`.

## For developers

- **Settings:** `STUDIO_REMOTE_ORIGIN` and `STUDIO_REMOTE_LOGINS` are parsed in
  `server/config.ts` (`parseRemoteAccess`). The origin must be `https://<device>.<tailnet>.ts.net` with
  nothing after it.
- **The guard:** `server/security.ts` treats a request as remote when it names the Tailscale host or carries
  proxy or Tailscale identity headers (a browser on the laptop sends neither). Remote requests need
  remote access to be on, an allowed `Host` and an allowed `Tailscale-User-Login`. Tailscale Serve sets
  that header for the device's user and strips client copies; Funnel and tagged devices never get one.
- **CSRF:** the Tailscale origin is added to the CSRF origin list.
- **Cookies:** session cookies get `Secure` on remote requests.
- **Tests:** `test/remote-access.test.ts`.
