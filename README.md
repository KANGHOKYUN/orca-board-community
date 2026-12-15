# Orca Board

[English](README.md) · [한국어](README.ko.md) · [Downloads](https://github.com/KANGHOKYUN/orca-board-community/releases)

Follow Orca workspaces, chats and workers on one local dashboard. Select a workspace on the map to see its runs, worktrees and active workers, or open Studio for a row-by-row view. The board reads activity through the Orca CLI. It does not start tasks or send messages.

Orca Board is an independent companion app. It is not affiliated with or endorsed by Stably AI. Install [Orca](https://orca.dev/) separately.

| Ocean | Space | World tree |
| --- | --- | --- |
| ![Ocean theme preview](src/overview/skins/previews/sea.webp) | ![Space theme preview](src/overview/skins/previews/space.webp) | ![World tree theme preview](src/overview/skins/previews/tree.webp) |

## Get started

1. Start Orca on this computer.
2. Download the installer for your platform and `SHA256.txt` from the [same release](https://github.com/KANGHOKYUN/orca-board-community/releases). Verify the source and checksum before installing.
3. Follow the platform instructions below. If the board cannot find Orca, select the Orca installation folder on the connection screen.
4. Use the language button on the connection screen or toolbar to switch between English and Korean.

| Platform | Installation | Signing |
| --- | --- | --- |
| Windows x64 | Run the setup executable. Launch Orca Board from the Start menu. | Unsigned |
| macOS on Apple Silicon or Intel | Open the Universal DMG. Drag Orca Board into Applications and launch it there. | Ad hoc signed, without Apple notarization |

See the [installation guide](INSTALL.en.txt) for connection help and local history locations. Conversation titles and task details can be sensitive. Keep the database and screenshots private. [Security and reporting](SECURITY.md)

## Explore activity

- Switch between the current and archived workspaces. Filter by activity or press `/` to search for a workspace, conversation, run, worktree or worker.
- Hover over a map item for a preview. Select it to expand its work structure. Select a running item to locate it on the map. Press Escape to go back.
- Open Overview settings to change the map theme and motion. Replay recorded activity to see how work changed over time.
- Select **Studio** in the header (or open [Studio](http://orch.localhost:8765/studio) in the browser) for a list with each workspace and its work aligned on the same row.

## Build from source

Use Node.js 22.13 or newer, stable Rust and the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/). Run all commands from the repository root.

### Windows desktop

```powershell
npm.cmd ci
npm.cmd run desktop:test
npm.cmd run desktop:windows
```

The NSIS installer is written to `src-tauri/target/release/bundle/nsis/`.

### macOS desktop

```sh
npm ci
rustup target add aarch64-apple-darwin x86_64-apple-darwin
APPLE_SIGNING_IDENTITY=- npm run desktop:mac
```

The universal disk image is written to `src-tauri/target/universal-apple-darwin/release/bundle/dmg/`. The [macOS workflow](.github/workflows/macos.yml) mounts the image and checks both architectures, the bundle version, signature and bundled notices.

### Local web server

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd test
npm.cmd run build
.\server\target\release\orca-board.exe --port 8765 --dist .\dist
```

Open [Overview](http://orch.localhost:8765/overview). Pass `--orca` with the path to the Orca CLI if it is installed outside the default Windows location. Restart the server after rebuilding. Keep the server local and do not forward its port. On Windows the default history file is `%LOCALAPPDATA%\OrcaBoard\studio.sqlite`.

## License

Orca Board is available under the [MIT license](LICENSE). Third-party components retain their own terms. Desktop packages include `THIRD-PARTY.txt` with notices and links to the corresponding MPL 2.0 sources. See [how notices are collected](scripts/licenses/README.md).
