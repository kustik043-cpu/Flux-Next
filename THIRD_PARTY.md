# Third-party components

Flux Next builds on Flux, whose package metadata declares the MIT license. The Flux Next code is distributed under the [MIT license](LICENSE).

- [Electron](https://github.com/electron/electron) runs the desktop application. The Windows package includes LICENSE.electron.txt and LICENSES.chromium.html alongside the program.
- [electron-builder](https://github.com/electron-userland/electron-builder) builds the Windows packages. Development dependencies and versions are recorded in package-lock.json.
- [sing-box v1.14.6](https://github.com/SagerNet/sing-box/releases/tag/v1.14.6) is a separate executable maintained by SagerNet. It is not included in this repository or the Flux Next builds. On request Flux Next downloads the official Windows x64 archive from GitHub and checks SHA-256 before extracting the executable. See the [source](https://github.com/SagerNet/sing-box/tree/v1.14.6) and [upstream license](https://github.com/SagerNet/sing-box/blob/v1.14.6/LICENSE).
- The five city backgrounds are AI-generated illustrations for Flux Next. The demo screenshots use synthetic profiles.

Flux Next is an independent client. The upstream projects do not sponsor or endorse it.
