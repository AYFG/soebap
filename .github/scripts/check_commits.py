"""새 커밋에 공개하면 안 되는 것이 있는지 본다.

  python3 -I check_commits.py <이전 커밋> <새 커밋>   그 사이의 커밋을 검사한다
  python3 -I check_commits.py --all                   모든 브랜치의 커밋을 검사한다
  python3 -I check_commits.py --self-test             검사기가 제대로 찾는지 확인한다

로그도 공개되므로 찾은 값은 출력하지 않고 자리만 알려준다. 패턴의 [ ]는 이 파일이 스스로 걸리지 않게 한다.
"""
import re
import subprocess
import sys

NOREPLY = re.compile(r"[^@\s]+@users\.noreply\.github\.com|noreply@github\.com")

# 도구가 붙인 흔적. 앱이 Claude API와 MCP를 쓰는 이야기는 걸리지 않게 문구를 좁힌다.
TRACES = [
    ("공동 작성자 표시", re.compile(r"co-authored-b[y]\s*:", re.I)),
    ("도구가 만들었다는 표시", re.compile(r"generated wit[h] (\[|<|claude|codex|copilot|cursor|chatgpt|gemini)", re.I)),
    ("세션 링크", re.compile(r"(claude\.ai|chatgpt\.com)/(cod[e]|codex|share|chat)/\S|claude-sessio[n]:", re.I)),
]

FILES = re.compile(r"(^|/)(claude(\.local)?\.md|agents(\.override)?\.md|\.claude/.*)$", re.I)

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})\b")
EMAIL_ALLOWED = re.compile(r"(^|\.)(example\.(com|org|net)|example|test|invalid|localhost|users\.noreply\.github\.com)$", re.I)

IP = re.compile(r"(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\d.]*\d)")
# 안드로이드 에뮬레이터에서 PC를 가리키는, 누구에게나 같은 주소
IP_ALLOWED = {"10.0.2.2"}

TAILNET = re.compile(r"([a-z0-9-]+(?:\.[a-z0-9-]+)*)\.ts\.net\b", re.I)

API_KEY = re.compile(r"sk-ant-[A-Za-z0-9_-]{16,}")


def is_private(ip):
    a, b = int(ip[1]), int(ip[2])
    return ip[0] not in IP_ALLOWED and (
        a == 10 or (a == 172 and 16 <= b <= 31) or (a == 192 and b == 168) or (a == 100 and 64 <= b <= 127))


def problems(line):
    found = [name for name, pattern in TRACES if pattern.search(line)]
    if any(not EMAIL_ALLOWED.search(m[1]) for m in EMAIL.finditer(line)):
        found.append("이메일 주소")
    if any(is_private(m) for m in IP.finditer(line)):
        found.append("사설·CGNAT IP")
    if any("example" not in m[1].lower() for m in TAILNET.finditer(line)):
        found.append("Tailscale 주소")
    if API_KEY.search(line):
        found.append("Claude API 키")
    return found


def git(*args):
    return subprocess.run(["git", "-c", "core.quotePath=false", *args], check=True, capture_output=True).stdout.decode("utf-8", "replace")


def exists(commit):
    return subprocess.run(["git", "cat-file", "-e", commit + "^{commit}"], capture_output=True).returncode == 0


def new_commits(before, after):
    if set(before) != {"0"} and exists(before):
        return git("rev-list", after, "^" + before, "--").split()
    # 새 브랜치거나 이전 커밋을 찾을 수 없으면 main에 없는 커밋을 모두 본다.
    return git("rev-list", after, "^origin/main", "--").split()


def check(commit):
    author, committer, message = git("show", "-s", "--format=%ae%x00%ce%x00%B", commit).split("\0", 2)
    found = []
    for who, email in (("작성자", author), ("커미터", committer)):
        if not NOREPLY.fullmatch(email.strip()):
            found.append(f"{who} 이메일이 GitHub noreply 주소가 아님")
    for number, line in enumerate(message.splitlines(), 1):
        found += [f"커밋 메시지 {number}번째 줄: {name}" for name in problems(line)]

    # 병합은 병합하면서 손으로 고친 것만 본다. 나머지는 원래 커밋에서 검사한다.
    changed = git("show", "--format=", "--remerge-diff", "--diff-filter=d", "--name-only", commit).splitlines()
    found += [f"{path}: 올리지 않기로 한 파일" for path in changed if FILES.search(path)]

    path, number, header = "", 0, False
    for line in git("show", "--format=", "--remerge-diff", "-U0", "--no-color", "--no-ext-diff", commit).split("\n"):
        if line.startswith("diff --git "):
            header = True
        elif header and line.startswith("+++ "):
            path = line[4:].removeprefix("b/").rstrip("\t")
        elif hunk := re.match(r"@@ -\S+ \+(\d+)", line):
            number, header = int(hunk[1]), False
        elif not header and line.startswith("+"):
            found += [f"{path}:{number}: {name}" for name in problems(line[1:])]
            number += 1
    return found


def self_test():
    # 값은 모두 가상이고, 이 파일이 검사에 걸리지 않게 나눠 적는다.
    dot = "."
    bad = {
        "공동 작성자 표시": ["Co-Authored" + "-By: Someone"],
        "도구가 만들었다는 표시": ["Generated" + " with [Claude Code]"],
        "세션 링크": ["https://claude.ai" + "/code/session_x"],
        "이메일 주소": ["someone" + "@" + "mail.co.kr", "<a.b" + "@" + "corp.io>"],
        "사설·CGNAT IP": [dot.join(ip) for ip in (("192", "168", "0", "9"), ("10", "1", "2", "3"), ("172", "20", "0", "1"), ("100", "100", "1", "2"))],
        "Tailscale 주소": ["https://box.tail0" + ".ts" + ".net/mcp"],
        "Claude API 키": ["KEY=sk-ant" + "-" + "a1" * 12],
    }
    good = ["user@soebap.example", "me@example.com", "http://10.0.2.2:8080", "192.0.2.10", "203.0.113.7", "127.0.0.1",
            "100.63.0.1", "버전 10.11.0", "https://<기기>.<tailnet>.ts.net", "https://my-pi.example.ts.net", "sk-ant-...",
            "uses: actions/checkout@v7", "feat: Claude용 조회 도구 추가", "https://claude.com/docs/connectors", "Anthropic API로 전송",
            "https://claude.ai/api/mcp/auth_callback"]
    for name, lines in bad.items():
        for line in lines:
            assert problems(line) == [name], (name, problems(line))
    for line in good:
        assert not problems(line), (line, problems(line))
    for path in ("CLAUDE.md", "apps/mobile/AGENTS.md", ".claude/settings.json"):
        assert FILES.search(path), path
    for path in ("docs/claude-integration.md", "src/ClaudeAssistant.java", "docs/agents.html"):
        assert not FILES.search(path), path
    print("검사기가 정상입니다.")


def main(args):
    if args == ["--self-test"]:
        return self_test()
    commits = git("rev-list", "--all").split() if args == ["--all"] else new_commits(*args)
    roots = set(git("rev-list", "--max-parents=0", *commits, "--").split()) if commits else set()
    failed = 0
    for commit in reversed(commits):
        # 저장소를 만들 때 GitHub이 만든 첫 커밋은 검사 규칙보다 먼저 생겼다.
        if commit in roots:
            continue
        for problem in check(commit):
            print(f"{commit[:7]} {problem}")
            failed += 1
    print(f"커밋 {len(commits)}개를 검사했습니다. 문제 {failed}건")
    if failed:
        print("찾은 값은 로그에 남기지 않습니다. 이미 푸시한 비밀값은 지워도 남아 있으므로 바로 새것으로 바꾸세요.")
        sys.exit(1)


if __name__ == "__main__":
    main(sys.argv[1:])
