# Android release signing

- Application ID: `com.mehdi.bazidoostane`
- Release version: `2.2.0` (versionCode `5`)
- Keystore format: `PKCS12`
- Alias: `bazidoostane-release`
- Certificate SHA-256: `80:79:14:EE:7A:2F:A7:2E:23:CF:57:38:3D:F5:13:B9:FE:81:31:FC:9F:A9:5A:EB:56:E2:8F:B1:EB:14:52:6C`
- Key validity: 30 years from certificate issuance.

The release pipeline uses the repository Actions secrets `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`.
The private keystore is not committed to this repository. Only `assembleRelease`
is built; there is no debug APK workflow.

**Do not generate a replacement signing key for routine updates.** Every future
version must use the same keystore and must keep the application ID unchanged.
If the Actions secrets ever need to be restored, use the encrypted offline backup
`bazidoostane-signing-backup.zip.enc` and its separate backup passphrase. Keep
that backup offline and do not upload it to the repository or a public release.
