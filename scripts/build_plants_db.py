#!/usr/bin/env python3
"""
산야채 AI — 공공·오픈소스 식물 데이터 → public/plants_db.json 변환기 (무API, 1회 실행)

지원 원본
  - 공공데이터포털(data.go.kr): 국가표준식물목록, 약용식물·산나물 도감, 독성식물 정보 (CSV / XLSX)
  - 국립공원공단 생물종 목록·학명 이명 기준정보·지정분류(보호·위해종), 산림청 약용식물 생태정보
  - 국가생물종지식정보시스템(nature.go.kr), 국가자연사연구정보시스템(naris.science.go.kr) 내려받기 파일
  - GBIF 내려받기(CSV / Darwin Core Archive 의 occurrence.txt·taxon.txt 등 탭 구분 파일)
  - World Flora Online(WFO) classification.csv (학명·동의어)

사용 예
  # 1) 설정 파일 방식 (권장) — scripts/plants_sources.example.json 을 복사해 경로만 바꿔 쓰세요
  python scripts/build_plants_db.py --config scripts/plants_sources.json

  # 2) 빠른 방식 — 파일을 바로 지정 (파일명::안전등급::분류 형식으로 기본값 지정 가능)
  python scripts/build_plants_db.py data/국가표준식물목록.csv "data/독성식물.xlsx::TOXIC::독초"

출력
  public/plants_db.json  (앱이 첫 실행 시 IndexedDB 로 옮겨 오프라인 검색에 사용)

안전 원칙
  - 원본에 식용/독성 정보가 명확히 있을 때만 EDIBLE / TOXIC 으로 표시합니다.
  - 자유 서술(특징·효능)은 기본적으로 위험 신호만 읽습니다(riskOnly). 식용 판정은 하지 않습니다.
  - 정보가 없거나 애매하면 safetyLevel 을 비워 둡니다(앱에서는 '주의'로 보수적으로 표시).
  - 같은 종이 여러 원본에 있으면 가장 위험한 등급(TOXIC > CAUTION > EDIBLE)을 채택합니다.
"""

from __future__ import annotations

import argparse
import csv
import datetime as _dt
import hashlib
import io
import json
import re
import sys
import zipfile
from pathlib import Path
from typing import Iterable, Iterator

SCHEMA_VERSION = 1
PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT = PROJECT_ROOT / "public" / "plants_db.json"

# ---------------------------------------------------------------------------
# 컬럼 이름 별칭 (원본마다 헤더가 달라서 정규화 후 매칭)
# ---------------------------------------------------------------------------
COLUMN_ALIASES: dict[str, list[str]] = {
    "nameKo": ["국명", "국가표준국명", "추천명", "한글명", "식물명", "국문명", "종명(국명)", "korean name", "namekr", "vernacularname_ko",
               "국명기준", "표준국명", "분포식물국명", "약용식물종명", "기준분류명"],
    "nameEn": ["영명", "영문명", "영어명", "english name", "nameen", "vernacularname", "vernacular name"],
    "scientificName": ["학명", "국가표준학명", "scientificname", "scientific name", "acceptedscientificname", "species", "종학명",
                       "표준학명", "분포식물학명", "식물종학명", "기준학명"],
    "acceptedName": ["acceptedscientificname", "acceptednameusage", "정명", "정명학명", "accepted name"],
    "taxonomicStatus": ["taxonomicstatus", "taxonomic status", "학명상태", "명칭상태"],
    "family": ["과명", "과", "family", "과학명", "familyname"],
    "familyKo": ["과국명", "과명(국명)", "과 국명", "식물과명"],
    "genus": ["속명", "속", "genus"],
    "kingdom": ["계", "kingdom", "계명", "분류명", "분류군명"],
    "aliases": ["이명", "다른이름", "별칭", "향명", "synonym", "synonyms", "이명(국명)", "지방명", "원천국명"],
    "category": ["분류", "구분", "용도구분", "카테고리", "category", "자원구분", "식물구분"],
    "edibility": ["식용여부", "식용", "식용가능여부", "식용성", "edible", "edibility"],
    "toxicity": ["독성", "독성여부", "독성정보", "유독성", "독성성분", "toxicity", "toxic"],
    "usage": ["용도", "이용", "이용부위", "활용", "usage", "use"],
    "summaryKo": ["효능", "약효", "효능효과", "설명", "개요", "특성", "summary", "description", "약용식물효과설명"],
    "herbName": ["약재명", "약용식물약재명"],
    "designation": ["생물자원상세구분명", "법정지정구분", "지정구분"],
    "province": ["시도명", "시도"],
    "featuresKo": ["특징", "형태", "형태특징", "형태적특징", "식별특징", "구별점", "features", "morphology", "삭물생태설명", "식물생태설명"],
    "seasonKo": ["채취시기", "채취 시기", "개화기", "개화시기", "수확시기", "season", "flowering"],
    "habitatKo": ["자생지", "서식지", "분포", "생육지", "분포지", "habitat", "distribution", "약용식물분포설명"],
    "lookalikeKo": ["유사독초", "유사종", "혼동종", "오인종", "lookalike", "look-alike"],
}

SAFETY_RANK = {None: 0, "EDIBLE": 1, "CAUTION": 2, "TOXIC": 3}
VALID_SAFETY = {"EDIBLE", "CAUTION", "TOXIC"}
VALID_CATEGORIES = {"산나물", "약초", "버섯", "독초", "독버섯", "식물", "꽃", "나무", "열매나무", "덩굴식물", "풀"}
# 분류 컬럼에 그대로 쓸 수 있는 산림 식물 분류 (들꽃·나무 등은 식용 판정과 무관한 순수 분류)
PLAIN_CATEGORIES = {"꽃": "꽃", "들꽃": "꽃", "야생화": "꽃", "나무": "나무", "수목": "나무", "열매나무": "열매나무", "과실수": "열매나무", "견과나무": "열매나무", "덩굴식물": "덩굴식물", "덩굴": "덩굴식물", "풀": "풀", "초본": "풀"}

NEGATIVE_TOXIC = re.compile(r"(무독|독성\s*(없|무)|비독성|non[- ]?toxic|not\s+toxic)", re.I)
NEGATIVE_EDIBLE = re.compile(r"(식용\s*(불가|금지|안|x|못)|먹으면\s*안|inedible|not\s+edible)", re.I)
POSITIVE_EDIBLE = re.compile(r"(식용|나물|edible|^\s*(y|yes|o|예|가능|1|true)\s*$)", re.I)
CAUTION_HINT = re.compile(r"(주의|소량|데쳐|우려|독성\s*약|조건부|caution|moderat)", re.I)


def norm_header(text: str) -> str:
    return re.sub(r"[\s_\-()\[\]./]+", "", str(text or "").strip().lower())


def clean(value) -> str:
    if value is None:
        return ""
    text = str(value).replace("\u00a0", " ").strip()
    if text.lower() in {"nan", "none", "null", "-", "—", "n/a"}:
        return ""
    # 원본에서 깨진 한자·기호가 'ㅁ' 으로 저장된 경우 정리: "30ㅁ40cm" -> "30~40cm", "동랑탕(東ㅁㅁ)" -> "동랑탕"
    text = re.sub(r"(?<=\d)\s*ㅁ\s*(?=\d)", "~", text)
    text = re.sub(r"\([^()]*ㅁ[^()]*\)", "", text)
    return re.sub(r"\s+", " ", text).strip()


# ---------------------------------------------------------------------------
# 학명 정규화 — 저자명 제거 후 '속 종 [subsp./var./f. 아종]' 만 남김
# ---------------------------------------------------------------------------
AUTHOR_PARTICLES = {"ex", "et", "de", "van", "von", "der", "den", "in", "du", "la", "le", "da", "di", "del", "non", "nom", "sensu", "auct", "emend"}
RANK_MARKERS = {"subsp.": "subsp.", "ssp.": "subsp.", "var.": "var.", "f.": "f.", "forma": "f.", "subsp": "subsp.", "var": "var."}


def canonical_scientific_name(raw: str) -> str:
    text = clean(raw)
    if not text:
        return ""
    text = re.sub(r"(?<=\s)[×x]\s+(?=[a-z])", "× ", text)  # 잡종 기호 유지 (단독 x 만; Carex·Salix 의 x 는 제외)
    tokens = text.replace(",", " ").split()
    if not tokens or not re.match(r"^[A-Z×][a-zA-Z\-]+$", tokens[0]):
        return ""
    out = [tokens[0].capitalize() if tokens[0] != "×" else "×"]
    i = 1
    if out[0] == "×" and len(tokens) > 1:
        out.append(tokens[1].capitalize())
        i = 2
    # 종소명
    while i < len(tokens):
        tok = tokens[i]
        if tok == "×":
            out.append("×")
            i += 1
            continue
        if re.match(r"^[a-z][a-z\-]+$", tok):
            out.append(tok)
            i += 1
            # 하이픈이 공백으로 깨진 종소명 복원: "Podostroma cornu damae" -> "cornu-damae"
            if (
                i < len(tokens)
                and re.match(r"^[a-z]{3,}$", tokens[i])
                and tokens[i] not in AUTHOR_PARTICLES
                and tokens[i].lower() not in RANK_MARKERS
            ):
                out[-1] = f"{out[-1]}-{tokens[i]}"
                i += 1
        break
    # 아종/변종/품종
    while i < len(tokens) - 1:
        marker = RANK_MARKERS.get(tokens[i].lower())
        if marker and re.match(r"^[a-z][a-z\-]+$", tokens[i + 1]):
            out.extend([marker, tokens[i + 1]])
            i += 2
        else:
            i += 1
    return " ".join(out)


def sci_key(raw: str) -> str:
    return canonical_scientific_name(raw).lower()


# ---------------------------------------------------------------------------
# 파일 읽기 (CSV 인코딩 자동 감지 / TSV / XLSX / DwC-A zip)
# ---------------------------------------------------------------------------
def decode_bytes(data: bytes) -> str:
    for enc in ("utf-8-sig", "cp949", "euc-kr", "utf-16"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def rows_from_text(text: str) -> Iterator[dict]:
    sample = text[:8192]
    delimiter = "\t" if sample.count("\t") > sample.count(",") else ","
    reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    for row in reader:
        yield {k: v for k, v in row.items() if k is not None}


def rows_from_xlsx(path: Path) -> Iterator[dict]:
    try:
        import openpyxl  # type: ignore
    except ImportError:
        sys.exit("XLSX 파일을 읽으려면 openpyxl 이 필요합니다:  pip install openpyxl")
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    for ws in wb.worksheets:
        header: list[str] | None = None
        for values in ws.iter_rows(values_only=True):
            cells = [clean(v) for v in values]
            if header is None:
                # 제목행·빈 행을 건너뛰고, 아는 컬럼이 2개 이상 있는 첫 행을 헤더로 사용
                if sum(1 for c in cells if resolve_field(c)) >= 2:
                    header = cells
                continue
            if not any(cells):
                continue
            yield {header[i]: cells[i] for i in range(min(len(header), len(cells))) if header[i]}
    wb.close()


def iter_rows(path: Path) -> Iterator[dict]:
    suffix = path.suffix.lower()
    if suffix in {".xlsx", ".xlsm"}:
        yield from rows_from_xlsx(path)
    elif suffix == ".xls":
        sys.exit(f"{path.name}: 구형 .xls 는 지원하지 않습니다. 엑셀에서 .xlsx 또는 CSV(UTF-8)로 다시 저장해 주세요.")
    elif suffix == ".zip":
        with zipfile.ZipFile(path) as zf:
            for name in zf.namelist():
                if name.lower().endswith((".txt", ".csv", ".tsv")) and "meta" not in name.lower():
                    yield from rows_from_text(decode_bytes(zf.read(name)))
    else:
        yield from rows_from_text(decode_bytes(path.read_bytes()))


_FIELD_CACHE: dict[str, str | None] = {}


def resolve_field(header: str) -> str | None:
    key = norm_header(header)
    if key in _FIELD_CACHE:
        return _FIELD_CACHE[key]
    found = None
    for field, aliases in COLUMN_ALIASES.items():
        if key in (norm_header(a) for a in aliases):
            found = field
            break
    _FIELD_CACHE[key] = found
    return found


# ---------------------------------------------------------------------------
# 안전 등급·분류 판정
# ---------------------------------------------------------------------------
WEAK_TOXIC = re.compile(r"(약한\s*독|독성\s*(약|낮)|미약|소량\s*독|mild(ly)?\s+toxic)", re.I)
TOXIC_CATEGORY = re.compile(r"(독초|독버섯|독성식물|유독식물|poisonous)", re.I)


def infer_safety(edibility: str, toxicity: str, usage: str, category: str, default: str | None) -> str | None:
    # 1) 독성 컬럼: '없음/무독'이 아니면 내용이 있는 것 자체를 위험 신호로 보수적으로 판정
    if toxicity and not NEGATIVE_TOXIC.search(toxicity):
        if re.match(r"^\s*(n|no|x|아니오|없음|무|0|false)\s*$", toxicity, re.I):
            pass
        elif WEAK_TOXIC.search(toxicity):
            return "CAUTION"
        else:
            return "TOXIC"
    # 2) 분류 컬럼에 독초/독버섯 표기
    if category and TOXIC_CATEGORY.search(category):
        return "TOXIC"
    edible_text = " ".join(filter(None, [edibility, usage, category]))
    if edible_text:
        if NEGATIVE_EDIBLE.search(edible_text):
            return "CAUTION"
        if CAUTION_HINT.search(edible_text):
            return "CAUTION"
        if POSITIVE_EDIBLE.search(edible_text) and (edibility or "식용" in edible_text or "나물" in edible_text):
            return "EDIBLE"
    return default


# 자유 서술(특징·효능 설명)에서 읽는 안전 신호
#  - 해독/종독/소독/매독 같은 약효 용어는 '독성' 표현이 아니므로 잡지 않음
FREE_TOXIC = re.compile(r"(맹독|독성이\s*(매우\s*)?(강|있|높)|독성\s*성분|유독(하|성|식물)|독버섯|독초이|중독\s*(현상|증상|사고)|먹으면\s*(안|위험))")
FREE_NOT_EDIBLE = re.compile(r"(식용할\s*수\s*없|식용하지\s*(않|못|말)|식용\s*(불가|금지)|먹을\s*수\s*없)")
FREE_EDIBLE_CAUTION = re.compile(r"(식용할\s*수는\s*있으나|식용\s*가능하나|식용하나\s*주의|생식하면|날것으로\s*먹으면)")
FREE_EDIBLE = re.compile(r"(식용할\s*수\s*있|식용버섯(이|으로)|식용(한다|된다|으로\s*이용)|나물로\s*(먹|이용|식용))")


def infer_free_text_safety(text: str, mode: str) -> str | None:
    """mode='full': 식용·독성 모두 판정 / mode='riskOnly': 위험 신호(TOXIC·CAUTION)만 판정."""
    if not text:
        return None
    if FREE_TOXIC.search(text):
        return "TOXIC"
    if FREE_NOT_EDIBLE.search(text):
        return "CAUTION"
    if FREE_EDIBLE_CAUTION.search(text):
        return "CAUTION"
    if mode == "full" and FREE_EDIBLE.search(text):
        return "EDIBLE"
    return None


def split_korean_name(name: str) -> tuple[str, list[str]]:
    """'산마늘(명이나물)' -> ('산마늘', ['명이나물']), '(메꽃버섯붙이)(메꽃버섯부치)' -> ('메꽃버섯붙이', ['메꽃버섯부치'])"""
    name = clean(name)
    if "(" not in name:
        return name, []
    inner = [x.strip() for x in re.findall(r"\(([^)]*)\)", name) if x.strip()]
    outer = re.sub(r"\([^)]*\)", "", name).strip()
    if outer:
        return outer, inner
    return (inner[0], inner[1:]) if inner else ("", [])


PROVINCE_SHORT = [
    ("서울", "서울"), ("부산", "부산"), ("대구", "대구"), ("인천", "인천"), ("광주", "광주"), ("대전", "대전"),
    ("울산", "울산"), ("세종", "세종"), ("경기", "경기"), ("강원", "강원"), ("충청북", "충북"), ("충북", "충북"),
    ("충청남", "충남"), ("충남", "충남"), ("전라북", "전북"), ("전북", "전북"), ("전라남", "전남"), ("전남", "전남"),
    ("경상북", "경북"), ("경북", "경북"), ("경상남", "경남"), ("경남", "경남"), ("제주", "제주"),
    ("함경", "북한"), ("평안", "북한"), ("황해", "북한"), ("양강", "북한"), ("자강", "북한"),
]


def short_province(text: str) -> str:
    for key, short in PROVINCE_SHORT:
        if key in text:
            return short
    return ""


def infer_category(category: str, kingdom: str, safety: str | None, default: str | None) -> str:
    text = f"{category} {kingdom}".lower()
    is_fungus = any(k in text for k in ("버섯", "균류", "fungi", "fungus", "mushroom"))
    if is_fungus:
        return "독버섯" if safety == "TOXIC" else "버섯"
    if safety == "TOXIC" or "독초" in text:
        return "독초"
    plain = PLAIN_CATEGORIES.get((category or "").strip())
    if plain:
        return plain
    if "산나물" in text or "나물" in text:
        return "산나물"
    if "약용" in text or "약초" in text or "한약" in text:
        return "약초"
    if default in VALID_CATEGORIES:
        return default  # type: ignore[return-value]
    return "식물"


def split_aliases(text: str) -> list[str]:
    if not text:
        return []
    parts = re.split(r"[,;/·|]|\s{2,}", text)
    return [p.strip() for p in parts if 1 <= len(p.strip()) <= 60]


def format_provinces(provinces: dict | None) -> str:
    if not provinces:
        return ""
    ordered = [p for p, _ in sorted(provinces.items(), key=lambda kv: -kv[1])]
    head = ordered[:7]
    return ", ".join(head) + (" 등" if len(ordered) > len(head) else "")


# ---------------------------------------------------------------------------
# 병합
# ---------------------------------------------------------------------------
class Merger:
    def __init__(self) -> None:
        self.entries: dict[str, dict] = {}
        self.synonym_to_key: dict[str, str] = {}
        self.stats = {"rows": 0, "skipped": 0, "synonyms": 0}
        # 국명 기준으로 직접 편집한 목록(curated) 원본 번호 — 같은 국명의 이명 항목을 이 종으로 합침
        self.curated_sources: set[int] = set()

    def key_for(self, sci: str, name_ko: str) -> str | None:
        sk = sci_key(sci)
        if sk:
            return self.synonym_to_key.get(sk, sk)
        if name_ko:
            return "ko:" + re.sub(r"\s+", "", name_ko)
        return None

    def add(self, rec: dict, source_idx: int, enrich_only: bool = False) -> None:
        self.stats["rows"] += 1
        sci = canonical_scientific_name(rec.get("scientificName", ""))
        accepted = canonical_scientific_name(rec.get("acceptedName", ""))
        status = rec.get("taxonomicStatus", "").lower()

        # 동의어 행: 정명 쪽에 별칭으로만 붙임 (WFO / GBIF)
        if accepted and sci and accepted.lower() != sci.lower() and ("syn" in status or "이명" in status or not status):
            self.synonym_to_key[sci.lower()] = accepted.lower()
            target = self.entries.setdefault(accepted.lower(), {"scientificName": accepted})
            target.setdefault("aliases", set()).add(sci)
            target.setdefault("sources", set()).add(source_idx)
            self.stats["synonyms"] += 1
            if not rec.get("nameKo"):
                return
            sci = accepted

        key = self.key_for(sci, rec.get("nameKo", ""))
        if not key:
            self.stats["skipped"] += 1
            return
        if enrich_only and key not in self.entries:
            return  # 보조 원본(보호종 지정·이명 목록)은 이미 있는 종에만 정보를 덧붙임

        entry = self.entries.setdefault(key, {})
        if sci:
            entry.setdefault("scientificName", sci)
        for field in ("nameKo", "nameEn", "family", "familyKo", "genus", "summaryKo", "featuresKo", "seasonKo", "habitatKo", "lookalikeKo"):
            value = rec.get(field, "")
            if value and not entry.get(field):
                entry[field] = value[:400]
            elif value and field == "nameKo" and value != entry.get("nameKo"):
                entry.setdefault("aliases", set()).add(value)

        safety = rec.get("safetyLevel")
        if SAFETY_RANK.get(safety, 0) > SAFETY_RANK.get(entry.get("safetyLevel"), 0):
            entry["safetyLevel"] = safety
        category = rec.get("category")
        if category and (entry.get("category") in (None, "식물") or category in ("독초", "독버섯")):
            entry["category"] = category

        aliases = entry.setdefault("aliases", set())
        for a in split_aliases(rec.get("aliases", "")):
            aliases.add(a)
        for a in rec.get("extraAliases", []):
            aliases.add(a)
        # 별칭으로 적힌 학명(동의어)은 이후 원본의 같은 학명 행이 이 종으로 병합되도록 등록
        for a in split_aliases(rec.get("aliases", "")):
            ak = sci_key(a)
            if ak and ak != key:
                self.synonym_to_key.setdefault(ak, key)
        if rec.get("herbName") and not entry.get("herbName"):
            entry["herbName"] = rec["herbName"][:80]
        if rec.get("province"):
            province = short_province(rec["province"])
            if province:
                entry.setdefault("provinces", {}).setdefault(province, 0)
                entry["provinces"][province] += 1
        if rec.get("designation"):
            entry.setdefault("designations", set()).add(rec["designation"])
        entry.setdefault("sources", set()).add(source_idx)

    def merge_risky_homonyms(self) -> None:
        """같은 국명인데 학명 표기(이명·변종)가 달라 갈라진 항목을, 독성/주의 항목 하나로 합칩니다.
        AI가 옛 학명(예: Nerium indicum)을 돌려줘도 독성 경고가 빠지지 않게 하는 보수적 병합입니다."""
        groups: dict[str, list[str]] = {}
        for key, e in self.entries.items():
            name = re.sub(r"\s+", "", e.get("nameKo", ""))
            if name:
                groups.setdefault(name, []).append(key)
        for keys in groups.values():
            if len(keys) < 2:
                continue
            # 가장 위험한 등급 → 설정 파일에서 앞선 원본(큐레이션 CSV)이 들어간 항목 → 원본 수가 많은 항목 순
            ranked = sorted(
                keys,
                key=lambda k: (
                    -SAFETY_RANK.get(self.entries[k].get("safetyLevel"), 0),
                    min(self.entries[k].get("sources") or {999}),
                    -len(self.entries[k].get("sources", ())),
                ),
            )
            primary_key = ranked[0]
            primary = self.entries[primary_key]
            is_risky = SAFETY_RANK.get(primary.get("safetyLevel"), 0) >= SAFETY_RANK["CAUTION"]
            is_curated = bool(primary.get("sources", set()) & self.curated_sources)
            if not (is_risky or is_curated):
                continue
            for k in ranked[1:]:
                other = self.entries.pop(k)
                if other.get("scientificName") and other["scientificName"] != primary.get("scientificName"):
                    primary.setdefault("aliases", set()).add(other["scientificName"])
                primary.setdefault("aliases", set()).update(other.get("aliases", set()))
                primary.setdefault("sources", set()).update(other.get("sources", set()))
                primary.setdefault("designations", set()).update(other.get("designations", set()))
                for prov, cnt in (other.get("provinces") or {}).items():
                    primary.setdefault("provinces", {}).setdefault(prov, 0)
                    primary["provinces"][prov] += cnt
                for field in ("nameEn", "family", "familyKo", "summaryKo", "featuresKo", "seasonKo", "habitatKo", "lookalikeKo", "herbName"):
                    if other.get(field) and not primary.get(field):
                        primary[field] = other[field]
                self.stats["homonymsMerged"] = self.stats.get("homonymsMerged", 0) + 1

    def finalize(self, keep_all: bool, max_entries: int | None) -> list[dict]:
        self.merge_risky_homonyms()
        result = []
        for key, e in self.entries.items():
            if not keep_all and not e.get("nameKo") and not e.get("safetyLevel"):
                continue  # 국명도 안전정보도 없는 해외 전용 학명은 기본 제외 (용량 절감)
            name_ko = e.get("nameKo", "")
            aliases = sorted(a for a in e.get("aliases", set()) if a and a != name_ko and a != e.get("scientificName"))
            category = e.get("category") or ("독초" if e.get("safetyLevel") == "TOXIC" else "식물")
            if e.get("safetyLevel") == "TOXIC" and category == "버섯":
                category = "독버섯"
            item = {
                "id": "pdb-" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:10],
                "nameKo": name_ko,
                "nameEn": e.get("nameEn", ""),
                "scientificName": e.get("scientificName", ""),
                "family": e.get("familyKo", "") or e.get("family", ""),
                "category": category,
                "safetyLevel": e.get("safetyLevel"),
                "summaryKo": e.get("summaryKo", ""),
                "featuresKo": e.get("featuresKo", ""),
                "seasonKo": e.get("seasonKo", ""),
                "habitatKo": e.get("habitatKo", ""),
                "distributionKo": format_provinces(e.get("provinces")),
                "herbNameKo": e.get("herbName", ""),
                "designationKo": " · ".join(sorted(e.get("designations", set()))),
                "lookalikeKo": e.get("lookalikeKo", ""),
                "aliases": aliases[:20],
                "sources": sorted(e.get("sources", set())),
            }
            result.append({k: v for k, v in item.items() if v not in ("", None, [])})
        # 위험 정보가 있는 종 → 국명 있는 종 → 가나다/학명 순
        result.sort(key=lambda x: (-SAFETY_RANK.get(x.get("safetyLevel"), 0), 0 if x.get("nameKo") else 1, x.get("nameKo") or x.get("scientificName", "")))
        if max_entries:
            result = result[:max_entries]
        return result


# ---------------------------------------------------------------------------
# 실행
# ---------------------------------------------------------------------------
def load_sources(args: argparse.Namespace) -> list[dict]:
    sources: list[dict] = []
    if args.config:
        cfg_path = Path(args.config)
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
        for s in cfg.get("sources", []):
            p = Path(s["path"])
            s["path"] = str(p if p.is_absolute() else (cfg_path.parent / p).resolve())
            sources.append(s)
    for spec in args.inputs:
        parts = spec.split("::")
        sources.append({
            "path": parts[0],
            "name": Path(parts[0]).stem,
            "defaultSafety": parts[1] if len(parts) > 1 and parts[1] else None,
            "defaultCategory": parts[2] if len(parts) > 2 and parts[2] else None,
        })
    return sources


def build(sources: list[dict], keep_all: bool, max_entries: int | None) -> dict:
    merger = Merger()
    meta_sources = []
    for idx, src in enumerate(sources):
        path = Path(src["path"])
        if not path.exists():
            sys.exit(f"원본 파일을 찾을 수 없습니다: {path}")
        default_safety = (src.get("defaultSafety") or "").upper() or None
        if default_safety and default_safety not in VALID_SAFETY:
            sys.exit(f"{path.name}: defaultSafety 는 EDIBLE / CAUTION / TOXIC 중 하나여야 합니다.")
        overrides = {norm_header(k): v for k, v in (src.get("columns") or {}).items()}
        ignored = {norm_header(k) for k in (src.get("ignoreColumns") or [])}
        include_if = {norm_header(k): set(v) for k, v in (src.get("includeIf") or {}).items()}
        free_text = src.get("freeTextSafety") or {}
        free_cols = {norm_header(c) for c in free_text.get("columns", [])}
        free_mode = free_text.get("mode", "riskOnly")
        enrich_only = bool(src.get("enrichOnly"))
        if src.get("curated"):
            merger.curated_sources.add(idx)
        count = 0
        for raw in iter_rows(path):
            if include_if and not all(clean(v) in include_if[norm_header(k)] for k, v in raw.items() if norm_header(k) in include_if):
                continue
            if include_if and not any(norm_header(k) in include_if for k in raw):
                continue
            rec: dict = {}
            free_parts: list[str] = []
            for header, value in raw.items():
                h = norm_header(header)
                value = clean(value)
                if h in free_cols and value:
                    free_parts.append(value)
                if h in ignored:
                    continue
                field = overrides.get(h) or resolve_field(header)
                if field and value and not rec.get(field):
                    rec[field] = value
            if rec.get("nameKo"):
                rec["nameKo"], rec["extraAliases"] = split_korean_name(rec["nameKo"])
            if not rec.get("scientificName") and not rec.get("nameKo"):
                continue
            rec["safetyLevel"] = infer_safety(
                rec.get("edibility", ""), rec.get("toxicity", ""), rec.get("usage", ""), rec.get("category", ""), default_safety
            )
            free_safety = infer_free_text_safety(" ".join(free_parts), free_mode)
            if SAFETY_RANK.get(free_safety, 0) > SAFETY_RANK.get(rec["safetyLevel"], 0) or (
                free_safety and rec["safetyLevel"] is None
            ):
                rec["safetyLevel"] = free_safety
            rec["category"] = infer_category(rec.get("category", ""), rec.get("kingdom", ""), rec["safetyLevel"], src.get("defaultCategory"))
            if not rec.get("summaryKo") and rec.get("usage"):
                rec["summaryKo"] = rec["usage"]
            if rec.get("toxicity") and rec["safetyLevel"] == "TOXIC":
                rec["summaryKo"] = (rec.get("summaryKo", "") + " / 독성: " + rec["toxicity"]).strip(" /")
            if rec.get("herbName") and rec.get("summaryKo"):
                rec["summaryKo"] = f"약재명 {rec['herbName']}. 효능: {rec['summaryKo']}"
            merger.add(rec, idx, enrich_only)
            count += 1
        meta_sources.append({
            "name": src.get("name") or path.stem,
            "publisher": src.get("publisher", ""),
            "license": src.get("license", ""),
            "url": src.get("url", ""),
            "rows": count,
        })
        print(f"  - {path.name}: {count:,}행 읽음")

    entries = merger.finalize(keep_all, max_entries)
    stats = {
        "entries": len(entries),
        "toxic": sum(1 for e in entries if e.get("safetyLevel") == "TOXIC"),
        "caution": sum(1 for e in entries if e.get("safetyLevel") == "CAUTION"),
        "edible": sum(1 for e in entries if e.get("safetyLevel") == "EDIBLE"),
        "unknownSafety": sum(1 for e in entries if not e.get("safetyLevel")),
        "synonymsMerged": merger.stats["synonyms"],
        "riskyHomonymsMerged": merger.stats.get("homonymsMerged", 0),
    }
    digest = hashlib.sha1(json.dumps(entries, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:12]
    return {
        "schemaVersion": SCHEMA_VERSION,
        "dataVersion": digest,
        "generatedAt": _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sources": meta_sources,
        "stats": stats,
        "entries": entries,
    }


def main(argv: Iterable[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="CSV/Excel 식물 데이터를 public/plants_db.json 으로 변환합니다.")
    parser.add_argument("inputs", nargs="*", help="원본 파일 (경로::안전등급::분류 형식 가능)")
    parser.add_argument("--config", help="원본 목록 JSON (scripts/plants_sources.example.json 참고)")
    parser.add_argument("--output", default=str(DEFAULT_OUTPUT), help="출력 경로 (기본: public/plants_db.json)")
    parser.add_argument("--keep-all", action="store_true", help="국명·안전정보가 없는 학명도 모두 포함")
    parser.add_argument("--max-entries", type=int, default=None, help="최대 항목 수 (용량 제한용)")
    args = parser.parse_args(list(argv) if argv is not None else None)

    sources = load_sources(args)
    if not sources:
        parser.error("원본 파일 또는 --config 를 지정해 주세요.")

    print("산야채 AI plants_db.json 변환 시작")
    db = build(sources, args.keep_all, args.max_entries)
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(db, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = out.stat().st_size / 1024
    s = db["stats"]
    print(f"완료: {out}  ({size_kb:,.1f} KB)")
    print(f"  종 {s['entries']:,}개 | 독성 {s['toxic']:,} · 주의 {s['caution']:,} · 식용 {s['edible']:,} · 미확인 {s['unknownSafety']:,} | 동의어 병합 {s['synonymsMerged']:,}")
    if size_kb > 5 * 1024:
        print("  경고: 5MB 를 넘습니다. --max-entries 로 줄이거나 원본을 국내 자생종으로 필터링하세요.")


if __name__ == "__main__":
    main()
