# Desktop distribution notices

`npm run build:desktop-web` generates `src-tauri/gen/THIRD-PARTY.txt` from installed production npm packages and the Cargo dependency graph for the target platform. The desktop bundle includes it alongside `LICENSE.txt`, which covers Orca Board itself.

The following files supply notices missing from published package directories. Keep them in sync with the locked versions when updating dependencies.

| File | Upstream source |
| --- | --- |
| `alloc-stdlib.txt` | [Dropbox workspace license](https://github.com/dropbox/rust-alloc-no-stdlib/blob/0a81fd6928ea3b33c8cd484aa4575d50ffb98012/LICENSE) |
| `webview2-rs.txt` | [WebView2 Rust bindings](https://github.com/wravery/webview2-rs/blob/edc2caf886175ccaebe86078c9cfe1ae2a187328/LICENSE) and [macros](https://github.com/wravery/webview2-rs/blob/dffa41a8a46d3f5565eefbff2de57d38d399f158/LICENSE) |
| `WebView2-LICENSE.txt` and `WebView2-NOTICE.txt` | [Microsoft.Web.WebView2 1.0.3800.47](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47) for the static loader shipped by `webview2-com-sys` |
| `objc2.txt` | [objc2 license options](https://github.com/madsmtm/objc2/blob/d7d2fa23ceaa5e6096c923b081040e5d81b3b9df/LICENSE.md) and the MIT text from [objc 0.2.7](https://docs.rs/crate/objc/0.2.7/source/LICENSE.txt). We use the MIT option for the related crates. |
| `MPL-2.0.txt` | [Mozilla Public License 2.0](https://www.mozilla.org/en-US/MPL/2.0/), copied from [cssparser 0.38.0](https://docs.rs/crate/cssparser/0.38.0/source/LICENSE) for `selectors` |

The notices include direct downloads of the original MPL 2.0 sources. Each `.crate` is a gzip-compressed tar archive. Verify the archive against the corresponding package checksum in [Cargo.lock](../../src-tauri/Cargo.lock). If a dependency is patched, distribute its corresponding modified source and update these links before release.
