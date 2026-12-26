#!/usr/bin/env python3
"""
기기 내 판별 모델 1단계: 학습 사진 수집 (GBIF, CC0·CC-BY만)

  # 1) 목록만 만들기 (사진은 받지 않음): 사진 주소·라이선스·저작자 기록
  python -I scripts/model/collect_photos.py manifest

  # 2) 목록에 있는 사진 받기 (용량이 크니 확인 후 실행)
  python -I scripts/model/collect_photos.py download

입력:  scripts/model/species_phase1.csv  (국명, 학명, gbif_taxon_keys …)
출력:  raw/model_photos/manifest.csv      사진 1장 = 1행 (주소, 라이선스, 저작자, 학습/검증/시험 구분)
       raw/model_photos/attribution.csv   CC-BY 저작자 표시용
       raw/model_photos/images/<국명>/…   (download 단계)
       scripts/model/photo_report_phase1.csv  종별 사진 수 보고서 (저장소에 올림)

원칙
- 사진 파일 자체의 라이선스가 CC0 또는 CC-BY일 때만 쓴다. CC-BY-NC 등은 버린다.
  (iNaturalist는 관찰 기록과 사진의 라이선스가 따로라서, 관찰 기록 라이선스가 아니라 사진 라이선스로 거른다.)
- 현장 관찰 사진(HUMAN_OBSERVATION)만 쓴다. 압착 표본(식물표본관) 사진은 현장 모습과 달라 뺀다.
- 한 관찰 기록에서 최대 2장 (같은 개체 사진이 쏠리지 않게).
- 동아시아(한국·일본·중국·러시아·북한) 사진을 먼저 채우고, 모자라면 다른 지역으로 채운다.
- 학습/검증/시험 구분은 관찰 기록 번호로 정해, 같은 관찰의 사진이 서로 다른 세트에 섞이지 않게 한다.
- iNaturalist 사진은 'medium'(긴 변 약 500px) 크기로 받는다. 224px 학습에 충분하고 용량이 작다.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPECIES_CSV = ROOT / "scripts" / "model" / "species_phase1.csv"
OUT_DIR = ROOT / "raw" / "model_photos"
REPORT_CSV = ROOT / "scripts" / "model" / "photo_report_phase1.csv"

API = "https://api.gbif.org/v1/occurrence/search"
USER_AGENT = "sanyachae-model-photo-collector/1.0"
EAST_ASIA = ["KR", "JP", "CN", "RU", "KP"]
MAX_PER_SPECIES = 500
MAX_PER_OCCURRENCE = 2
PAGE = 300
MAX_OFFSET = 99_000  # GBIF search paging limit

MANIFEST_FIELDS = [
    "국명", "학명", "split", "gbif_id", "dataset", "country", "event_date",
    "image_url", "media_license", "creator", "rights_holder", "references", "file",
]


def http_json(url: str, retries: int = 4) -> dict:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(2 * (attempt + 1))
    return {}


def media_license_ok(lic: str) -> bool:
    """Media licence must be CC0 / public domain or CC BY (no NC / ND / SA)."""
    l = (lic or "").lower()
    if not l:
        return False
    if "publicdomain/zero" in l or "cc0" in l:
        return True
    if "/licenses/by/" in l and "-nc" not in l and "-nd" not in l and "-sa" not in l:
        return True
    return False


def short_license(lic: str) -> str:
    l = (lic or "").lower()
    return "CC0" if ("zero" in l or "cc0" in l) else "CC-BY"


def smaller_url(url: str) -> str:
    # iNaturalist: .../photos/<id>/original.jpg -> medium.jpg
    if "inaturalist" in url and "/original." in url:
        return url.replace("/original.", "/medium.")
    return url


def split_for(gbif_id: str) -> str:
    h = int(hashlib.sha1(gbif_id.encode()).hexdigest(), 16) % 100
    return "train" if h < 80 else ("val" if h < 90 else "test")


def collect_species(row: dict) -> list[dict]:
    keys = [k for k in (row.get("gbif_taxon_keys") or "").split(";") if k]
    picked: list[dict] = []
    seen_urls: set[str] = set()
    for countries in (EAST_ASIA, None):
        for key in keys:
            offset = 0
            while len(picked) < MAX_PER_SPECIES and offset <= MAX_OFFSET:
                params = [("taxonKey", key), ("mediaType", "StillImage"), ("basisOfRecord", "HUMAN_OBSERVATION"),
                          ("limit", PAGE), ("offset", offset)]
                if countries:
                    params += [("country", c) for c in countries]
                data = http_json(API + "?" + urllib.parse.urlencode(params))
                results = data.get("results", [])
                for occ in results:
                    if countries is None and occ.get("countryCode") in EAST_ASIA:
                        continue  # already covered in the East Asia pass
                    gid = str(occ.get("gbifID") or occ.get("key"))
                    taken = 0
                    for m in occ.get("media") or []:
                        if taken >= MAX_PER_OCCURRENCE or len(picked) >= MAX_PER_SPECIES:
                            break
                        url = m.get("identifier") or ""
                        if m.get("type") != "StillImage" or not url.startswith("http"):
                            continue
                        if not media_license_ok(m.get("license", "")):
                            continue
                        url = smaller_url(url)
                        if url in seen_urls:
                            continue
                        seen_urls.add(url)
                        taken += 1
                        picked.append({
                            "국명": row["국명"],
                            "학명": row["학명"],
                            "split": split_for(gid),
                            "gbif_id": gid,
                            "dataset": occ.get("datasetName") or occ.get("datasetKey") or "",
                            "country": occ.get("countryCode") or "",
                            "event_date": (occ.get("eventDate") or "")[:10],
                            "image_url": url,
                            "media_license": short_license(m.get("license", "")),
                            "creator": m.get("creator") or "",
                            "rights_holder": m.get("rightsHolder") or "",
                            "references": m.get("references") or "",
                            "file": "",
                        })
                if data.get("endOfRecords", True) or not results:
                    break
                offset += PAGE
            if len(picked) >= MAX_PER_SPECIES:
                break
        if len(picked) >= MAX_PER_SPECIES:
            break
    return picked


def cmd_manifest(only: list[str] | None) -> None:
    species = list(csv.DictReader(SPECIES_CSV.open(encoding="utf-8")))
    if only:
        species = [s for s in species if s["국명"] in only]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rows: list[dict] = []
    report = []
    for i, sp in enumerate(species, 1):
        got = collect_species(sp)
        rows += got
        ea = sum(1 for r in got if r["country"] in EAST_ASIA)
        kr = sum(1 for r in got if r["country"] == "KR")
        splits = {s: sum(1 for r in got if r["split"] == s) for s in ("train", "val", "test")}
        report.append({
            "국명": sp["국명"], "학명": sp["학명"], "그룹": sp.get("그룹", ""),
            "수집": len(got), "동아시아": ea, "한국": kr,
            "train": splits["train"], "val": splits["val"], "test": splits["test"],
            "판정": "충분" if len(got) >= 100 else "부족",
        })
        print(f"[{i}/{len(species)}] {sp['국명']}: {len(got)}장 (동아시아 {ea}, 한국 {kr})", flush=True)

    with (OUT_DIR / "manifest.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=MANIFEST_FIELDS)
        w.writeheader()
        w.writerows(rows)
    with (OUT_DIR / "attribution.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["국명", "저작자", "권리자", "라이선스", "원본", "GBIF"])
        for r in rows:
            w.writerow([r["국명"], r["creator"], r["rights_holder"], r["media_license"], r["references"],
                        f"https://www.gbif.org/occurrence/{r['gbif_id']}"])
    if not only:
        with REPORT_CSV.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(report[0].keys()))
            w.writeheader()
            w.writerows(report)
    enough = sum(1 for r in report if r["판정"] == "충분")
    print(f"\n완료: {len(rows)}장, 100장 이상 {enough}/{len(report)}종 ({enough * 100 // max(1, len(report))}%)")


def cmd_download(limit: int | None) -> None:
    manifest = OUT_DIR / "manifest.csv"
    rows = list(csv.DictReader(manifest.open(encoding="utf-8")))
    done = failed = skipped = 0
    for r in rows:
        if limit is not None and done >= limit:
            break
        folder = OUT_DIR / "images" / r["국명"]
        folder.mkdir(parents=True, exist_ok=True)
        ext = ".jpg" if ".jpg" in r["image_url"].lower() or ".jpeg" in r["image_url"].lower() else ".img"
        name = hashlib.sha1(r["image_url"].encode()).hexdigest()[:16] + ext
        path = folder / name
        r["file"] = str(path.relative_to(OUT_DIR)).replace("\\", "/")
        if path.exists() and path.stat().st_size > 0:
            skipped += 1
            continue
        try:
            req = urllib.request.Request(r["image_url"], headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=40) as resp:
                ctype = resp.headers.get("Content-Type", "")
                data = resp.read()
            if not ctype.startswith("image/") or len(data) < 1000:
                failed += 1
                r["file"] = ""
                continue
            path.write_bytes(data)
            done += 1
            if done % 200 == 0:
                print(f"  {done}장 받음…", flush=True)
            time.sleep(0.05)
        except Exception:
            failed += 1
            r["file"] = ""
    with manifest.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=MANIFEST_FIELDS)
        w.writeheader()
        w.writerows(rows)
    print(f"완료: 새로 받음 {done}, 이미 있음 {skipped}, 실패 {failed}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("manifest", help="사진 목록·라이선스 기록만 만들기 (사진은 받지 않음)")
    m.add_argument("--only", nargs="*", help="일부 국명만 (시험용, 보고서는 쓰지 않음)")
    d = sub.add_parser("download", help="manifest.csv의 사진 받기")
    d.add_argument("--limit", type=int, help="이번에 받을 최대 장 수 (시험용)")
    args = ap.parse_args()
    if args.cmd == "manifest":
        cmd_manifest(args.only)
    else:
        cmd_download(args.limit)


if __name__ == "__main__":
    sys.exit(main())
