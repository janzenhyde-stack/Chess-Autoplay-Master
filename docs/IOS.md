# iPhone and iPad

The `.ipa` in each release is **not signed**. Apple only lets signed apps run, so you sign it with your own Apple Account. The apps below do that for you.

## Install the IPA

1. Set up a sideloading app: [SideStore](https://sidestore.io) or [AltStore](https://altstore.io). Both need a computer once, for the first setup.
2. Download `Chess-Autoplay-Master-….ipa` from the [latest release](../../../releases/latest) on your iPhone.
3. Open it with the sideloading app and install it.

With a free Apple Account, the app has to be refreshed every 7 days. The sideloading app can do that.

## Build it with Xcode

Needs a Mac with Xcode.

```bash
npm install
npm run ios:sync
open ios/App/App.xcodeproj
```

Choose your team under *Signing & Capabilities*, connect your iPhone, and press Run.

To make a signed `.ipa`, use *Product > Archive*, then *Distribute App*. To make the unsigned one, run the commands from the "Build the IPA" step in [build.yml](../.github/workflows/build.yml).

## Good to know

- iOS pauses apps in the background. Play For Me stops while you are in another app and continues when you come back.
- The app can't see or control other apps, and doesn't try to.
- To move settings and games to or from Windows, use *Settings > iPhone and Windows*.
