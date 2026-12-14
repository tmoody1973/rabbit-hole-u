from pathlib import Path

import devpost

FX = Path(__file__).parent / "fixtures"


def test_project_links():
    links = devpost.project_links((FX / "devpost_portfolio.html").read_text())
    assert links == ["https://devpost.com/software/supperclub-ai", "https://devpost.com/software/split-decision"]


def test_parse_project():
    p = devpost.parse_project((FX / "devpost_project.html").read_text(), "u")
    assert p["title"] == "Split Decision"
    assert p["happened_at"] == "2026-07-19T18:58:50Z"
    assert p["hackathon"] == "Global AI Hackathon Series with Qwen Cloud"
    assert p["winner"] is True
    assert p["prizes"] == ["Blog Post Award", "Top 10 Honorable Mention Projects"]
    assert p["built_with"] == ["alibaba-cloud", "python", "qwen", "react"]
    assert p["tagline"].startswith("Nine AI judges") and "Supreme Court" in p["text"]
