# Build and verification guide

Use Node 24+ and the repository-pinned pnpm version. Run from the Veyminore root.

```sh
pnpm --filter @veyminore/bro-thats-me install --frozen-lockfile
pnpm --filter @veyminore/bro-thats-me dev
pnpm --filter @veyminore/bro-thats-me typecheck
pnpm --filter @veyminore/bro-thats-me test
pnpm --filter @veyminore/bro-thats-me lint
pnpm --filter @veyminore/bro-thats-me build
pnpm --filter @veyminore/bro-thats-me exec playwright install chromium
pnpm --filter @veyminore/bro-thats-me test:e2e
```

Open the URL printed by Vite. Browser checks serve the production build locally. Set `BTM_CHROMIUM_PATH` to use an installed compatible Chromium. Vitest checks the room data without a browser. React mounts the screen and Phaser renders the room from plain TypeScript data.

See the [verification record](verification/2026-12-05-btm-001.md) for the environment and results. Capacitor remains a candidate for native work. Android signing, installation, orientation and physical input have their own future verification gates.

## Run the authoritative sandbox

Start the server and client in separate terminals from the repository root.

```sh
pnpm --filter @veyminore/bro-thats-me install --frozen-lockfile
pnpm --filter @veyminore/bro-thats-me server:dev
pnpm --filter @veyminore/bro-thats-me dev --port 4173
```

Open `http://127.0.0.1:4173/?network` in two independent browser contexts or profiles and choose Connect in each. Open a third and fourth context the same way. The single sandbox room rejects a fifth connection. The plain URL opens the local sandbox. Vite forwards the same-origin `/net` HTTP and WebSocket traffic to the server on port 2567. Reusing the same context allows reconnect during the 20-second reservation. Restart the server for a clean room once the seats have been used.

```sh
pnpm --filter @veyminore/bro-thats-me test:network
BTM_PORT=2667 BTM_NETWORK_E2E=1 BTM_DEV_FIXTURES=1 pnpm --filter @veyminore/bro-thats-me test:e2e network.spec.ts
```

See the [network verification record](verification/2026-12-05-btm-003.md) for tested versions and transport limits.

## BTM-004 local voice

Run the game commands above. For a loopback-only provider probe, install the LiveKit 1.13.11 release binary and start the server on the test machine. Keep its HTTP and RTC ports private. Use its built-in development keys only on this isolated test instance.

```sh
livekit-server --dev --bind 127.0.0.1
```

In the authoritative server terminal, set the development values for that local provider. Start a fresh sandbox server between scenarios to clear the four seats.

```sh
BTM_LIVEKIT_URL=ws://127.0.0.1:7880 BTM_LIVEKIT_KEY=devkey BTM_LIVEKIT_SECRET=secret \
  pnpm --filter @veyminore/bro-thats-me server:dev
```

Open two independent localhost browser profiles at `http://127.0.0.1:4173/?network`. Connect, open Squad voice and select Enable microphone in each. Local media requires a Chromium installation and environment that permit WebRTC ICE and microphone access. Providers receive the audio directly. The game server receives voice-control messages only. The network sandbox can also run with all three LiveKit variables unset, in which case the voice panel reports that voice is unavailable.

The browser suite uses a synthetic Chromium microphone. To run it on a machine that permits this test transport, keep the developer LiveKit server running, stop any prior test runner using port 4175, then run:

```sh
BTM_LIVEKIT_URL=ws://127.0.0.1:7880 BTM_LIVEKIT_KEY=devkey BTM_LIVEKIT_SECRET=secret \
  BTM_PORT=2668 BTM_NETWORK_E2E=1 BTM_VOICE_E2E=1 \
  pnpm --filter @veyminore/bro-thats-me test:e2e voice.spec.ts
```

### Secure physical Android setup

1. Create a dedicated LiveKit Cloud development project. Use its standard `wss://*.livekit.cloud` endpoint and server API credentials. Populate the three variables in [the backend environment template](../.env.voice.example) through the host's private environment or secret store. The device and Vite receive neither API credential. Use a separate restricted game development host and obtain a TLS certificate the devices already trust.
2. On the development host, run the authoritative game server on its default loopback port, 2567, with `BTM_ALLOWED_ORIGINS` set to the exact HTTPS origin. Build and run Vite on loopback for the device build.

```sh
# Start server in its own terminal with the three private LiveKit variables set.
BTM_ALLOWED_ORIGINS=https://game.example.com pnpm --filter @veyminore/bro-thats-me server:dev
# In a second terminal.
VITE_BTM_ANDROID_NETWORK=1 pnpm --filter @veyminore/bro-thats-me build
__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=game.example.com \
  pnpm --filter @veyminore/bro-thats-me exec vite preview --host 127.0.0.1 --port 4173 --strictPort
```

3. Route the trusted HTTPS hostname to Vite through a reverse proxy that supports WebSocket upgrades. For example, restrict the test audience at the network perimeter and use this Caddy site with a real DNS name and reachable certificate validation:

```caddyfile
game.example.com {
  reverse_proxy 127.0.0.1:4173
}
```

   Confirm that `https://game.example.com/net/sandbox` returns the room JSON and that the network game connects in a browser before packaging Android. Both HTTP and WebSocket game traffic use that origin. The configured game host must serve only the trusted test build because Capacitor loads this origin into its WebView. Device networks must also reach the Cloud project's WebRTC/TURN endpoints. Keep the normal Android TLS trust and security settings.
4. Install JDK 21, Android SDK Platform 36, build tools 35.0.0, and platform-tools using Android Studio or `sdkmanager` and accept the SDK licenses for your installation. Set `ANDROID_HOME` to your SDK path. From the Veyminore root, generate and sync the locally ignored Android project, then build its debug APK.

```sh
BTM_ANDROID_ORIGIN=https://game.example.com pnpm --filter @veyminore/bro-thats-me android:prepare
cd products/interfrozt/games/bro-thats-me/android
./gradlew :app:assembleDebug
adb devices -l
adb -s DEVICE_SERIAL install -r app/build/outputs/apk/debug/app-debug.apk
adb -s DEVICE_SERIAL shell am start -n com.veyminore.brothatsme/.MainActivity
```

   Repeat the last two commands for each attached phone. Keep the locally generated project for subsequent syncs. The script adds RECORD_AUDIO and MODIFY_AUDIO_SETTINGS and relies on Capacitor's WebView permission bridge.

### Physical gate checklist

Use two phones first, then four. Record device model, Android and System WebView versions, network path, and pass/fail per case. Restart the sandbox before the four-phone pass.

- Connect from independent phones. Confirm mic off and no OS request until Enable microphone. Deny on one phone, verify movement and the shared Everybody Jump cue, then grant through Android settings and retry.
- Accept on both phones. Verify speech in both directions and speaking indicators. Repeat on speaker, wired headset if supported, and Bluetooth. Check overlap, echo, feedback and switching outputs.
- Mute the microphone and have a peer verify silence while the muted device still hears. Verify individual remote mute, master mute and volume affect only that phone.
- Background and resume, receive an audio interruption, revoke mic permission, and interrupt the network. Verify track release and that reconnect stays mic off until explicit consent.
- Choose Leave voice, then try Disconnect from the game separately. Confirm the peer loses the departing audio and the game reconnect preserves the avatar. Verify an expired/revoked credential cannot recover voice access and an unrelated game room receives no audio.
- Repeat with four devices and three distinct network paths if available. Time ten opt-in attempts and ten reconnects. For latency, use a consented external timing trace with a non-speech click and measure sender vs receiver times on the same instrument. Count dropouts during a fixed interval, collect packet/byte deltas and compare game frame timing with voice off/on. Do not retain conversation audio or credentials.

## BTM-006 private rooms

From the Veyminore root, start the existing server and client in separate terminals.

```sh
pnpm --filter @veyminore/bro-thats-me install --frozen-lockfile
pnpm --filter @veyminore/bro-thats-me server:dev
pnpm --filter @veyminore/bro-thats-me dev --port 4173
```

Open `http://127.0.0.1:4173/?rooms` in independent browser profiles. Create Room in one profile and enter its six-character code in each guest profile. Choose a color and ready up to start. Use Reconnect after network loss during the reservation window. Leave Room relinquishes membership. Local play is available at `?local` and the earlier network proof at `?network`. Voice is optional and uses the existing environment setup.

```sh
pnpm --filter @veyminore/bro-thats-me test:network
pnpm --filter @veyminore/bro-thats-me build
BTM_PORT=2669 BTM_NETWORK_E2E=1 pnpm --filter @veyminore/bro-thats-me test:e2e private-rooms.spec.ts
```

Run on loopback or a restricted development host. See the [conditional scope](decisions/0010-conditional-private-room-prototype.md) and [verification](verification/2026-12-05-btm-006.md).
