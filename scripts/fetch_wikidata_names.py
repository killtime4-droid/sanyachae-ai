#!/usr/bin/env python3
"""
Wikidata(CC0)에서 우리 DB 학명에 해당하는 한글명·한글 별칭·영문 일반명을 받아 CSV로 저장합니다.

  python scripts/fetch_wikidata_names.py            # public/plants_db.json 의 학명으로 조회
  python scripts/fetch_wikidata_names.py --out raw/wikidata_taxon_names.csv

- 무료·무키 공개 SPARQL 엔드포인트(query.wikidata.org)를 사용합니다. 보내는 정보는 학명뿐입니다.
- 결과 CSV는 plants_sources.json 에 enrichOnly 원본으로 넣어, 이미 있는 종에 영문명·별칭만 덧붙입니다.
  (위키데이터에는 식용·독성 판정을 받지 않습니다.)
- 이미 받은 학명은 다시 조회하지 않으므로 중간에 끊겨도 다시 실행하면 이어서 받습니다.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENDPOINT = "https://query.wikidata.org/sparql"
USER_AGENT = "plants-db-builder/1.0 (offline field-guide data; python-urllib)"
FIELDS = ["학명", "국명", "이명", "영명", "wikidata"]

QUERY = """
SELECT ?sci ?t ?ko
  (GROUP_CONCAT(DISTINCT ?alt; SEPARATOR="; ") AS ?alts)
  (GROUP_CONCAT(DISTINCT ?en; SEPARATOR="; ") AS ?ens)
WHERE {
  VALUES ?sci { %s }
  ?t wdt:P225 ?sci .
  OPTIONAL { ?t rdfs:label ?ko FILTER(LANG(?ko) = "ko") }
  OPTIONAL { { ?t skos:altLabel ?alt } UNION { ?t wdt:P1843 ?alt } FILTER(LANG(?alt) = "ko") }
  OPTIONAL { ?t wdt:P1843 ?en FILTER(LANG(?en) = "en") }
}
GROUP BY ?sci ?t ?ko
"""


def run_query(names: list[str], retries: int = 4) -> list[dict]:
    values = " ".join(json.dumps(n, ensure_ascii=False) for n in names)
    body = urllib.parse.urlencode({"query": QUERY % values}).encode()
    req = urllib.request.Request(
        ENDPOINT,
        data=body,
        headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded"},
    )
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=120) as res:
                return json.load(res)["results"]["bindings"]
        except Exception as exc:  # 429/503/timeout: 잠시 쉬었다 재시도
            wait = 10 * (attempt + 1)
            print(f"  재시도 {attempt + 1}/{retries} ({exc}) — {wait}초 대기", file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError("Wikidata 조회 실패")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=str(ROOT / "public" / "plants_db.json"))
    ap.add_argument("--out", default=str(ROOT / "raw" / "wikidata_taxon_names.csv"))
    ap.add_argument("--batch", type=int, default=150)
    args = ap.parse_args()

    db = json.load(open(args.db, encoding="utf-8"))
    names: list[str] = []
    for e in db["entries"]:
        for n in [e.get("scientificName")] + [a for a in e.get("aliases") or [] if a[:1].isascii() and a[:1].isupper()]:
            if n and " " in n and n not in names:
                names.append(n)

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    done: set[str] = set()
    rows: list[dict] = []
    if out.exists():
        rows = list(csv.DictReader(open(out, encoding="utf-8")))
        done = {r["학명"] for r in rows}
    done_queried = out.with_suffix(".queried.txt")
    if done_queried.exists():
        done |= set(done_queried.read_text(encoding="utf-8").splitlines())
    todo = [n for n in names if n not in done]
    print(f"학명 {len(names):,}개 중 조회할 것 {len(todo):,}개")

    for i in range(0, len(todo), args.batch):
        chunk = todo[i : i + args.batch]
        for b in run_query(chunk):
            ko = b.get("ko", {}).get("value", "")
            alts = b.get("alts", {}).get("value", "")
            ens = b.get("ens", {}).get("value", "")
            if not (ko or alts or ens):
                continue
            rows.append({
                "학명": b["sci"]["value"],
                "국명": ko,
                "이명": "; ".join(a for a in alts.split("; ") if a and a != ko),
                "영명": ens.split("; ")[0] if ens else "",
                "wikidata": b["t"]["value"].rsplit("/", 1)[-1],
            })
        with open(out, "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=FIELDS)
            w.writeheader()
            w.writerows(rows)
        with open(done_queried, "a", encoding="utf-8") as f:
            f.write("\n".join(chunk) + "\n")
        print(f"  {min(i + args.batch, len(todo)):,}/{len(todo):,} 조회, 누적 {len(rows):,}건")
        time.sleep(1.5)  # 공개 엔드포인트 부하 배려

    print(f"완료: {out} ({len(rows):,}건)")
    write_safe(rows, db, out.with_name(out.stem + ".safe.csv"))


def write_safe(rows: list[dict], db: dict, path: Path) -> None:
    """위키데이터 한글명은 느슨하게 붙은 경우가 많아(예: 굽은외대버섯 → '외대버섯'),
    다른 종의 표준 국명과 같거나 한글이 아닌 이름은 별칭에서 뺀 안전본을 만듭니다."""
    import re

    sci_to_name: dict[str, str] = {}
    for e in db["entries"]:
        for n in [e.get("scientificName")] + (e.get("aliases") or []):
            if n:
                sci_to_name.setdefault(n, e.get("nameKo", ""))
    primary = {re.sub(r"\s+", "", e.get("nameKo", "")) for e in db["entries"]}
    kept = dropped = 0
    out_rows = []
    for r in rows:
        own = re.sub(r"\s+", "", sci_to_name.get(r["학명"], ""))
        names = [r["국명"]] + [a for a in r["이명"].split("; ") if a]
        safe = []
        for n in names:
            k = re.sub(r"\s+", "", n)
            if not re.fullmatch(r"[가-힣]+", k) or k == own:
                continue
            if k in primary:
                dropped += 1
                continue
            safe.append(n)
        kept += len(safe)
        if safe or r["영명"]:
            # 국명 칸은 비워 둠: 원래 종의 국명을 바꾸지 않고 별칭으로만 덧붙임
            out_rows.append({"학명": r["학명"], "국명": "", "이명": "; ".join(dict.fromkeys(safe)), "영명": r["영명"], "wikidata": r["wikidata"]})
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(out_rows)
    print(f"안전본: {path} ({len(out_rows):,}건, 별칭 {kept:,}개 채택 · 다른 종 국명과 겹친 {dropped:,}개 제외)")


if __name__ == "__main__":
    main()
