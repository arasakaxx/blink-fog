# Blink Fog

Your screen fogs over when you forget to blink. Blink once and it wipes clear.

A desktop app built on the [Presage SmartSpectra SDK](https://presagetech.com/docs/smartspectra-sdk). It is a reminder, not a medical tool.

## See it without a key or a camera

```bash
git clone https://github.com/arasakaxx/blink-fog && cd blink-fog
npm install
npm run demo
```

This plays back eye-openness numbers recorded in a real SmartSpectra session. The fog on your screen is the real thing. The first run downloads Electron; after that the recording needs no network.

## Use it with your own eyes

1. Get a free API key at <https://physiology.presagetech.com/auth/register>.
2. Run `npm start`, read what the camera is for, and press **I agree, turn on the camera**.
3. Paste the key when asked. It is stored encrypted by your system's keychain. (Or set `SMARTSPECTRA_API_KEY`.)
4. Blink normally for 40 seconds, then carry on with your work.

⌘⇧B (Ctrl+Shift+B) pauses from any app. A session is 25 minutes.

Built and tested on one Apple silicon Mac, with Node 26 and Electron 45. The SDK also supports Windows x64; I have not tried Blink Fog there.

## How it works

| Step | File |
|---|---|
| The SDK's 478 face points arrive about 30 times a second | `src/renderer/signals.js` |
| Lid gap divided by eye width gives "how open are the eyes" | `src/core/eye.js` |
| A quick dip and return is a blink. Lids that drop and stay down are a lowered gaze, not a blink | `src/core/blink.js` |
| The SDK's own blink flag counts too. Either one is enough, and a blink both report counts once | `src/core/counter.js` |
| Your own waits between blinks set when the fog starts (4 to 10 seconds) | `src/core/fog.js` |
| The SDK's talking signal holds the fog off during a conversation | `src/core/talk.js` |
| The fog, drawn over every screen, never takes a click | `src/renderer/overlay.js` |

If your face leaves the picture, you look away, or it is too dark, the fog lifts and waits.

## Check the numbers

```bash
npm test        # logic tests
npm run score   # works out every measurement in the write-up again from results/
```

`results/` holds numbers only: eye openness over time, the SDK's blink flag, and blinks counted frame by frame from the video. There are no pictures of anyone in this repository. `tools/` holds the scripts that filmed and timed the app; some of their on-screen prompts are in Chinese because I was the one being filmed.

## Your data

- The camera turns on only after you agree, and turns off when the session ends.
- The SDK reads your face on your computer. Blink Fog saves no picture, no video and no blink history.
- Presage's server checks the API key and counts camera minutes. The SDK's telemetry is switched off (`enableTelemetry: false`).
- **Forget my API key** deletes the stored key.

## Credit

The idea that an on-screen change can prompt a blink, and the suggestion to let it creep in from the edges and to clear it when no face is found, come from Crnovrsanin, Wang and Ma, *Stimulating a Blink* (CHI 2014, [doi:10.1145/2556288.2557129](https://doi.org/10.1145/2556288.2557129)). Built with [Electron](https://www.electronjs.org) and the SmartSpectra SDK, which has its own licence. Code here is MIT.
