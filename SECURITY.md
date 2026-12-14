# Security and privacy

Orca Board reads workspace and conversation metadata through your installed Orca CLI. Titles, paths, run details and saved history can reveal private work.

- Keep the browser server on loopback. Do not expose it through a tunnel, reverse proxy or port forward.
- Keep the board database and any SQLite sidecar files private. Desktop storage locations are listed in the [installation guide](INSTALL.en.txt).
- Use synthetic data for bug reports. Remove account names, private URLs, filesystem paths, conversations and credentials from screenshots, logs and reproduction steps.
- Check the source and SHA-256 digest of downloads. The Windows installer is unsigned. The macOS application is ad hoc signed and has not been notarized.

## Reporting a vulnerability

Use [Report a vulnerability](https://github.com/KANGHOKYUN/orca-board-community/security/advisories/new) when available. If the private reporting form is unavailable, ask the maintainer for a private contact channel without sharing any details in public. Never send credentials or a real database.

Include the affected version, OS, installation method, impact and the smallest reproduction using invented data. Test against the most recent release if possible.

## 개인정보와 보안 제보

Orca Board는 설치된 Orca CLI에서 작업 정보를 읽습니다. 대화 제목, 작업 경로, 실행 기록에 비공개 정보가 포함될 수 있습니다. 로컬 서버에 터널이나 포트 전달을 연결하지 마세요. [설치 안내](INSTALL.ko.txt)에 나온 데이터 폴더와 SQLite 파일은 비공개로 보관해 주세요.

취약점은 [비공개 신고 양식](https://github.com/KANGHOKYUN/orca-board-community/security/advisories/new)을 이용해 주세요. 양식이 열리지 않으면 세부 내용을 공개하지 말고 관리자에게 비공개 연락 방법만 요청해 주세요. 버전, 운영체제, 설치 방법, 영향 범위와 가상 데이터로 재현하는 절차를 적어 주세요. 인증 정보나 실제 DB는 보내지 마세요.
