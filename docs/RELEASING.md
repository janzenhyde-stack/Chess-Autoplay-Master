# Making a release

1. Raise `version` in `package.json`, and `MARKETING_VERSION` in the Xcode project.
2. Add a `## <version>` section to `CHANGELOG.md`. It becomes the release notes.
3. Push to `main`.

GitHub then runs the tests, builds and tests the Windows installer and the iPhone app, and publishes the release if all of it passes. A version that is already out is left alone.

Without git, zip the project (without `.github`, `node_modules` and `dist`) as `source.zip` and upload it to `main` on the website. The *Unpack uploaded source* workflow does the rest.
