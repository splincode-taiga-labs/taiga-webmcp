"""Run the actual release workflow shell steps against a fake clock and GitHub CLI."""

import os
from pathlib import Path
import re
import subprocess
import tempfile
import textwrap
import unittest

ROOT = Path(__file__).resolve().parents[1]
PUBLISH = ROOT / ".github/workflows/publish.yml"
CLOCK = ROOT / ".github/workflows/release-clock.yml"


def step_script(path, name):
    lines = path.read_text().splitlines()
    start = lines.index(f"      - name: {name}")
    run = lines.index("        run: |", start)
    end = next(
        (i for i in range(run + 1, len(lines)) if lines[i] and not lines[i].startswith("          ")),
        len(lines),
    )
    return textwrap.dedent("\n".join(lines[run + 1 : end]))


class ReleaseWindowTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.log = self.directory / "calls"
        self.output = self.directory / "output"
        date = self.directory / "date"
        date.write_text(
            '#!/bin/bash\n'
            'if [[ "$1" == -d ]]; then exec /usr/bin/date "$@"; fi\n'
            'exec /usr/bin/date -d "$NOW" "$@"\n'
        )
        gh = self.directory / "gh"
        gh.write_text(
            '#!/bin/bash\n'
            'echo "$*" >> "$CALLS"\n'
            'if [[ "$1" == api && "$*" == *".published_at"* ]]; then echo "$PUBLISHED_AT"; exit 0; fi\n'
            'if [[ "$1" == api && "$*" == *"contents/.github/release-date"* ]]; then printf %s "$CLOCK_DATE" | base64; exit 0; fi\n'
            'if [[ "$1" == workflow && "$2" == run ]]; then exit 0; fi\n'
            'exit 42\n'
        )
        date.chmod(0o755)
        gh.chmod(0o755)

    def invoke(self, script, now, daily="true", event="workflow_dispatch", clock_date="2026-12-28",
               published_at="2026-12-24T03:00:00Z"):
        self.log.write_text("")
        self.output.write_text("")
        env = {
            **os.environ,
            "PATH": f"{self.directory}:{os.environ['PATH']}",
            "TZ": "Europe/Moscow",
            "NOW": now,
            "DAILY": daily,
            "GITHUB_EVENT_NAME": event,
            "GITHUB_REF": "refs/heads/main",
            "GITHUB_REPOSITORY": "synthetic/repo",
            "GITHUB_SHA": "synthetic",
            "GITHUB_OUTPUT": str(self.output),
            "MANUAL_TAG": "v1.2.3",
            "CLOCK_DATE": clock_date,
            "PUBLISHED_AT": published_at,
            "CALLS": str(self.log),
        }
        run = subprocess.run(
            ["bash", "-c", script], env=env, text=True, capture_output=True, check=False,
        )
        return run.returncode, self.log.read_text()

    def test_schedule_weekdays(self):
        self.assertEqual(
            re.findall(r"^    - cron: '([^']+)'$", PUBLISH.read_text(), re.M),
            ["0 3 * * 1-5", "37 3,6 * * 1-5"],
        )

    def test_automatic_weekend_and_before_window_do_not_query_github(self):
        script = step_script(PUBLISH, "Select and validate the candidate")
        for now in ["2026-12-25T21:00:00Z", "2026-12-26T03:00:00Z", "2026-12-27T03:00:00Z",
                    "2026-12-28T02:59:59Z"]:
            for event in ["schedule", "workflow_dispatch"]:
                with self.subTest(now=now, event=event):
                    self.assertEqual(self.invoke(script, now, event=event), (0, ""))

    def test_weekday_window_and_manual_weekend_reach_existing_selection(self):
        script = step_script(PUBLISH, "Select and validate the candidate")
        for now in ["2026-12-28T03:00:00Z", "2027-01-01T20:59:59Z"]:
            with self.subTest(now=now):
                result, calls = self.invoke(script, now)
                self.assertEqual(result, 42)
                self.assertIn(".tag_name", calls)
        result, calls = self.invoke(script, "2026-12-26T03:00:00Z", daily="false")
        self.assertEqual(result, 42)
        self.assertIn(".tag_name", calls)
        self.assertNotIn(".published_at", calls)

    def test_already_released_today_and_manual_tag(self):
        script = step_script(PUBLISH, "Select and validate the candidate")
        result, calls = self.invoke(script, "2026-12-28T03:00:00Z", published_at="2026-12-27T22:00:00Z")
        self.assertEqual(result, 0)
        self.assertNotIn(".tag_name", calls)
        self.assertEqual(self.invoke(script, "2026-12-26T03:00:00Z", event="release"), (0, ""))
        self.assertIn("automatic=false", self.output.read_text())

    def test_clock_dispatch_only_on_weekdays(self):
        script = step_script(CLOCK, "Dispatch the daily release on main only")
        for now in ["2026-12-25T21:00:00Z", "2026-12-26T03:00:00Z", "2026-12-27T03:00:00Z"]:
            with self.subTest(now=now):
                self.assertEqual(self.invoke(script, now), (0, ""))
        result, calls = self.invoke(script, "2026-12-28T02:59:59Z")
        self.assertEqual(result, 1)
        self.assertIn("contents/.github/release-date", calls)
        self.assertNotIn("workflow run", calls)
        result, calls = self.invoke(script, "2026-12-28T03:00:00Z")
        self.assertEqual(result, 0)
        self.assertIn("workflow run publish.yml", calls)
        result, calls = self.invoke(script, "2026-12-28T03:00:00Z", clock_date="2026-12-27")
        self.assertEqual(result, 1)
        self.assertNotIn("workflow run", calls)


if __name__ == "__main__":
    unittest.main()
