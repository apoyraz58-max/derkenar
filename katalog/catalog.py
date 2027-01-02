#!/usr/bin/env python3
"""Künye makale kataloğu: DergiPark, TR Dizin ve İSAM'dan İSNAD 2 künyeli katalog.

Kullanım (katalog/ klasöründen ya da herhangi bir yerden):
    python3 catalog.py init                         # veritabanını oluştur / şemayı güncelle
    python3 catalog.py harvest dergipark --pages 20 # N sayfa aktar (kaldığı yerden)
    python3 catalog.py harvest trdizin   --pages 20
    python3 catalog.py harvest isam      --pages 20
    python3 catalog.py verify --limit 500           # DOI'leri kayıt ajansında doğrula
    python3 catalog.py historical-add dosya.txt     # tarihsel DergiPark bağlantılarını ekle
    python3 catalog.py export                       # UTF-8 CSV
    python3 catalog.py report                       # durum raporu
    python3 catalog.py run --group-pages 20 --groups 0  # sürekli toplu aktarım (0 = sınırsız)

Kurallar:
- Her makale DOI'den bağımsız bir katalog kimliği (DKR0000001) alır.
- Aynı normalleştirilmiş DOI'li kaynak kayıtları tek makalede birleşir (başlık tutarlıysa).
- DOI yoksa başlık + yazar + dergi/ISSN + yıl + sayfa karşılaştırılır; belirsizler denetime düşer.
- DOI durumu: "Doğrulandı" (makalenin kendi yayın kaydı = DergiPark, ya da kayıt ajansı),
  "Bulunamadı", "Doğrulama bekliyor". Künyede yalnız doğrulanmış DOI gösterilir.
- Her kaynak sayfası tek işlemde kaydedilir; durum (token/sayfa) aynı işlemde ilerler.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import difflib
import html
import http.client
import json
import os
import re
import sqlite3
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("DERKENAR_DB", os.path.join(HERE, "derkenar.sqlite3"))
RAW_DB_PATH = os.environ.get("DERKENAR_RAW_DB", os.path.join(HERE, "ham-sayfalar.sqlite3"))
CSV_PATH = os.environ.get("DERKENAR_CSV", os.path.join(HERE, "derkenar-uc-kaynak.csv"))
REPORT_DIR = os.path.join(HERE, "rapor")
TARGET = 1_000_000
UA = "bibliographic-harvester/0.1 (python-urllib)"

SOURCES = ("dergipark", "trdizin", "isam")
SOURCE_LABEL = {"dergipark": "DergiPark", "trdizin": "TR Dizin", "isam": "İSAM",
                "crossref": "Crossref (DOI'si künyeyle bulunan)"}

# Kaynakların yayımladığı ya da ihtiyatla seçilen istekler arası en kısa süre (saniye).
#  - TR Dizin: Türkiye dışı IP için dakikada 60 istek (aşımda IP engeli) -> 1.25 sn (48/dk).
#  - Crossref: public havuz 5 istek/sn, eşzamanlılık 1 -> 0.34 sn (~3/sn; 0.25 sn'de 429 alındı).
#  - DergiPark ve İSAM sınır yayımlamıyor -> 1 sn.
MIN_INTERVAL = {
    "dergipark.org.tr": 1.0,
    "search.trdizin.gov.tr": 1.25,
    "makale.isam.org.tr": 1.0,
    "api.crossref.org": 0.34,
    "doi.org": 0.5,
}

DOI_OK, DOI_NONE, DOI_PENDING = "Doğrulandı", "Bulunamadı", "Doğrulama bekliyor"
TR_MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz",
             "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]

# TR Dizin yayın türlerinden makale sayılmayanlar (kaynak kaydı yine saklanır).
TRDIZIN_OUT_OF_SCOPE = {"CORRECTION", "EDITORIAL"}

SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS article (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    catalog_id TEXT UNIQUE,
    doi TEXT,                       -- seçilen (normalleştirilmiş) DOI
    doi_status TEXT NOT NULL DEFAULT 'Bulunamadı',
    doi_method TEXT,                -- doğrulama yolu
    doi_claimed TEXT,               -- kaynaklarda geçen bütün DOI'ler (JSON)
    title TEXT, title_lang TEXT,
    authors TEXT,                   -- JSON [[soyad, ad], ...] yayın sırasıyla
    journal TEXT, issn TEXT, eissn TEXT,
    pub_date TEXT, year INTEGER, month INTEGER,
    volume TEXT, issue TEXT, spage TEXT, epage TEXT, article_no TEXT,
    iz TEXT,
    isnad2 TEXT, isnad_ready INTEGER NOT NULL DEFAULT 0,
    missing TEXT,                   -- eksik alanlar (virgülle)
    conflicts TEXT,                 -- kaynak farkları (JSON)
    review TEXT,                    -- denetim işaretleri (virgülle)
    n_sources INTEGER NOT NULL DEFAULT 0,
    created_at TEXT, updated_at TEXT
);
CREATE INDEX IF NOT EXISTS article_doi ON article(doi);
CREATE INDEX IF NOT EXISTS article_status ON article(doi_status);

CREATE TABLE IF NOT EXISTS source_record (
    source TEXT NOT NULL, source_id TEXT NOT NULL,
    article_id INTEGER REFERENCES article(id),
    in_scope INTEGER NOT NULL DEFAULT 1, scope_note TEXT,
    url TEXT, doi TEXT, iz TEXT,
    title TEXT, titles TEXT, lang TEXT, authors TEXT,
    journal TEXT, journals TEXT, issn TEXT, eissn TEXT,
    pub_date TEXT, year INTEGER, month INTEGER,
    volume TEXT, issue TEXT, spage TEXT, epage TEXT, article_no TEXT,
    doc_type TEXT, extra TEXT,
    match_method TEXT, match_score REAL,
    partition TEXT, page_no INTEGER,
    fetched_at TEXT, updated_at TEXT,
    PRIMARY KEY (source, source_id)
);
CREATE INDEX IF NOT EXISTS sr_article ON source_record(article_id);
CREATE INDEX IF NOT EXISTS sr_doi ON source_record(doi);

-- Eşleştirme için bloklama anahtarları
CREATE TABLE IF NOT EXISTS match_key (
    kind TEXT NOT NULL, key TEXT NOT NULL, article_id INTEGER NOT NULL,
    PRIMARY KEY (kind, key, article_id)
);

CREATE TABLE IF NOT EXISTS match_review (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT, source_id TEXT, article_id INTEGER, candidate_id INTEGER,
    score REAL, reason TEXT, status TEXT NOT NULL DEFAULT 'açık', created_at TEXT,
    UNIQUE (source, source_id, candidate_id)
);

CREATE INDEX IF NOT EXISTS mr_article ON match_review(article_id);
CREATE INDEX IF NOT EXISTS mr_candidate ON match_review(candidate_id);
CREATE INDEX IF NOT EXISTS mk_article ON match_key(article_id);
CREATE TABLE IF NOT EXISTS doi_check (
    doi TEXT PRIMARY KEY,
    status TEXT,                    -- var / yok / hata
    agency TEXT, http INTEGER, meta TEXT, checked_at TEXT
);

CREATE TABLE IF NOT EXISTS harvest_state (
    source TEXT NOT NULL, partition TEXT NOT NULL,
    next_token TEXT, next_page INTEGER NOT NULL DEFAULT 1,
    done INTEGER NOT NULL DEFAULT 0, total INTEGER,
    pages INTEGER NOT NULL DEFAULT 0, records INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT,
    PRIMARY KEY (source, partition)
);

CREATE TABLE IF NOT EXISTS harvest_page (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT, partition TEXT, page_no INTEGER, request TEXT,
    n_records INTEGER, n_new_articles INTEGER, n_merged INTEGER,
    run_id TEXT, fetched_at TEXT
);

CREATE TABLE IF NOT EXISTS access_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT, host TEXT, url TEXT, http INTEGER, error TEXT, at TEXT
);

-- Eski DergiPark kopyasından gelen ve DOI eşleştirmesi bekleyen tarihsel bağlantılar
CREATE TABLE IF NOT EXISTS historical_link (
    url TEXT PRIMARY KEY,
    dergipark_article TEXT,         -- /article/NNN kimliği
    status TEXT NOT NULL DEFAULT 'bekliyor',   -- bekliyor / eşleşti / tekrar / geçersiz
    article_id INTEGER, note TEXT, added_at TEXT, updated_at TEXT
);
CREATE INDEX IF NOT EXISTS hl_art ON historical_link(dergipark_article);
CREATE INDEX IF NOT EXISTS hl_article ON historical_link(article_id);

CREATE TABLE IF NOT EXISTS run (
    run_id TEXT PRIMARY KEY, started_at TEXT, finished_at TEXT,
    articles_before INTEGER, articles_after INTEGER, note TEXT
);

-- DergiPark dergi arşiv sayfaları: cilt/sayı -> gerçek yayın tarihi, dergi ISSN'i
CREATE TABLE IF NOT EXISTS dp_journal (
    slug TEXT PRIMARY KEY, status TEXT, issn TEXT, eissn TEXT, n_issues INTEGER,
    http INTEGER, fetched_at TEXT, note TEXT
);
CREATE TABLE IF NOT EXISTS dp_issue (
    slug TEXT, issue_id TEXT, label TEXT, volume TEXT, issue TEXT,
    year INTEGER, month INTEGER, day INTEGER, PRIMARY KEY (slug, issue_id)
);
-- Crossref önek bazında toplu sorgu durumu
CREATE TABLE IF NOT EXISTS cr_prefix (
    prefix TEXT PRIMARY KEY, n_source INTEGER, total INTEGER, mode TEXT,
    fetched INTEGER DEFAULT 0, matched_source INTEGER DEFAULT 0, found INTEGER DEFAULT 0,
    done INTEGER DEFAULT 0, updated_at TEXT
);
-- DergiPark sayfa toplayıcısı: makale sayfası meta etiketi ya da PDF (metin/OCR), PDF sayfa sayısıyla doğrulanmış
CREATE TABLE IF NOT EXISTS dp_page (
    source_id TEXT PRIMARY KEY, status TEXT, spage TEXT, epage TEXT, npages INTEGER, method TEXT, note TEXT,
    fetched_at TEXT
);
-- Bütün DergiPark makalelerinin PDF dosya numarası (makale sayfasından)
CREATE TABLE IF NOT EXISTS dp_pdf (
    source_id TEXT PRIMARY KEY, pdf TEXT, spage TEXT, epage TEXT, status TEXT, fetched_at TEXT
);
-- Yayıncının PDF adresi (Crossref kaydındaki link alanı)
CREATE TABLE IF NOT EXISTS cr_link (doi TEXT PRIMARY KEY, url TEXT, kind TEXT);
CREATE TABLE IF NOT EXISTS cr_link_prefix (prefix TEXT PRIMARY KEY, fetched INTEGER, found INTEGER, done INTEGER, updated_at TEXT);
-- Kaynaklar arası sayfa farkının PDF'teki basılı sayfa numaralarıyla çözümü
CREATE TABLE IF NOT EXISTS pg_verify (
    article_id INTEGER PRIMARY KEY, status TEXT, spage TEXT, epage TEXT, method TEXT, note TEXT, fetched_at TEXT
);
-- Tüm makalelerin yeniden üretimi (kaldığı yerden)
CREATE TABLE IF NOT EXISTS rebuild_state (
    name TEXT PRIMARY KEY, last_id INTEGER, done INTEGER DEFAULT 0, started_at TEXT, updated_at TEXT
);
"""


def now() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=600, isolation_level=None)
    conn.execute("PRAGMA busy_timeout=600000")
    conn.executescript(SCHEMA)
    if "pdf" not in {r[1] for r in conn.execute("PRAGMA table_info(dp_page)")}:
        conn.execute("ALTER TABLE dp_page ADD COLUMN pdf TEXT")  # DergiPark PDF dosya no (article-file)
    return conn


def raw_connect() -> sqlite3.Connection:
    conn = sqlite3.connect(RAW_DB_PATH, timeout=120)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("""CREATE TABLE IF NOT EXISTS raw_page (
        source TEXT, partition TEXT, page_no INTEGER, request TEXT,
        body BLOB, fetched_at TEXT, PRIMARY KEY (source, partition, page_no))""")
    return conn


# ---------------------------------------------------------------------------
# Normalleştirme
# ---------------------------------------------------------------------------
DOI_RE = re.compile(r"10\.\d{4,9}/\S+", re.I)


def norm_doi(s: str | None) -> str | None:
    if not s:
        return None
    s = html.unescape(str(s)).strip()
    s = urllib.parse.unquote(s)
    m = DOI_RE.search(s)
    if not m:
        return None
    d = m.group(0).rstrip(".,;)]}>\"'").lower()
    return None if doi_suspect(d) else d


def doi_suspect(d: str) -> bool:
    """Makaleye ait olamayacak DOI: son eki önekin tekrarı ("10.12739/10.12739") ya da rakamsız dergi kodu
    ("10.18596/jotcsa"). Bunlar yüzlerce makalede aynı yazılır; eşleştirmede kullanılırsa makaleleri birleştirir."""
    pre, _, suf = d.partition("/")
    return not suf or suf == pre or suf.startswith("10.") or not re.search(r"\d", suf)


def fold(s: str | None) -> str:
    """Türkçe duyarlı küçük harf + işaretsiz + yalnız harf/rakam."""
    if not s:
        return ""
    s = html.unescape(s).replace("İ", "i").replace("I", "ı").lower()
    s = s.replace("ı", "i")
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^0-9a-z]+", "", s)


def fold_words(s: str | None) -> list[str]:
    if not s:
        return []
    return [w for w in (fold(x) for x in re.split(r"\s+", s)) if w]


JOURNAL_STOP = {"dergisi", "dergi", "journal", "of", "the", "and", "ve", "jurnal",
                "international", "uluslararasi", "turkish", "turk", "e", "online"}


def journal_key(s: str | None) -> str:
    w = [x for x in fold_words(re.sub(r"[-:/.,()]", " ", s or "")) if x not in JOURNAL_STOP]
    return "".join(w)


def norm_issn(s: str | None) -> str | None:
    if not s:
        return None
    m = re.search(r"(\d{4})-?(\d{3}[\dXx])", s)
    return f"{m.group(1)}-{m.group(2).upper()}" if m else None


def clean(s) -> str | None:
    if s is None:
        return None
    s = html.unescape(str(s))
    s = re.sub(r"\s+", " ", s).strip()
    return s or None


def parse_pages(s: str | None) -> tuple[str | None, str | None]:
    s = clean(s)
    if not s:
        return None, None
    m = re.match(r"^\D*?(\w+)\s*[-–—]\s*(\w+)", s)
    if m:
        return m.group(1), m.group(2)
    m = re.match(r"^\D*?(\w+)", s)
    return (m.group(1), None) if m else (None, None)


def norm_page(p: str | None) -> str | None:
    if not p:
        return None
    p = p.strip().lstrip("0")
    return p.lower() or None  # "0": DergiPark'ın boş sayfa yer tutucusu


def split_name(full: str) -> tuple[str, str]:
    """'Ad Soyad' -> (soyad, ad). 'Soyad, Ad' -> (soyad, ad)."""
    full = clean(full) or ""
    if "," in full:
        fam, giv = full.split(",", 1)
        return clean(fam) or "", clean(giv) or ""
    parts = full.split(" ")
    if len(parts) == 1:
        return parts[0], ""
    return parts[-1], " ".join(parts[:-1])


def smart_case(s: str) -> str:
    """Tamamı büyük harf soyadını 'Yıldız' biçimine getirir (Türkçe i/ı)."""
    if not s or not s.isupper():
        return s
    out = []
    for w in re.split(r"(\s+|-)", s):
        if not w or w.isspace() or w == "-":
            out.append(w)
            continue
        first, rest = w[0], w[1:]
        rest = rest.replace("I", "ı").replace("İ", "i").lower()
        out.append(first + rest)
    return "".join(out)


TR_CHARS = set("ÇĞİÖŞÜçğıöşüÂÎÛâîû")
SMALL_TR = {"ve", "ile", "veya", "ya", "da", "de", "ki", "mi", "mı", "mu", "mü", "ama", "fakat", "yahut", "hem", "ne"}
SMALL_EN = {"a", "an", "the", "and", "or", "nor", "but", "of", "in", "on", "at", "to", "for", "by", "with",
            "from", "as", "into", "via", "vs", "vs.", "per", "upon"}
# Büyük harfli başlıkta korunan kısaltmalar (katlanmış biçim). Ünlüsüz sözcükler (TBMM, PKK) ayrıca korunur.
ACRONYMS = set("""ahp vikor topsis electre promethee dematel anp swot pest pestel covid sars mers hiv aids dna rna pcr
mr mri bt pet ekg eeg emg kobi kobı tubitak tübitak yok osym ösym meb abd ab bm nato oecd imf aget ar-ge arge gsyh gsmh
tbmm tsk trt tdk ttk tdv isam diyanet chp akp mhp hdp dsp anap dyp ckmp ibbs ihh ikv tüik tuik spk bddk tcmb bist
ise imkb pisa timss pirls stem stema bit erp crm tqm iso ise ict iot ai gis cbs gps uav iha siha lng lpg cng ups
mba phd uk usa uae ussr sssb kktc trnc tc ktü odtü odtu itü itu ytü ytu boun""".split())
_VOWELS = set("aeıioöuüâîûAEIİOÖUÜÂÎÛ")
ROMAN_RE = re.compile(r"^(?=[MDCLXVI])M{0,4}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$")


def tr_lower(s: str) -> str:
    return s.replace("I", "ı").replace("İ", "i").lower()


def _cap(p: str, turkish: bool) -> str:
    if not p:
        return p
    c = p[0]
    return (("İ" if c == "i" else c.upper()) if turkish else c.upper()) + p[1:]


def _case_word(w: str, turkish: bool, first: bool, last: bool = False) -> str:
    m = re.match(r"^([\W_]*)(.*?)([\W_]*)$", w, re.S)
    pre, core, post = m.groups()
    if not core or any(ch.isdigit() for ch in core):
        return w
    wt = turkish or any(ch in TR_CHARS for ch in core)
    low = tr_lower if wt else str.lower
    lc = low(core)
    if not first and lc in (SMALL_TR if turkish else SMALL_EN):
        return pre + lc + post
    if ROMAN_RE.match(core):
        return w
    # Kısaltma: büyük harfli tire parçalarının her biri bilinen kısaltma ya da ünlüsüzse olduğu gibi kalır
    parts_up = [p for p in re.split(r"[-/]", core) if p]
    if core.isupper() and parts_up and all(
            (not any(ch in _VOWELS for ch in p) and len(p) >= 2) or fold(p) in ACRONYMS or p.lower() in ACRONYMS
            for p in parts_up):
        return w
    parts = re.split(r"([’'ʼ])", core, maxsplit=1)
    head, sep, tail = (parts + ["", ""])[:3]
    hp = head.split("-")
    def izafet(i, p):  # Osmanlıca tamlama eki: "Mehâric-i", "Kanun-ı" (sondaki "-I" Romen rakamı olabilir)
        if not i or low(p) not in {"i", "ı", "u", "ü"}:
            return False
        return not (p == "I" and (i == len(hp) - 1) and (last or post))
    head = "-".join(low(p) if izafet(i, p) else (p if p == "I" and i == len(hp) - 1 and i else _cap(low(p), wt))
                    for i, p in enumerate(hp))
    return pre + head + sep + low(tail) + post


def title_case(t: str | None, lang: str | None = None) -> str | None:
    """Tamamı büyük harfli başlığı İSNAD'a uygun büyük/küçük harfe getirir.
    Türkçe: her kelimenin ilk harfi büyük, bağlaçlar ve 'mi' eki küçük; diğer diller: başlık harfi kuralı."""
    if not t:
        return t
    turkish = (lang or "").lower().startswith("tr") or (not lang and any(ch in TR_CHARS for ch in t))
    out, first = [], True
    toks = re.split(r"(\s+)", t)
    lastw = max((k for k, x in enumerate(toks) if x and not x.isspace()), default=-1)
    for k, tok in enumerate(toks):
        if not tok or tok.isspace():
            out.append(tok)
            continue
        out.append(_case_word(tok, turkish, first, k == lastw))
        first = tok.endswith((":", ".", "?", "!", "–", "—"))
    return "".join(out)


def is_all_caps(s: str | None, minlen: int = 8) -> bool:
    letters = re.sub(r"[^A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]", "", s or "")
    return len(letters) > minlen and letters.isupper()


def squash(s: str | None) -> str | None:
    return re.sub(r"\s+", " ", s).strip() if s else s


def fix_name_case(fam: str, giv: str) -> tuple[str, str]:
    fam, giv = squash(fam) or "", squash(giv) or ""
    fam = smart_case(fam) if fam.isupper() and len(fam) > 1 else fam
    giv = " ".join(smart_case(w) if w.isupper() and len(w.rstrip(".")) > 1 else w for w in giv.split(" "))
    return fam, giv


# İSAM künyesindeki sorumluluk bildirimi: "Başlık / tanıtan: Ad Soyad. -- Dergi ..."
ISAM_ROLES = {"tanıtan": None, "röportaj": None, "anlatan": None, "yazan": None,
              "çeviren": "çev.", "derleyen": "der.", "hazırlayan": "haz.", "sadeleştiren": "sad.",
              "toplayan": "top.", "aktaran": "akt.", "yayınlayan": "yay.", "fotoğraf": "fot.", "çizen": "çiz."}
RUMI_HIJRI_MONTHS = ["Kanunusani", "Kanun-ı Sani", "Kanunuevvel", "Kanun-ı Evvel", "Teşrinievvel", "Teşrin-i Evvel",
                     "Teşrinisani", "Teşrin-i Sani", "Muharrem", "Safer", "Rebiülevvel", "Rebiülahir",
                     "Rebiülâhir", "Cemaziyelevvel", "Cemaziyelahir", "Cemâziyelevvel", "Cemâziyelâhir",
                     "Recep", "Receb", "Şaban", "Ramazan", "Şevval", "Zilkade", "Zilkâde", "Zilhicce"]


def isam_responsibility(cit: str | None):
    """(yazarlar, katkılar[(kısaltma, ad)], imzasız_mı, ay_adı) — İSAM künye metninden."""
    if not cit:
        return [], [], False, None
    head = re.split(r"\s?\.?\s?--\s?", cit, maxsplit=1)[0]
    authors, contrib, plain = [], [], []
    if " / " in head:
        resp = head.rsplit(" / ", 1)[1]
        for part in re.split(r"\s*;\s*", resp):
            part = part.strip(" ;.")
            if not part:
                continue
            m = re.match(r"([^\W\d_]+)\s*:\s*(.+)$", part)
            if m and fold(m.group(1)) in {fold(k) for k in ISAM_ROLES}:
                role = next(k for k in ISAM_ROLES if fold(k) == fold(m.group(1)))
                name = m.group(2).strip()
                if ISAM_ROLES[role] is None:
                    authors.append(list(split_name(name)))
                else:
                    contrib.append((ISAM_ROLES[role], name))
            elif m:
                continue  # 'konuşan:' gibi diğer roller künyeye girmez
            else:
                plain.append(part)
    if not authors and plain:
        authors = [list(split_name(p)) for p in plain]
    month_name = None
    m = re.search(r",\s*(?:\d{1,2}\s+)?([^\W\d_][^,\d]*?)\s+(\d{3,4})\s*\.?\s*--", cit)
    if m:
        cand = m.group(1).strip()
        for mn in TR_MONTHS + RUMI_HIJRI_MONTHS:
            if fold(mn) == fold(cand):
                month_name = cand
                break
    unsigned = not authors and not contrib
    return authors, contrib, unsigned, month_name


def title_sim(a: str | None, b: str | None) -> float:
    fa, fb = fold(a), fold(b)
    if not fa or not fb:
        return 0.0
    if fa == fb:
        return 1.0
    return difflib.SequenceMatcher(None, fa, fb, autojunk=False).ratio()


def best_title_sim(ta: list[str], tb: list[str]) -> float:
    best = 0.0
    for a in ta:
        for b in tb:
            best = max(best, title_sim(a, b))
            if best == 1.0:
                return best
    return best


# ---------------------------------------------------------------------------
# HTTP (hızlandırma sınırı, yeniden deneme, erişim günlüğü)
# ---------------------------------------------------------------------------
_last_call: dict[str, float] = {}
RUN_ID = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%S") + f"-{os.getpid()}"


class AccessError(Exception):
    def __init__(self, url, http, msg):
        super().__init__(f"{http} {msg} {url}")
        self.url, self.http, self.msg = url, http, msg


def log_access(conn, url, http_code, err):
    host = urllib.parse.urlparse(url).hostname
    conn.execute("INSERT INTO access_log(run_id,host,url,http,error,at) VALUES (?,?,?,?,?,?)",
                 (RUN_ID, host, url[:500], http_code, (err or "")[:500], now()))


class _SameHostRedirect(urllib.request.HTTPRedirectHandler):
    """Başka alan adına yönlendirmeyi izleme (ortamın ağ kuralı dışında kalabilir): 3xx hatası olarak döner."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if urllib.parse.urlparse(newurl).hostname != urllib.parse.urlparse(req.full_url).hostname:
            raise urllib.error.HTTPError(newurl, code, f"dış alana yönlendirme: {newurl}", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_OPENER = urllib.request.build_opener(_SameHostRedirect)


def http_get(conn, url: str, accept: str | None = None, tries: int = 5,
             ok_404: bool = False) -> tuple[int, bytes]:
    host = urllib.parse.urlparse(url).hostname or ""
    gap = MIN_INTERVAL.get(host, 1.0)
    delay = 5.0
    for attempt in range(1, tries + 1):
        wait = _last_call.get(host, 0) + gap - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last_call[host] = time.monotonic()
        req = urllib.request.Request(url, headers={"User-Agent": UA, **({"Accept": accept} if accept else {})})
        try:
            with _OPENER.open(req, timeout=90) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            body = e.read()[:300]
            if e.code == 404 and ok_404:
                return 404, body
            retry_after = e.headers.get("Retry-After") if e.headers else None
            log_access(conn, url, e.code, f"deneme {attempt}: {body[:120]!r}")
            if e.code in (429, 500, 502, 503, 504) and attempt < tries:
                time.sleep(float(retry_after) if retry_after and retry_after.isdigit() else delay)
                delay = min(delay * 2, 300)
                continue
            err = AccessError(url, e.code, body[:120])
            loc = e.headers.get("Location") if e.headers and 300 <= e.code < 400 else None
            err.location = urllib.parse.urljoin(url, loc) if loc else None
            raise err
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError,
                http.client.HTTPException) as e:   # IncompleteRead: kesik yanıt, yeniden dene
            log_access(conn, url, None, f"deneme {attempt}: {e}")
            if attempt < tries:
                time.sleep(delay)
                delay = min(delay * 2, 300)
                continue
            raise AccessError(url, None, str(e))
    raise AccessError(url, None, "deneme sınırı")


def http_get_plain(conn, url: str, hops: int = 3) -> tuple[int, bytes]:
    """Yalnız düz HTTP sunan alan adları (DergiPark'ın kendi alan adlı dergileri: sertifikaları dergipark.org.tr
    adına, HTTPS tutmaz). İstek ortamın HTTPS vekilinden 80. kapıya CONNECT tüneliyle gider; aynı alandaki
    yönlendirmeler izlenir."""
    proxy = urllib.parse.urlparse(os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or "")
    for _ in range(hops + 1):
        u = urllib.parse.urlparse(url)
        host = u.hostname or ""
        wait = _last_call.get(host, 0) + MIN_INTERVAL.get(host, 1.0) - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last_call[host] = time.monotonic()
        try:
            if proxy.hostname:
                c = http.client.HTTPConnection(proxy.hostname, proxy.port or 80, timeout=90)
                c.set_tunnel(host, u.port or 80)
            else:
                c = http.client.HTTPConnection(host, u.port or 80, timeout=90)
            c.request("GET", (u.path or "/") + (f"?{u.query}" if u.query else ""), headers={"User-Agent": UA})
            r = c.getresponse()
            body, code, loc = r.read(), r.status, r.getheader("Location")
            c.close()
        except (OSError, http.client.HTTPException) as e:
            log_access(conn, url, None, str(e))
            raise AccessError(url, None, str(e))
        if 300 <= code < 400 and loc:
            nxt = urllib.parse.urljoin(url, loc)
            if urllib.parse.urlparse(nxt).hostname == host and nxt.startswith("http://"):
                url = nxt
                continue
            err = AccessError(url, code, f"yönlendirme: {nxt}")
            err.location = nxt
            raise err
        return code, body
    raise AccessError(url, None, "yönlendirme sınırı")


# ---------------------------------------------------------------------------
# Kaynak ayrıştırıcıları -> ortak kayıt sözlüğü
# ---------------------------------------------------------------------------
def blank_rec(source, sid):
    return dict(source=source, source_id=str(sid), in_scope=1, scope_note=None, url=None,
                doi=None, iz=None, title=None, titles=[], lang=None, authors=[],
                journal=None, journals=[], issn=None, eissn=None, pub_date=None,
                year=None, month=None, volume=None, issue=None, spage=None, epage=None,
                article_no=None, doc_type=None, extra={})


def year_of(s) -> int | None:
    """Dört haneli yıl; Rumi/Hicri yıllar (ör. 1335) da kaynaktaki gibi korunur."""
    m = re.search(r"(?<!\d)(1[2-9]\d\d|20\d\d)(?!\d)", str(s or ""))
    return int(m.group(1)) if m else None


PLACEHOLDER_NAMES = {"admin", "editor", "editör", "yonetici", "mulkiye", "anonim", "anonymous"}


def drop_placeholder_authors(authors: list) -> tuple[list, bool]:
    out, dropped = [], False
    for fam, giv in authors:
        f, g = fold(fam), fold(giv)
        if f in PLACEHOLDER_NAMES or (f and f == g):   # "Admin Admin", "Mulkiye Mulkiye"
            dropped = True
            continue
        out.append([fam, giv])
    return out, dropped


NS_OAI = "{http://www.openarchives.org/OAI/2.0/}"
NS_MODS = "{http://www.loc.gov/mods/v3}"
NS_DIM = "{http://www.dspace.org/xmlns/dspace/dim}"
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"


def oai_check_error(root):
    err = root.find(f"{NS_OAI}error")
    if err is not None:
        return err.get("code"), (err.text or "").strip()
    return None


def oai_token(root):
    tok = root.find(f".//{NS_OAI}resumptionToken")
    if tok is None:
        return None, None
    return (tok.text or "").strip() or None, tok.get("completeListSize")


_XML_ILLEGAL = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\ud800-\udfff]")


def xml_root(body: bytes):
    """XML'de geçersiz karakterleri (ör. U+FFFE) atarak ayrıştırır; kaynaklarda arada bir görülüyor."""
    try:
        return ET.fromstring(body)
    except ET.ParseError:
        text = body.decode("utf-8", errors="replace")
        return ET.fromstring(_XML_ILLEGAL.sub("", text).encode("utf-8"))


def parse_dergipark(body: bytes):
    root = xml_root(body)
    err = oai_check_error(root)
    if err:
        if err[0] == "noRecordsMatch":
            return [], None, None
        raise ValueError(f"OAI hata {err}")
    recs = []
    for r in root.iter(f"{NS_OAI}record"):
        h = r.find(f"{NS_OAI}header")
        ident = h.findtext(f"{NS_OAI}identifier") or ""
        sid = ident.rsplit("/", 1)[-1]
        rec = blank_rec("dergipark", sid)
        if h.get("status") == "deleted":
            rec["in_scope"], rec["scope_note"] = 0, "silinmiş kayıt"
            recs.append(rec)
            continue
        m = r.find(f".//{NS_MODS}mods")
        if m is None:
            continue
        lang = (m.findtext(f"{NS_MODS}language/{NS_MODS}languageTerm") or "").strip().lower() or None
        rec["lang"] = lang
        titles = []
        for ti in m.findall(f"{NS_MODS}titleInfo"):
            t = clean(ti.findtext(f"{NS_MODS}title"))
            if t:
                titles.append((ti.get(XML_LANG) or "", t))
        rec["titles"] = [t for _, t in titles]
        orig = [t for l, t in titles if lang and l.lower().startswith(lang)]
        rec["title"] = orig[0] if orig else (titles[0][1] if titles else None)
        for n in m.findall(f"{NS_MODS}name"):
            role = (n.findtext(f"{NS_MODS}role/{NS_MODS}roleTerm") or "author").strip().lower()
            if role not in ("author", "aut"):
                continue
            fam = giv = ""
            for p in n.findall(f"{NS_MODS}namePart"):
                if p.get("type") == "family":
                    fam = clean(p.text) or ""
                elif p.get("type") == "given":
                    giv = clean(p.text) or ""
                elif not p.get("type"):
                    fam, giv = split_name(p.text or "")
            if fam or giv:
                rec["authors"].append([fam, giv])
        rec["authors"], ph = drop_placeholder_authors(rec["authors"])
        if ph:
            rec["extra"]["yer_tutucu_yazar"] = True
        di = m.findtext(f"{NS_MODS}originInfo/{NS_MODS}dateIssued")
        rec["pub_date"] = clean(di)
        rec["year"] = year_of(di)
        rec["extra"]["publisher"] = clean(m.findtext(f"{NS_MODS}originInfo/{NS_MODS}publisher"))
        for idf in m.findall(f"{NS_MODS}identifier"):
            v = clean(idf.text) or ""
            if idf.get("type") == "doi":
                rec["doi"] = norm_doi(v)
            elif "izlik.org" in v:
                rec["iz"] = v
            elif "/article/" in v and not rec["url"]:
                rec["url"] = v
        rec["url"] = clean(m.findtext(f"{NS_MODS}location/{NS_MODS}url")) or rec["url"]
        host = m.find(f"{NS_MODS}relatedItem[@type='host']")
        if host is not None:
            rec["journal"] = clean(host.findtext(f"{NS_MODS}titleInfo/{NS_MODS}title"))
            rec["journals"] = [rec["journal"]] if rec["journal"] else []
            for idf in host.findall(f"{NS_MODS}identifier"):
                t = (idf.get("type") or "").lower()
                if t in ("issn", "eissn", "e-issn"):
                    v = norm_issn(idf.text)
                    if t == "issn":
                        rec["issn"] = v
                    else:
                        rec["eissn"] = v
            part = host.find(f"{NS_MODS}part")
            if part is not None:
                for d in part.findall(f"{NS_MODS}detail"):
                    num = clean(d.findtext(f"{NS_MODS}number"))
                    if d.get("type") == "volume":
                        rec["volume"] = num
                    elif d.get("type") == "issue":
                        rec["issue"] = num
                    elif d.get("type") in ("article", "articlenumber", "article-number"):
                        rec["article_no"] = num
                ext = part.find(f"{NS_MODS}extent")
                if ext is not None:
                    rec["spage"] = clean(ext.findtext(f"{NS_MODS}start"))
                    rec["epage"] = clean(ext.findtext(f"{NS_MODS}end"))
        rec["doc_type"] = clean(m.findtext(f"{NS_MODS}genre")) or "article"
        recs.append(rec)
    tok, size = oai_token(root)
    return recs, tok, size


def parse_isam(body: bytes):
    root = xml_root(body)
    err = oai_check_error(root)
    if err:
        if err[0] == "noRecordsMatch":
            return [], None, None
        raise ValueError(f"OAI hata {err}")
    recs = []
    for r in root.iter(f"{NS_OAI}record"):
        h = r.find(f"{NS_OAI}header")
        ident = h.findtext(f"{NS_OAI}identifier") or ""
        sid = ident.split(":", 2)[-1]          # 123456789/245895
        rec = blank_rec("isam", sid)
        if h.get("status") == "deleted":
            rec["in_scope"], rec["scope_note"] = 0, "silinmiş kayıt"
            recs.append(rec)
            continue
        f: dict[str, list[str]] = {}
        for fe in r.iter(f"{NS_DIM}field"):
            k = fe.get("element") + ("." + fe.get("qualifier") if fe.get("qualifier") else "")
            v = clean(fe.text)
            if v:
                f.setdefault(k, []).append(v)
        g = lambda k: (f.get(k) or [None])[0]
        rec["title"] = g("title")
        rec["titles"] = (f.get("title") or []) + (f.get("title.alternative") or [])
        rec["lang"] = g("language.iso")
        rec["authors"] = [list(split_name(a)) for a in f.get("contributor.author", [])]
        rec["pub_date"] = g("date.issued") or g("coverage.temporal")
        rec["year"] = year_of(rec["pub_date"])
        rec["journals"] = f.get("relation.journal", [])
        rec["journal"] = g("relation.journal")
        rec["volume"] = g("identifier.volume")
        rec["issue"] = g("identifier.issue")
        rec["spage"], rec["epage"] = parse_pages(g("identifier.page"))
        rec["url"] = g("identifier.uri")
        for k in ("identifier.doi", "identifier.other"):
            for v in f.get(k, []):
                if norm_doi(v):
                    rec["doi"] = norm_doi(v)
        for k in ("identifier.issn", "identifier.eissn"):
            if g(k):
                rec["issn" if k.endswith(".issn") else "eissn"] = norm_issn(g(k))
        rec["doc_type"] = g("type")
        rec["extra"] = {"citation": g("identifier.citation"), "publisher": g("publisher"),
                        "ispartof": f.get("relation.ispartof"), "book": g("relation.book")}
        if not rec["journal"]:
            rec["in_scope"] = 0
            rec["scope_note"] = "dergi bilgisi yok" + (" (kitap içi bölüm)" if g("relation.book") else "")
        recs.append(rec)
    tok, size = oai_token(root)
    return recs, tok, size


def parse_trdizin(body: bytes):
    d = json.loads(body)
    hits = d.get("hits", {})
    total = (hits.get("total") or {}).get("value")
    recs = []
    for h in hits.get("hits", []):
        s = h.get("_source", {})
        rec = blank_rec("trdizin", s.get("id") or h.get("_id"))
        lang_map = {"TUR": "tr", "ENG": "en", "GER": "de", "FRE": "fr", "ARA": "ar",
                    "RUS": "ru", "ITA": "it", "SPA": "es", "KUR": "ku", "AZE": "az", "KAZ": "kk"}
        rec["lang"] = lang_map.get(s.get("language"), (s.get("language") or "").lower() or None)
        titles = [(a.get("language"), clean(a.get("title"))) for a in (s.get("abstracts") or [])]
        titles = [(l, t) for l, t in titles if t]
        rec["titles"] = [t for _, t in titles]
        orig = [t for l, t in titles if l == s.get("language")]
        rec["title"] = orig[0] if orig else (titles[0][1] if titles else clean(s.get("orderTitle")))
        auths = sorted([a for a in (s.get("authors") or []) if (a.get("duty") or "AUTHOR") == "AUTHOR"],
                       key=lambda a: a.get("order") or 0)
        for a in auths:
            fam, giv = split_name(a.get("inPublicationName") or a.get("name") or "")
            rec["authors"].append([smart_case(fam), " ".join(smart_case(w) if len(w) > 2 else w
                                                             for w in giv.split(" ")).strip()])
        j = s.get("journal") or {}
        rec["journal"] = clean(j.get("name"))
        rec["journals"] = [rec["journal"]] if rec["journal"] else []
        rec["issn"] = norm_issn(j.get("issn"))
        rec["eissn"] = norm_issn(j.get("eissn"))
        iss = s.get("issue") or {}
        rec["volume"] = clean(iss.get("volume"))
        rec["issue"] = clean(iss.get("number"))
        rec["year"] = year_of(iss.get("year")) or year_of(s.get("publicationYear"))
        months = iss.get("month") or []
        try:
            mo = int(months[0]) if months else None
            rec["month"] = mo if mo and 1 <= mo <= 12 else None
        except (ValueError, TypeError):
            pass
        rec["pub_date"] = clean(iss.get("publishDate")) or (str(rec["year"]) if rec["year"] else None)
        rec["spage"] = clean(s.get("startPage"))
        rec["epage"] = clean(s.get("endPage"))
        rec["doi"] = norm_doi(s.get("doi"))
        rec["url"] = f"https://search.trdizin.gov.tr/tr/yayin/detay/{rec['source_id']}"
        rec["doc_type"] = f"{s.get('docType')}/{s.get('publicationType')}"
        rec["extra"] = {"journal_id": j.get("id"), "issue_id": iss.get("id"),
                        "special": iss.get("isSpecial"), "retracted": s.get("retreat")}
        if s.get("docType") != "PAPER" or s.get("publicationType") in TRDIZIN_OUT_OF_SCOPE:
            rec["in_scope"], rec["scope_note"] = 0, f"yayın türü {rec['doc_type']}"
        recs.append(rec)
    return recs, total


# ---------------------------------------------------------------------------
# Eşleştirme ve birleştirme
# ---------------------------------------------------------------------------
def rec_title_keys(titles: list[str]) -> set[str]:
    return {fold(t)[:24] for t in titles if len(fold(t)) >= 8}


def add_keys(conn, aid: int, rec: dict):
    rows = []
    for k in rec_title_keys(rec["titles"] or ([rec["title"]] if rec["title"] else [])):
        rows.append(("t", k, aid))
    sp = norm_page(rec["spage"])
    if rec["year"] and sp:
        for v in {rec["issn"], rec["eissn"]} - {None}:
            rows.append(("isp", f"{v}|{rec['year']}|{sp}", aid))
        for j in rec["journals"] or []:
            jk = journal_key(j)
            if jk:
                rows.append(("jsp", f"{jk[:30]}|{rec['year']}|{sp}", aid))
    if rec["doi"]:
        rows.append(("doi", rec["doi"], aid))
    conn.executemany("INSERT OR IGNORE INTO match_key(kind,key,article_id) VALUES (?,?,?)", rows)


def load_article_view(conn, aid: int) -> dict:
    """Makaleye bağlı bütün kaynak kayıtlarından karşılaştırma görünümü."""
    rows = conn.execute("SELECT titles,title,authors,journals,issn,eissn,year,spage,doi,volume,issue,epage,source "
                        "FROM source_record WHERE article_id=?", (aid,)).fetchall()
    v = dict(titles=set(), surnames=set(), journals=set(), issns=set(), years=set(), spages=set(), dois=set(),
             volumes=set(), issues=set(), epages=set(), sources=set(), first_names=[], all_names=set())
    for titles, title, authors, journals, issn, eissn, year, spage, doi, volume, issue, epage, src in rows:
        v["sources"].add(src)
        if volume and norm_vol(volume):  # "0": yer tutucu
            v["volumes"].add(norm_vol(volume))
        if issue and norm_num(issue):
            v["issues"].add(norm_num(issue))
        if norm_page(epage):
            v["epages"].add(norm_page(epage))
        for t in json.loads(titles or "[]") + ([title] if title else []):
            v["titles"].add(t)
        a = json.loads(authors or "[]")
        if a:
            v["surnames"].add(fold(a[0][0]))
            v["first_names"].append(a[0])
            for x in a:
                v["all_names"].update(w for w in fold_words(" ".join(re.sub(r"[-.]", " ", y or "") for y in x[:2])) if len(w) >= 3)
        for j in json.loads(journals or "[]"):
            v["journals"].add(journal_key(j))
        v["issns"].update(x for x in (issn, eissn) if x)
        if year:
            v["years"].add(year)
        if norm_page(spage):
            v["spages"].add(norm_page(spage))
        if doi:
            v["dois"].add(doi)
    meta = conn.execute("SELECT doi,doi_status,year FROM article WHERE id=?", (aid,)).fetchone()
    v["verified_doi"] = meta[0] if meta and meta[1] == DOI_OK else None
    if meta and meta[2]:
        v["years"].add(meta[2])  # dergi arşivinden düzeltilmiş yıl
    return v


_ROMAN_VAL = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}


def roman_to_int(s: str) -> int | None:
    s = s.upper()
    if not s or not ROMAN_RE.match(s):
        return None
    total = 0
    for i, ch in enumerate(s):
        v = _ROMAN_VAL[ch]
        total += -v if i + 1 < len(s) and _ROMAN_VAL[s[i + 1]] > v else v
    return total


def norm_num(x) -> str:
    """Cilt/sayı karşılaştırması: boşluksuz, baştaki sıfırsız, Romen rakamı sayıya çevrilmiş ("XXI" = "21")."""
    s = re.sub(r"\s+", "", str(x)).lstrip("0").lower()
    r = roman_to_int(s)
    if not r:
        # "XXI/Güz", "VIII(Özel)": baştaki Romen rakamı
        m = re.match(r"([ivxlcdm]+)(?![a-zçğıöşü])", s)
        r = roman_to_int(m.group(1)) if m else None
        if r:
            return str(r) + s[m.end():]
    return str(r) if r else s


def norm_vol(x) -> str:
    """Cilt karşılaştırması: içindeki ilk sayı ("21/güz" -> "21", "cilt5" -> "5"); sayı yoksa norm_num."""
    n = norm_num(x)
    m = re.search(r"\d+", n)
    return m.group(0) if m else n


def issue_set(x) -> set[int]:
    """Sayının kapsadığı sayılar: "3-4" -> {3, 4}, "7-8-9-10" / "7-10" -> {7..10}, "22 [Bahar 2025]" -> {22},
    "1-3supl" -> {1, 2, 3}. Sayı biçimi tanınmazsa boş küme."""
    m = re.match(r"(\d+)((?:[-/–](\d+))*)", norm_num(x))
    if not m:
        return set()
    nums = [int(n) for n in re.findall(r"\d+", m.group(0))]
    lo, hi = min(nums), max(nums)
    return set(range(lo, hi + 1)) if hi - lo <= 12 else set(nums)


def issue_compat(x, others) -> bool:
    """Sayı, öteki tarafın sayılarından biriyle aynı ya da kapsamı kesişiyor ("3-4" ile "3")."""
    n = norm_num(x)
    if n in others:
        return True
    a = issue_set(x)
    return bool(a) and any(a & issue_set(o) for o in others)


def score_candidate(rec: dict, v: dict) -> tuple[float, dict]:
    titles = rec["titles"] or ([rec["title"]] if rec["title"] else [])
    t = best_title_sim(titles, list(v["titles"]))
    y = rec["year"]
    dy = min((abs(y - x) for x in v["years"]), default=None) if y else None
    author = bool(rec["authors"]) and (fold(rec["authors"][0][0]) in v["surnames"] or
                                       any(same_person(rec["authors"][0], x) for x in v["first_names"]))
    first_tokens = {w for w in fold_words(" ".join(re.sub(r"[-.]", " ", y or "") for y in rec["authors"][0][:2]))
                    if len(w) >= 3} if rec["authors"] else set()
    author_any = bool(first_tokens & v["all_names"])
    if not author_any and rec["authors"]:
        # Ters yön: adayın ilk yazarı bu kaydın yazar listesinde (kaynaklardan biri ilk yazarı atlamış)
        mine = {fold(a[0]) for a in rec["authors"] if a and a[0]}
        author_any = bool(v["surnames"] & mine)
    issn_hit = bool({rec["issn"], rec["eissn"]} - {None} & v["issns"])
    jk = {journal_key(j) for j in rec["journals"] or []}
    j_hit = any(a and b and (a == b or difflib.SequenceMatcher(None, a, b).ratio() >= 0.85)
                for a in jk for b in v["journals"])
    venue = issn_hit or j_hit
    sp_r, ep_r = norm_page(rec["spage"]), norm_page(rec["epage"])
    pages = bool(sp_r) and sp_r in v["spages"]
    endp = bool(ep_r) and ep_r in v["epages"]
    # Çelişen kanıt: iki tarafta da bilinen ve farklı olan alanlar
    veto = []
    rvol = norm_vol(rec["volume"]) if rec["volume"] else ""
    riss = norm_num(rec["issue"]) if rec["issue"] else ""
    # Cilt yerine yıl yazılmışsa ("2003") öteki taraftaki cilt numarasıyla karşılaştırılamaz
    yearish = lambda n: n.isdigit() and 1900 <= int(n) <= 2100
    vols_cmp = {x for x in v["volumes"] if not yearish(x)}
    if rvol and not yearish(rvol) and vols_cmp and rvol not in vols_cmp:
        veto.append("cilt")
    if riss and v["issues"] and not issue_compat(rec["issue"], v["issues"]):
        veto.append("sayı")
    if sp_r and v["spages"] and not pages:
        veto.append("sayfa")
    if rec["authors"] and v["surnames"] and not author and not author_any:
        veto.append("yazar")
    if rec["authors"] and not v["surnames"] or v["surnames"] and not rec["authors"]:
        veto.append("yazar-bir-tarafta-yok")
    same_source = rec["source"] in v["sources"]
    no_authors = not rec["authors"] and not v["surnames"]
    pclose = bool(sp_r and sp_r.isdigit() and any(x and x.isdigit() and abs(int(x) - int(sp_r)) <= 3
                                                  for x in v["spages"]))
    vol_ok = bool(rvol) and rvol in v["volumes"]
    iss_ok = bool(riss) and issue_compat(rec["issue"], v["issues"])
    no_vol = not rvol and not v["volumes"]
    # Yıl farkı DergiPark'ın yükleme tarihinden: DergiPark tarafının yılı ötekinden sonra (eski sayılar sonradan yüklenir)
    dp_late = bool(y and v["years"]) and (
        (rec["source"] == "dergipark" and "dergipark" not in v["sources"] and y > max(v["years"])) or
        (rec["source"] != "dergipark" and v["sources"] == {"dergipark"} and y < min(v["years"])))
    # Özel sayı / ek: sayı adı numara değil ("Özel Sayı", "ek", "ICOAEF Özel Sayı", "-")
    special = lambda n: not re.search(r"\d", n or "") or bool(re.search(r"özel|ozel|special|suppl|ek\b|ek$", n or ""))
    iss_special = bool(riss and v["issues"]) and (special(riss) or any(special(x) for x in v["issues"]))
    return t, dict(dp_late=dp_late, iss_special=iss_special, title=round(t, 3), dy=dy, author=author or author_any, venue=venue, pages=pages, endp=endp,
                   veto=veto, same_source=same_source, no_authors=no_authors, vol=vol_ok, iss=iss_ok,
                   pclose=pclose, no_vol=no_vol)


def decide(t: float, f: dict) -> str:
    """'merge', 'review' veya 'new'. Çelişen alan varsa otomatik birleştirme yapılmaz."""
    dy = f["dy"]
    support = sum([f["author"], f["venue"], f["pages"]])
    hard_veto = [x for x in f["veto"] if x != "yazar-bir-tarafta-yok"]
    # Güçlü kanıt: başlık ≥ 0,97, ilk yazar aynı kişi, ilk ve son sayfa birebir. Bu durumda tek bir biçim farkı
    # (yalnız cilt ya da yalnız sayı; öteki tutuyor) ya da en çok iki yıllık fark (cilt ve sayı tutuyorsa) birleştirir.
    strong = t >= 0.97 and f["author"] and f["pages"] and f["endp"]
    if strong:
        if hard_veto == ["cilt"] and f.get("iss") and ((dy or 0) <= 1 or f.get("dp_late")):
            return "merge"
        if hard_veto == ["sayı"] and f.get("vol") and ((dy or 0) <= 1 or f.get("dp_late")):
            return "merge"
        # Yalnız sayı adı farklı ve biri özel sayı / ek: aynı makale (sayı farkı işaretlenir)
        if (hard_veto == ["sayı"] and f.get("iss_special") and f["venue"] and (f.get("vol") or f.get("no_vol"))
                and (dy or 0) <= 1):
            return "merge"
        if not hard_veto and dy is not None and dy <= 2 and (f.get("vol") or f.get("iss") or f["venue"]):
            return "merge"
        # Cilt ve sayı da tutuyorsa yıl farkı (DergiPark yükleme tarihi) birleştirmeyi engellemez
        if not hard_veto and f.get("vol") and f.get("iss"):
            return "merge"
    # Yalnız sayfa biraz farklı: ilk sayfa en çok 3 sayfa kaymış ya da son sayfa aynı; cilt/sayı tutuyor
    if (t >= 0.97 and f["author"] and hard_veto == ["sayfa"] and (f.get("pclose") or f["endp"])
            and (f.get("vol") or f.get("iss")) and (dy or 0) <= 1):
        return "merge"
    if not f["same_source"] and t >= 0.97 and f["author"] and f.get("iss") and f["pages"] and f["endp"] and not hard_veto:
        # İlk ve son sayfa, sayı, başlık, ilk yazar birebir: yıl farkı (eski sayının DergiPark'a yükleme tarihi)
        # ya da derginin ad değiştirmesi (dergi adı tutmuyor) birleştirmeyi engellemez.
        return "merge"
    if (not f["same_source"] and t >= 0.99 and f["author"] and f["venue"] and dy == 0 and hard_veto == ["sayfa"]
            and f.get("iss") and (f.get("vol") or f.get("no_vol"))):
        # Aynı dergi, yıl, sayı, başlık, yazar; yalnız sayfa farklı: aynı makale, sayfa farkı işaretlenir (PDF'le çözülür)
        return "merge"
    # Başlık, ilk yazar, dergi, cilt ve sayı tutuyor, çelişen alan yok (sayfa bir tarafta eksik): aynı makale;
    # yıl farkı DergiPark'ın arşivle doğrulanmamış (yükleme) tarihidir.
    if (t >= 0.97 and f["author"] and f["venue"] and not hard_veto and f.get("iss")
            and (f.get("vol") or (f.get("no_vol") and (dy or 0) <= 1)) and not f["same_source"]):
        return "merge"
    # Başlık, ilk yazar, dergi ve sayı tutuyor, çelişen alan yok; yalnız DergiPark'ın yılı sonra (yükleme tarihi):
    # aynı makale, yıl öteki kaynaktan gelir (arşivle doğrulanmamış DergiPark yılı rebuild_article'da sayılmaz).
    if (not f["same_source"] and t >= 0.99 and f["author"] and f["venue"] and f.get("iss") and not hard_veto
            and f.get("dp_late")):
        return "merge"
    if f["same_source"]:
        # Aynı kaynak aynı makaleyi iki kez listelemiş (İSAM'da sık): başlık birebir, yıl, yazar, dergi, sayı aynı
        if t >= 0.999 and dy == 0 and f["author"] and f["venue"] and f.get("iss") and not f["veto"]:
            return "merge"
        # Aynı kaynakta farklı kimlikli iki kayıt: yalnız her şey tutuyorsa gerçek tekrar sayılır
        if t >= 0.97 and dy == 0 and f["author"] and f["venue"] and f["pages"] and not f["veto"]:
            return "merge"
        # İki tarafta da yazarsız (imzasız) kayıt: başlık, yıl, dergi, ilk ve son sayfa birebir
        if f.get("no_authors") and t >= 0.99 and dy == 0 and f["venue"] and f["pages"] and f["endp"] and not f["veto"]:
            return "merge"
        return "review" if t >= 0.90 and not hard_veto else "new"
    if hard_veto:
        return "review" if t >= 0.95 and support >= 2 and len(hard_veto) == 1 else "new"
    if dy is not None and dy > 1:
        return "review" if t >= 0.95 and support >= 2 else "new"
    if t >= 0.97 and support >= 2:
        return "merge"
    if t >= 0.97 and support >= 1 and dy is not None and dy <= 1 and not f["veto"]:
        return "merge"
    if t >= 0.90 and dy == 0 and support >= 2:
        return "merge"
    # Farklı dilde başlık: aynı dergi + yıl + ilk ve son sayfa + ilk yazar
    if dy == 0 and f["venue"] and f["pages"] and f["endp"] and f["author"]:
        return "merge" if t >= 0.30 else "review"
    if t >= 0.80 and support >= 1:
        return "review"
    return "new"


def find_match(conn, rec: dict) -> tuple[int | None, str, float, list]:
    """(article_id | None, yöntem, skor, belirsiz adaylar)."""
    # 1) DOI
    if rec["doi"]:
        ids = [r[0] for r in conn.execute("SELECT article_id FROM match_key WHERE kind='doi' AND key=?",
                                          (rec["doi"],))]
        for aid in ids:
            v = load_article_view(conn, aid)
            t, f = score_candidate(rec, v)
            # Aynı DOI ama bambaşka başlık -> birleştirme, denetime gönder
            if t >= 0.5 or (f["dy"] == 0 and (f["author"] or f["pages"])):
                return aid, "doi", t, []
            return None, "doi-baslik-uyusmazligi", t, [(aid, t, f)]
    # 2) Bloklama anahtarlarıyla adaylar
    cand: set[int] = set()
    titles = rec["titles"] or ([rec["title"]] if rec["title"] else [])
    for k in rec_title_keys(titles):
        cand.update(r[0] for r in conn.execute("SELECT article_id FROM match_key WHERE kind='t' AND key=?", (k,)))
    sp = norm_page(rec["spage"])
    if rec["year"] and sp:
        for yy in (rec["year"] - 1, rec["year"], rec["year"] + 1):
            for v in {rec["issn"], rec["eissn"]} - {None}:
                cand.update(r[0] for r in conn.execute(
                    "SELECT article_id FROM match_key WHERE kind='isp' AND key=?", (f"{v}|{yy}|{sp}",)))
            for j in rec["journals"] or []:
                jk = journal_key(j)
                if jk:
                    cand.update(r[0] for r in conn.execute(
                        "SELECT article_id FROM match_key WHERE kind='jsp' AND key=?", (f"{jk[:30]}|{yy}|{sp}",)))
    best = None
    reviews = []
    for aid in list(cand)[:200]:
        v = load_article_view(conn, aid)
        # Farklı doğrulanmış DOI'ler -> asla birleştirme
        if rec["doi"] and v["dois"] and rec["doi"] not in v["dois"]:
            continue
        t, f = score_candidate(rec, v)
        d = decide(t, f)
        if d == "merge" and (best is None or t > best[1]):
            best = (aid, t, f)
        elif d == "review":
            reviews.append((aid, t, f))
    if best:
        return best[0], "kunye", best[1], [r for r in reviews if r[0] != best[0]]
    return None, "yeni", 0.0, reviews


# ---------------------------------------------------------------------------
# Makale kaydını kaynaklardan yeniden üretme + İSNAD 2 künyesi
# ---------------------------------------------------------------------------
PRIORITY = {"crossref": 0, "dergipark": 1, "trdizin": 2, "isam": 3}


QUOTE_PAIRS = [("“", "”"), ('"', '"'), ("‘", "’"), ("'", "'"), ("«", "»")]


def isnad_title(t: str) -> str:
    """Başlığı saran tırnakları kaldırır; iç çift tırnakları tek tırnağa çevirir (İSNAD)."""
    t = t.strip()
    changed = True
    while changed and len(t) > 2:
        changed = False
        for o, c in QUOTE_PAIRS:
            if t.startswith(o) and t.endswith(c) and t.count(o) + t.count(c) <= (2 if o != c else 2):
                t, changed = t[len(o):-len(c)].strip(), True
    t = t.replace("“", "‘").replace("”", "’")
    t = re.sub(r'"([^"]+)"', r"‘\1’", t)
    return t


def fmt_isnad2(a: dict) -> str:
    authors = a["authors"] or []
    parts = []
    def nm(x):
        fam, giv = x[0], x[1]
        return f"{fam}, {giv}" if giv else fam
    if len(authors) >= 3:
        head = nm(authors[0]) + " vd."
    elif authors:
        head = " – ".join(nm(x) for x in authors)
    else:
        head = ""
    if head:
        parts.append(head if head.endswith(".") else head + ".")
    title = isnad_title(a["title"] or "")
    title_s = f"“{title}”" + ("" if title[-1:] in "?!." else ".")
    parts.append(title_s)
    for abbr, name in a.get("contrib") or []:  # yazarsız eserde çeviren/hazırlayan vb. başlıktan sonra
        parts.append(f"{abbr} {name}" + ("" if name.endswith(".") else "."))
    vi = ""
    if a["volume"] and a["issue"]:
        vi = f"{a['volume']}/{a['issue']}"
    elif a["volume"] or a["issue"]:
        vi = a["volume"] or a["issue"]
    date = ""
    if a["year"]:
        if a.get("month"):
            date = f"{TR_MONTHS[a['month'] - 1]} {a['year']}"
        elif a.get("month_name"):
            date = f"{a['month_name']} {a['year']}"
        else:
            date = str(a["year"])
    j = a["journal"] or ""
    seg = j
    if vi:
        seg += f" {vi}"
    if date:
        seg += f" ({date})"
    pages = ""
    if a["spage"] and a["epage"] and a["epage"] != a["spage"]:
        pages = f"{a['spage']}-{a['epage']}"
    elif a["spage"]:
        pages = a["spage"]
    elif a["article_no"]:
        pages = a["article_no"]
    if pages:
        seg += f", {pages}"
    parts.append(seg + ".")
    s = " ".join(p for p in parts if p)
    if a["doi_status"] == DOI_OK and a["doi"]:
        s += f" https://doi.org/{a['doi']}"
    return s


AFFIL_RE = re.compile(r"\b(univ|universit|üniversite|department|faculty|fakülte|hospital|hastane|institute|"
                      r"enstitü|school|college|klinik|clinic|center|centre|merkez|laborator|ministry|bakanl|municipal|belediye|"
                      r"müdürlüğ|mudurlug|directorate)", re.I)


def same_person(a: list, b: list) -> bool:
    """İki kaynaktaki ilk yazar aynı kişi mi: ad ve soyadı sözcüklerinden biri (en az 3 harf) ortaksa evet.
    ("Bozkurt Uzan" ~ "Uzan", "van Leeuwen" ~ "Leeuwen", ad/soyad yer değiştirmiş Crossref kaydı)."""
    wa = {w for w in fold_words(" ".join(re.sub(r"[-.]", " ", x or "") for x in a[:2])) if len(w) >= 3}
    wb = {w for w in fold_words(" ".join(re.sub(r"[-.]", " ", x or "") for x in b[:2])) if len(w) >= 3}
    return bool(wa & wb) or not wa or not wb


def crossref_view(meta: dict) -> dict:
    """doi_check.meta (Crossref) -> ortak alanlar."""
    r = blank_rec("crossref", meta.get("DOI", ""))
    r["title"] = clean((meta.get("title") or [None])[0])
    r["titles"] = [clean(t) for t in (meta.get("title") or []) + (meta.get("original-title") or []) if clean(t)]
    for au in meta.get("author") or []:
        if au.get("family") or au.get("given"):
            fam, giv = clean(au.get("family")) or "", clean(au.get("given")) or ""
            if AFFIL_RE.search(f"{fam} {giv}"):
                continue  # yazar yerine girilmiş kurum adı
            r["authors"].append([fam, giv])
        elif au.get("name") and not AFFIL_RE.search(au["name"]):
            r["authors"].append([clean(au["name"]), ""])
    r["journal"] = clean((meta.get("container-title") or [None])[0])
    r["journals"] = [r["journal"]] if r["journal"] else []
    for it in meta.get("issn-type") or []:
        if it.get("type") == "print":
            r["issn"] = norm_issn(it.get("value"))
        elif it.get("type") == "electronic":
            r["eissn"] = norm_issn(it.get("value"))
    if not r["issn"] and not r["eissn"] and meta.get("ISSN"):
        r["issn"] = norm_issn(meta["ISSN"][0])
    r["volume"] = clean(meta.get("volume"))
    r["issue"] = clean(meta.get("issue"))
    r["spage"], r["epage"] = parse_pages(meta.get("page"))
    r["article_no"] = clean(meta.get("article-number"))
    ji = meta.get("journal-issue") or {}
    dp = None
    for k in ("published-print", "published-online"):
        dp = ((ji.get(k) or {}).get("date-parts") or [[None]])[0]
        if dp and dp[0]:
            break
    if not dp or not dp[0]:
        dp = ((meta.get("issued") or {}).get("date-parts") or [[None]])[0]
    if dp and dp[0]:
        r["year"] = int(dp[0])
        r["month"] = int(dp[1]) if len(dp) > 1 and dp[1] else None
        r["pub_date"] = "-".join(f"{x:02d}" if i else str(x) for i, x in enumerate(dp) if x)
    r["doi"] = norm_doi(meta.get("DOI"))
    return r


def rebuild_article(conn, aid: int):
    rows = conn.execute("SELECT * FROM source_record WHERE article_id=? AND in_scope=1", (aid,)).fetchall()
    cols = [c[0] for c in conn.execute("SELECT * FROM source_record LIMIT 0").description]
    recs = []
    for row in rows:
        d = dict(zip(cols, row))
        for k in ("titles", "authors", "journals", "extra"):
            d[k] = json.loads(d[k] or ("{}" if k == "extra" else "[]"))
        recs.append(d)
    for d in recs:
        for k in ("volume", "issue"):
            if d.get(k) is not None and _nv(d[k]) == "":
                d[k] = None  # DergiPark'ın "0" yer tutucusu
        if d["source"] == "dergipark":
            y, mo, issn, eissn = dp_issue_info(conn, dp_slug(d["url"]), d["volume"], d["issue"])
            if y:
                d["year"], d["month"], d["_arch"] = y, mo, True
                d["pub_date"] = f"{y}-{mo:02d}" if mo else str(y)
            d["issn"] = d["issn"] or issn
            d["eissn"] = d["eissn"] or eissn
            if not d.get("spage") or re.fullmatch(r"0+", str(d["spage"])):
                pg = conn.execute("SELECT spage, epage FROM dp_page WHERE source_id=? AND status='tamam'",
                                  (d["source_id"],)).fetchone()
                if pg:
                    d["spage"], d["epage"] = pg
        elif d["source"] == "isam":
            au, contrib, unsigned, mname = isam_responsibility((d["extra"] or {}).get("citation"))
            if not d["authors"] and au:
                d["authors"] = au
            d["_contrib"] = contrib if not d["authors"] else []
            d["_unsigned"] = unsigned and not d["authors"]
            d["_month_name"] = mname
    if not recs:
        conn.execute("UPDATE article SET n_sources=0, updated_at=? WHERE id=?", (now(), aid))
        return
    claimed = sorted({r["doi"] for r in recs if r["doi"]})
    # DOI seçimi ve durumu
    chosen, status, method, review = None, DOI_NONE, "kaynaklarda DOI yok", []
    cr = None
    checks = {d: conn.execute("SELECT status,agency,meta FROM doi_check WHERE doi=?", (d,)).fetchone()
              for d in claimed}
    all_titles = [t for r in recs for t in (r["titles"] or [r["title"]]) if t]
    ok_agency = []
    for d in claimed:
        c = checks[d]
        if c and c[0] == "var":
            meta = json.loads(c[2] or "{}")
            cv = crossref_view(meta) if c[1] == "Crossref" and meta else None
            sim = best_title_sim(all_titles, cv["titles"]) if cv and cv["titles"] else None
            ok_agency.append((d, c[1], cv, sim))
    good = [x for x in ok_agency if x[3] is None or x[3] >= 0.5]
    if good:
        chosen, agency, cr, _ = good[0]
        status, method = DOI_OK, f"kayıt ajansı ({agency})"
        if all(r["source"] == "crossref" for r in recs if r["doi"] == chosen):
            method = f"kayıt ajansı ({agency}; DOI künye eşleşmesiyle bulundu)"
        if any(r["source"] == "dergipark" and r["doi"] == chosen for r in recs):
            method += " + yayın kaydı (DergiPark)"
    elif ok_agency:
        chosen = ok_agency[0][0]
        status, method = DOI_PENDING, f"kayıt ajansında başlık uyuşmuyor ({ok_agency[0][1]})"
        review.append("doi-baslik-uyusmazligi")
    else:
        dp = [r["doi"] for r in recs if r["source"] == "dergipark" and r["doi"]]
        dp = [d for d in dp if not (checks.get(d) and checks[d][0] == "yok")]
        others = [d for d in claimed if not (checks.get(d) and checks[d][0] == "yok")]
        if dp:
            chosen, status, method = dp[0], DOI_OK, "yayın kaydı (DergiPark)"
        elif others:
            chosen, status, method = others[0], DOI_PENDING, "kaynakta var, ajansta denetlenmedi"
        elif claimed:
            status, method = DOI_NONE, "kaynaktaki DOI kayıt ajansında yok"
            review.append("doi-ajansta-yok")
    if len(set(claimed)) > 1:
        review.append("birden-fazla-doi")

    ordered = sorted(recs, key=lambda r: PRIORITY[r["source"]])
    if cr:
        ordered = [cr] + ordered

    def pick(field, srcs=None):
        for r in ordered:
            if srcs and r["source"] not in srcs:
                continue
            if r.get(field):
                return r[field], r["source"]
        return None, None

    a = {"doi": chosen, "doi_status": status}
    # Özgün başlık: DergiPark (dil eşleşmeli) > Crossref > TR Dizin > İSAM
    a["title"], tsrc = pick("title", ["dergipark"]) if any(r["source"] == "dergipark" for r in recs) else pick("title")
    if not a["title"]:
        a["title"], tsrc = pick("title")
    a["title_lang"] = next((r["lang"] for r in ordered if r["source"] == tsrc and r.get("lang")), None)
    # Başlık tamamen büyük harfse: başka kaynaktaki aynı başlığın düzgün yazımı, yoksa İSNAD harf kuralı
    a["title"] = squash(a["title"])
    case_note = None
    if is_all_caps(a["title"]):
        alts = [squash(t) for r in ordered for t in (list(r.get("titles") or []) + [r.get("title")])
                if t and not is_all_caps(t, 3)]
        alt = next((t for t in alts if title_sim(t, a["title"]) >= 0.97), None)
        if alt:
            a["title"] = alt
        else:
            a["title"], case_note = title_case(a["title"], a["title_lang"]), "baslik-harf-duzeltildi"
    # Yazarlar: yüksek öncelikli kaynak; büyük harfli adlar düzeltilir
    # Yazar önceliği: derginin kendi yayın kaydı (DergiPark) > Crossref > TR Dizin > İSAM. Crossref'te ad/soyadı
    # yer değiştirmiş ya da kurum adı girilmiş kayıtlar olduğu için DergiPark önde.
    auth_rank = {"dergipark": 0, "crossref": 1, "trdizin": 2, "isam": 3}
    auths = sorted(((r["source"], r["authors"]) for r in ordered if r.get("authors")), key=lambda x: auth_rank[x[0]])
    auth_list = auths[0][1] if auths else []
    # Öncelikli kaynak yazarların bir kısmını vermişse (DergiPark'ta çoğu zaman yalnız sorumlu yazar), bütün bu
    # yazarları içeren daha uzun liste (başka kaynaktan, kurum adı içermeyen) alınır.
    for _, lst in auths[1:]:
        if len(auth_list) < len(lst) <= 40 and all(any(same_person(p, q) for q in lst) for p in auth_list) and \
                not any(AFFIL_RE.search(" ".join(q[:2])) for q in lst):
            auth_list = lst
    a["authors"] = [list(fix_name_case(x[0], x[1] if len(x) > 1 else "")) for x in auth_list]
    a["contrib"], unsigned = [], False
    if not a["authors"]:
        a["contrib"] = next((r["_contrib"] for r in ordered if r.get("_contrib")), [])
        unsigned = any(r.get("_unsigned") for r in recs)
    # Dergi: büyük harfli olmayan yazım önde; yalnız büyük harf varsa harf kuralı
    jr = [(r["source"], squash(r["journal"])) for r in ordered if r.get("journal")]
    jr_nice = [x for x in jr if not x[1].isupper()]
    a["journal"] = (jr_nice or jr or [(None, None)])[0][1]
    if a["journal"] and is_all_caps(a["journal"], 3):
        a["journal"] = title_case(a["journal"])
    a["issn"], _ = pick("issn")
    a["eissn"], _ = pick("eissn")
    # Tarih: Crossref > TR Dizin (sayı yılı/ayı) > İSAM > DergiPark (dateIssued güvenilmez olabilir)
    # DergiPark dergi arşivindeki sayı tarihi (derginin kendi kaydı) en önde
    # Sonra TR Dizin (sayının yılı), Crossref (çoğu zaman çevrimiçi yayın tarihi), İSAM, DergiPark OAI tarihi.
    date_order = sorted(ordered, key=lambda r: -1 if r.get("_arch") else
                        {"trdizin": 0, "crossref": 1, "isam": 2, "dergipark": 3}[r["source"]])
    a["year"] = next((r["year"] for r in date_order if r.get("year")), None)
    # Çoğunluk: en az iki bağımsız kaynak aynı yılı söyleyip öteki tek kaynaksa çoğunluğun yılı alınır
    # (ör. arşiv 2025, Crossref ve TR Dizin 2026: aralık sonunda çıkıp ertesi yılın tarihini taşıyan sayı).
    by_year: dict[int, set] = {}
    for r in date_order:
        if r.get("year"):
            by_year.setdefault(r["year"], set()).add(r["source"])
    year_majority = False
    if len(by_year) > 1:
        ranked = sorted(by_year.items(), key=lambda kv: -len(kv[1]))
        if len(ranked[0][1]) >= 2 and len(ranked[0][1]) > len(ranked[1][1]):
            a["year"], year_majority = ranked[0][0], True
    a["month"] = next((r["month"] for r in date_order if r.get("year") == a["year"] and r.get("month")), None)
    a["pub_date"] = next((r["pub_date"] for r in date_order if r.get("pub_date") and r.get("year") == a["year"]), None)
    a["month_name"] = None
    if a["year"] and not a["month"]:
        a["month_name"] = next((r["_month_name"] for r in recs if r.get("_month_name") and r.get("year") == a["year"]),
                               None)
    for k in ("volume", "issue", "spage", "epage", "article_no"):
        a[k], _ = pick(k)
        a[k] = squash(a[k]) if isinstance(a[k], str) else a[k]
    # Cilt/sayı/sayfa: önce derginin kendi kaydı (DergiPark), sonra TR Dizin, Crossref, İSAM; iki ya da daha çok
    # bağımsız kaynak aynı değeri söylüyorsa çoğunluk. Crossref'in "volume15-issue1" biçimi ve "0" sayfa ayıklanır;
    # bir sayfalık fark küçük sayılır. Çözülemeyen fark "kaynak-farki-<alan>" işareti alır.
    field_rank = {"dergipark": 0, "trdizin": 1, "crossref": 2, "isam": 3}
    field_notes = []

    def cleanv(k, v):
        if v in (None, ""):
            return None
        v = squash(str(v))
        if re.fullmatch(r"0+", v):
            return None  # "0": yer tutucu (TR Dizin cilt/sayı, DergiPark sayfa)
        if k == "volume":
            m = re.fullmatch(r"(?i)vol(?:ume)?\.?\s*-?(\d+)(?:\s*-?\s*(?:issue|no|sayı)\.?\s*-?\s*\w+)?", v)
            v = m.group(1) if m else v
        elif k == "issue":
            m = re.fullmatch(r"(?i)(?:\d{4}\s*-\s*|vol(?:ume)?\.?\s*-?\d+\s*-?\s*)?(?:issue|no|sayı)?\.?\s*-?\s*(\d+)", v)
            v = m.group(1) if m else v
        return v
    yearish = lambda x: bool(re.fullmatch(r"(19|20)\d\d", x))
    for k in ("volume", "issue", "spage", "epage"):
        by: dict[str, list] = {}
        vals = [(r, cleanv(k, r.get(k))) for r in sorted(ordered, key=lambda r: field_rank[r["source"]])]
        if k == "volume" and any(v and not yearish(v) for _, v in vals):
            vals = [(r, None if v and yearish(v) else v) for r, v in vals]  # cilt yerine yıl yazılmış
        for r, v in vals:
            if not v:
                continue
            key = norm_vol(v) if k == "volume" else norm_num(v) if k == "issue" else norm_page(v)
            if not key:
                continue
            e = by.setdefault(key, [set(), v])
            e[0].add(r["source"])
        if not by:
            continue
        ranked = sorted(by.values(), key=lambda e: -len(e[0]))  # sıralama kararlı: eşitlikte öncelikli kaynak
        a[k] = ranked[0][1]
        if k in ("volume", "issue"):
            # Derginin kendi sayı arşivinde (tarihiyle) bulunan cilt/sayı: DergiPark kaydının değeri kesin
            arch = {norm_num(v): v for r in ordered if r["source"] == "dergipark" and r.get("_arch")
                    for v in [cleanv(k, r.get(k))] if v}
            if len(arch) == 1:
                a[k] = next(iter(arch.values()))
                continue
        if len(ranked) == 1 or (len(ranked[0][0]) >= 2 and len(ranked[0][0]) > len(ranked[1][0])):
            continue
        if k in ("spage", "epage") and all(e[1].isdigit() for e in ranked) and \
                max(int(e[1]) for e in ranked) - min(int(e[1]) for e in ranked) <= 1:
            continue
        field_notes.append(k)
    # PDF'teki basılı sayfa numaralarıyla çözülmüş sayfa farkı
    if "spage" in field_notes or "epage" in field_notes:
        pv = conn.execute("SELECT spage, epage FROM pg_verify WHERE article_id=? AND status='tamam'", (aid,)).fetchone()
        if pv:
            a["spage"], a["epage"] = pv[0], pv[1] or a["epage"]
            field_notes = [k for k in field_notes if k not in ("spage", "epage")]
    if a["issue"] and is_all_caps(a["issue"], 3):
        a["issue"] = title_case(a["issue"])
    # Sayfa ve cilt/sayı biçimi: "0" sayfa yer tutucusu boş; baştaki sıfırlar atılır ("044" -> "44");
    # kısaltılmış aralık açılır ("345-54" -> "345-354"); gerçekten ters aralıkta son sayfa düşer.
    for k in ("volume", "issue"):
        if isinstance(a[k], str) and re.fullmatch(r"0+\d+", a[k]):
            a[k] = str(int(a[k]))
    for k in ("spage", "epage"):
        if isinstance(a[k], str) and re.fullmatch(r"0+", a[k].strip()):
            a[k] = None
        elif isinstance(a[k], str) and re.fullmatch(r"0+\d+", a[k].strip()):
            a[k] = str(int(a[k]))  # "099" -> "99"
    page_note = None
    sp, ep = a["spage"], a["epage"]
    if sp and ep and sp.isdigit() and ep.isdigit() and int(ep) < int(sp):
        if len(ep) < len(sp) and int(sp[:len(sp) - len(ep)] + ep) >= int(sp):
            a["epage"] = sp[:len(sp) - len(ep)] + ep
        else:
            a["epage"], page_note = None, "sayfa-araligi-ters"
    a["iz"], _ = pick("iz")

    # Eksik alanlar
    missing = []
    if not a["authors"] and not (a["contrib"] or unsigned):
        missing.append("yazar")
    if not a["title"]:
        missing.append("başlık")
    if not a["journal"]:
        missing.append("dergi")
    if not a["year"]:
        missing.append("yıl")
    if not (a["volume"] or a["issue"]):
        missing.append("cilt/sayı")
    if not (a["spage"] or a["article_no"]):
        missing.append("sayfa/makale no")
    if not (a["issn"] or a["eissn"]):
        missing.append("ISSN")  # künye için gerekmez, kayıt için işaretlenir
    ready = int(not [m for m in missing if m != "ISSN"])

    # Kaynaklar arası farklar
    conflicts = {}
    allrecs = ordered

    def diff(field, normf=lambda x: x):
        vals = {}
        for r in allrecs:
            if r.get(field) not in (None, "", []):
                vals.setdefault(normf(r[field]), []).append(r["source"])
        if len(vals) > 1:
            conflicts[field] = {str(k): v for k, v in vals.items()}
    diff("year")
    diff("volume", norm_num)
    diff("issue", norm_num)
    diff("spage", norm_page)
    diff("epage", norm_page)
    diff("doi")
    diff("issn")
    if len({len(r["authors"]) for r in allrecs if r.get("authors")}) > 1:
        conflicts["yazar_sayısı"] = {r["source"]: len(r["authors"]) for r in allrecs if r.get("authors")}
    # İlk yazar çelişkisi: bir kaynağın ilk yazarı ötekinin yazar listesinde hiç yoksa (yalnız sıra farkı çelişki
    # değildir; sıra derginin kendi kaydından gelir). Kurum adı yazılmış "yazar" (Crossref) sayılmaz.
    named = [r for r in allrecs if r.get("authors") and not AFFIL_RE.search(" ".join(r["authors"][0][:2]))]

    def in_list(p, lst):
        return any(same_person(p, q) for q in lst)
    if any(not in_list(x["authors"][0], y["authors"]) and not in_list(y["authors"][0], x["authors"])
           for i, x in enumerate(named) for y in named[i + 1:]):
        conflicts["ilk_yazar"] = {r["source"]: r["authors"][0][0] for r in named}
    if "year" in conflicts:
        # Arşivle doğrulanmamış DergiPark OAI tarihi (çoğu zaman yükleme tarihi) başka kaynağın yılı varken çelişki sayılmaz
        trusted = {r["year"] for r in recs if r.get("year") and not (r["source"] == "dergipark" and not r.get("_arch"))}
        trusted |= {cr["year"]} if cr and cr.get("year") else set()
        ys = sorted(trusted) if trusted else [int(y) for y in conflicts["year"]]
        if len(ys) == 1:
            ys = ys * 2  # tek güvenilir yıl: fark yok
        # Çoğunlukla çözülmüş bir yıllık fark işaretlenmez (fark conflicts'te kalır)
        arch_year = any((r.get("_arch") or r["source"] == "trdizin") and r.get("year") == a["year"] for r in recs)
        # Çoğunlukla ya da derginin sayı arşiviyle çözülmüş bir yıllık fark işaretlenmez (fark conflicts'te kalır);
        # İSNAD'da yazılan yıl sayının yılıdır, Crossref'teki yıl çoğu zaman çevrimiçi yayın tarihidir.
        if max(ys) != min(ys) and not ((year_majority or arch_year) and max(ys) - min(ys) <= 1):
            review.append("yil-farki")
    if is_all_caps(a["title"]):
        review.append("baslik-buyuk-harf")
    if case_note:
        review.append(case_note)
    if page_note:
        review.append(page_note)
    for k in field_notes:
        review.append(f"kaynak-farki-{ {'volume': 'cilt', 'issue': 'sayi', 'spage': 'ilk-sayfa', 'epage': 'son-sayfa'}[k]}")
    if not a["authors"] and (a["contrib"] or unsigned):
        review.append("yazarsiz")
    open_rev = conn.execute("SELECT COUNT(*) FROM match_review WHERE (article_id=? OR candidate_id=?) AND status='açık'",
                            (aid, aid)).fetchone()[0]
    if open_rev:
        review.append("olasi-tekrar")
    a["isnad2"] = fmt_isnad2(a) if ready else None
    conn.execute("""UPDATE article SET doi=?, doi_status=?, doi_method=?, doi_claimed=?, title=?, title_lang=?,
        authors=?, journal=?, issn=?, eissn=?, pub_date=?, year=?, month=?, volume=?, issue=?, spage=?, epage=?,
        article_no=?, iz=?, isnad2=?, isnad_ready=?, missing=?, conflicts=?, review=?, n_sources=?, updated_at=?
        WHERE id=?""",
                 (chosen, status, method, json.dumps(claimed), a["title"], a["title_lang"],
                  json.dumps(a["authors"], ensure_ascii=False), a["journal"], a["issn"], a["eissn"],
                  a["pub_date"], a["year"], a["month"], a["volume"], a["issue"], a["spage"], a["epage"],
                  a["article_no"], a["iz"], a["isnad2"], ready, ",".join(missing),
                  json.dumps(conflicts, ensure_ascii=False) if conflicts else None,
                  ",".join(sorted(set(review))) or None, len({r["source"] for r in recs}), now(), aid))


def new_article(conn) -> int:
    cur = conn.execute("INSERT INTO article(created_at, updated_at) VALUES (?,?)", (now(), now()))
    aid = cur.lastrowid
    conn.execute("UPDATE article SET catalog_id=? WHERE id=?", (f"DKR{aid:07d}", aid))
    return aid


def store_record(conn, rec: dict, partition: str, page_no: int) -> str:
    """Kaynak kaydını yaz, eşleştir, makaleyi güncelle. Döner: 'yeni' | 'birleşti' | 'güncellendi' | 'kapsam-dışı'."""
    old = conn.execute("SELECT article_id FROM source_record WHERE source=? AND source_id=?",
                       (rec["source"], rec["source_id"])).fetchone()
    vals = dict(rec)
    for k in ("titles", "authors", "journals", "extra"):
        vals[k] = json.dumps(rec[k], ensure_ascii=False)
    cols = ["source", "source_id", "in_scope", "scope_note", "url", "doi", "iz", "title", "titles", "lang",
            "authors", "journal", "journals", "issn", "eissn", "pub_date", "year", "month", "volume", "issue",
            "spage", "epage", "article_no", "doc_type", "extra"]
    if old:
        conn.execute(f"UPDATE source_record SET {', '.join(c + '=?' for c in cols[2:])}, updated_at=? "
                     "WHERE source=? AND source_id=?",
                     [vals[c] for c in cols[2:]] + [now(), rec["source"], rec["source_id"]])
        aid = old[0]
        if aid:
            add_keys(conn, aid, rec)
            rebuild_article(conn, aid)
            return "güncellendi"
    else:
        conn.execute(f"INSERT INTO source_record({', '.join(cols)}, partition, page_no, fetched_at, updated_at) "
                     f"VALUES ({', '.join('?' * len(cols))},?,?,?,?)",
                     [vals[c] for c in cols] + [partition, page_no, now(), now()])
    if not rec["in_scope"]:
        return "kapsam-dışı"
    aid, method, score, reviews = find_match(conn, rec)
    result = "birleşti"
    if aid is None:
        aid = new_article(conn)
        result = "yeni"
    conn.execute("UPDATE source_record SET article_id=?, match_method=?, match_score=? WHERE source=? AND source_id=?",
                 (aid, method, round(score, 3), rec["source"], rec["source_id"]))
    for cand, t, f in reviews:
        if cand == aid:
            continue
        conn.execute("INSERT OR IGNORE INTO match_review(source,source_id,article_id,candidate_id,score,reason,created_at) "
                     "VALUES (?,?,?,?,?,?,?)", (rec["source"], rec["source_id"], aid, cand, round(t, 3),
                                                json.dumps(f, ensure_ascii=False), now()))
        rebuild_article(conn, cand)
    add_keys(conn, aid, rec)
    rebuild_article(conn, aid)
    if rec["source"] == "dergipark":
        conn.execute("UPDATE historical_link SET status='eşleşti', article_id=?, updated_at=? "
                     "WHERE dergipark_article=? AND status='bekliyor'", (aid, now(), rec["source_id"]))
    return result


# ---------------------------------------------------------------------------
# Aktarım (sayfa sayfa, kaldığı yerden)
# ---------------------------------------------------------------------------
DP_BASE = "https://dergipark.org.tr/api/public/oai/"
ISAM_BASE = "https://makale.isam.org.tr/server/oai/request"
TRD_BASE = "https://search.trdizin.gov.tr/api/defaultSearch/publication/"


def get_state(conn, source, partition):
    row = conn.execute("SELECT next_token,next_page,done,total,pages,records FROM harvest_state "
                       "WHERE source=? AND partition=?", (source, partition)).fetchone()
    if not row:
        conn.execute("INSERT INTO harvest_state(source,partition,updated_at) VALUES (?,?,?)",
                     (source, partition, now()))
        return dict(next_token=None, next_page=1, done=0, total=None, pages=0, records=0)
    return dict(zip(["next_token", "next_page", "done", "total", "pages", "records"], row))


def save_page(conn, raw, source, partition, page_no, url, body, recs, next_token, next_page, done, total):
    """Bir sayfayı tek işlemde kaydeder: kaynak kayıtları + eşleşme + ilerleme durumu."""
    counts = {"yeni": 0, "birleşti": 0, "güncellendi": 0, "kapsam-dışı": 0}
    conn.execute("BEGIN IMMEDIATE")
    try:
        for rec in recs:
            counts[store_record(conn, rec, partition, page_no)] += 1
        conn.execute("""UPDATE harvest_state SET next_token=?, next_page=?, done=?, total=COALESCE(?,total),
            pages=pages+1, records=records+?, updated_at=? WHERE source=? AND partition=?""",
                     (next_token, next_page, int(done), total, len(recs), now(), source, partition))
        conn.execute("INSERT INTO harvest_page(source,partition,page_no,request,n_records,n_new_articles,n_merged,"
                     "run_id,fetched_at) VALUES (?,?,?,?,?,?,?,?,?)",
                     (source, partition, page_no, url, len(recs), counts["yeni"], counts["birleşti"], RUN_ID, now()))
        conn.execute("COMMIT")
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    raw.execute("INSERT OR REPLACE INTO raw_page VALUES (?,?,?,?,?,?)",
                (source, partition, page_no, url, zlib.compress(body, 6), now()))
    raw.commit()
    return counts


def harvest_oai(conn, raw, source, pages: int, log=print, part: str = "tum", since: str | None = None):
    base, prefix, parser = ((DP_BASE, "oai_mods", parse_dergipark) if source == "dergipark"
                            else (ISAM_BASE, "dim", parse_isam))
    totals = {"yeni": 0, "birleşti": 0, "güncellendi": 0, "kapsam-dışı": 0, "sayfa": 0}
    for _ in range(pages):
        st = get_state(conn, source, part)
        if st["done"]:
            log(f"{source}: liste tamamlandı")
            break
        if st["next_token"]:
            url = f"{base}?verb=ListRecords&resumptionToken={urllib.parse.quote(st['next_token'], safe='')}"
        else:
            url = f"{base}?verb=ListRecords&metadataPrefix={prefix}" + (f"&from={since}" if since else "")
        try:
            _, body = http_get(conn, url)
            recs, tok, size = parser(body)
        except (AccessError, ET.ParseError, ValueError) as e:
            msg = str(e)
            if "badResumptionToken" in msg and st["next_token"]:
                # Süresi dolan token: baştan listele; kaynak kimliği tekil olduğundan tekrar oluşmaz.
                log(f"{source}: token geçersiz, liste baştan alınacak (kayıtlar tekrarlanmaz)")
                conn.execute("UPDATE harvest_state SET next_token=NULL WHERE source=? AND partition=?", (source, part))
                continue
            log_access(conn, url, getattr(e, "http", None), f"sayfa alınamadı: {msg[:200]}")
            log(f"{source}: ERİŞİM HATASI {msg[:200]}")
            if isinstance(e, AccessError):
                raise
            raise AccessError(url, None, f"yanıt ayrıştırılamadı: {msg[:150]}")
        page_no = st["pages"] + 1
        c = save_page(conn, raw, source, part, page_no, url, body, recs, tok, page_no + 1, tok is None,
                      int(size) if size and size.isdigit() else None)
        totals["sayfa"] += 1
        for k in c:
            totals[k] += c[k]
        log(f"{source} sayfa {page_no}: {len(recs)} kayıt, yeni {c['yeni']}, birleşen {c['birleşti']}, "
            f"güncellenen {c['güncellendi']}, kapsam dışı {c['kapsam-dışı']}")
        if tok is None:
            break
    return totals


def dp_update(conn, raw, log=print) -> dict:
    """Aylık güncelleme: DergiPark'a son aktarımdan bu yana eklenen/değişen kayıtlar (OAI `from`).
    Her güncelleme ayrı bir bölümdür: `artimli:<başlangıç günü>:<from>`. Yarım kalan bölüm kaldığı yerden sürer;
    yeni bölümün `from` günü bir önceki tamamlanan bölümün başlangıcından bir gün öncedir (örtüşme zararsız:
    kaynak kimliği tekil, kayıt güncellenir). Biten bölümde kaydı gelen dergilerin arşivi yeniden alınmak üzere
    işaretlenir ('yenile': eski arşiv yenisi gelene dek geçerli)."""
    row = conn.execute("SELECT partition FROM harvest_state WHERE source='dergipark' AND partition LIKE 'artimli:%' "
                       "AND done=0 ORDER BY partition LIMIT 1").fetchone()
    if row:
        part = row[0]
    else:
        last = conn.execute("SELECT MAX(substr(partition, 9, 10)) FROM harvest_state WHERE source='dergipark' "
                            "AND partition LIKE 'artimli:%' AND done=1").fetchone()[0]
        if not last:   # ilk güncelleme: tam aktarımın başladığı gün
            last = (conn.execute("SELECT MIN(fetched_at) FROM harvest_page WHERE source='dergipark' "
                                 "AND partition='tum'").fetchone()[0] or "")[:10]
        if not last:   # yayından artımlı (boş veritabanı): son yayımlanan güncellemenin başlangıç günü
            with open(ARTIMLI_STATE, encoding="utf-8") as fh:
                last = json.load(fh)["son_baslangic"]
        since = (dt.date.fromisoformat(last) - dt.timedelta(days=1)).isoformat()
        part = f"artimli:{dt.datetime.now(dt.timezone.utc).date().isoformat()}:{since}"
    since = part.split(":")[2]
    log(f"DergiPark güncellemesi {part} (from={since})")
    t = harvest_oai(conn, raw, "dergipark", 100_000, log, part=part, since=since)
    if conn.execute("SELECT done FROM harvest_state WHERE source='dergipark' AND partition=?", (part,)).fetchone()[0]:
        slugs = {dp_slug(u) for (u,) in conn.execute(
            "SELECT url FROM source_record WHERE source='dergipark' AND partition=? AND url IS NOT NULL", (part,))} - {None}
        conn.executemany("UPDATE dp_journal SET status='yenile' WHERE slug=? AND status='tamam'", [(x,) for x in slugs])
        conn.commit()
        log(f"DergiPark güncellemesi bitti: {t}; arşivi yenilenecek dergi {len(slugs)}")
    return t


def trdizin_years(conn):
    url = f"{TRD_BASE}?q=&order=publicationYear-DESC&page=1&limit=10&facet-documentType=PAPER"
    _, body = http_get(conn, url, accept="application/json")
    d = json.loads(body)
    aggs = d.get("aggregations", {})
    years = {}
    for k, v in aggs.items():
        if "year" in k.lower():
            buckets = v.get("buckets") or (v.get("values") or {}).get("buckets") or []
            for b in buckets:
                y = year_of(b.get("key"))
                if y:
                    years[y] = b.get("doc_count")
    return years, (d.get("hits", {}).get("total") or {}).get("value")


def harvest_trdizin(conn, raw, pages: int, log=print):
    totals = {"yeni": 0, "birleşti": 0, "güncellendi": 0, "kapsam-dışı": 0, "sayfa": 0}
    parts = [r[0] for r in conn.execute("SELECT partition FROM harvest_state WHERE source='trdizin'")]
    if not parts:
        years, total = trdizin_years(conn)
        if not years:
            # Yıl dağılımı alınamazsa makul aralık
            years = {y: None for y in range(dt.date.today().year + 1, 1899, -1)}
        conn.execute("BEGIN IMMEDIATE")
        for y in sorted(years, reverse=True):
            conn.execute("INSERT OR IGNORE INTO harvest_state(source,partition,total,updated_at) VALUES (?,?,?,?)",
                         ("trdizin", f"yil-{y}", years[y], now()))
        conn.execute("COMMIT")
        log(f"trdizin: {len(years)} yıl bölümü, toplam PAPER {total}")
    done_pages = 0
    while done_pages < pages:
        row = conn.execute("SELECT partition FROM harvest_state WHERE source='trdizin' AND done=0 "
                           "ORDER BY partition DESC LIMIT 1").fetchone()
        if not row:
            log("trdizin: bütün bölümler tamamlandı")
            break
        part = row[0]
        st = get_state(conn, "trdizin", part)
        y = part.split("-", 1)[1]
        p = st["next_page"]
        url = (f"{TRD_BASE}?q=&order=title-ASC&page={p}&limit=100&facet-documentType=PAPER"
               f"&facet-publication_year={y}")
        try:
            _, body = http_get(conn, url, accept="application/json")
            recs, total = parse_trdizin(body)
        except (AccessError, ValueError) as e:
            log(f"trdizin: ERİŞİM HATASI {str(e)[:200]}")
            raise
        done = (not recs) or (total is not None and p * 100 >= total)
        c = save_page(conn, raw, "trdizin", part, p, url, body, recs, None, p + 1, done, total)
        done_pages += 1
        totals["sayfa"] += 1
        for k in c:
            totals[k] += c[k]
        log(f"trdizin {part} sayfa {p}/{-(-(total or 0) // 100)}: {len(recs)} kayıt, yeni {c['yeni']}, "
            f"birleşen {c['birleşti']}, güncellenen {c['güncellendi']}, kapsam dışı {c['kapsam-dışı']}")
    return totals


# ---------------------------------------------------------------------------
# DOI doğrulama (Crossref; bulunamazsa doi.org Handle + RA)
# ---------------------------------------------------------------------------
# ---------------------------------------------------------------------------
# DergiPark dergi arşivleri: cilt/sayı -> yayın tarihi, dergi ISSN'i
# (OAI kaydındaki dateIssued bazen yükleme/gönderim tarihi; bazı kayıtlarda hiç yok.)
# ---------------------------------------------------------------------------
def dp_slug(url: str | None) -> str | None:
    m = re.search(r"/pub/([^/]+)/", url or "")
    return m.group(1) if m else None


def parse_dp_archive(body: bytes, slug: str):
    t = body.decode("utf-8", errors="replace")
    issn = re.search(r"(?<![eE]-)ISSN:\s*([0-9]{4}-?[0-9]{3}[0-9Xx])", t)
    eissn = re.search(r"[eE]-ISSN:\s*([0-9]{4}-?[0-9]{3}[0-9Xx])", t)
    rx = re.compile(r'rounded-full[^>]*>\s*<div[^>]*></div>\s*(\d{4})\s*</div>'
                    r'|href="/\w+/pub/' + re.escape(slug) + r'/issue/(\d+)"[^>]*>\s*([^<]+?)\s*</a>\s*'
                    r'(?:<span[^>]*>(.*?)</span>)?', re.S)
    year, out = None, []
    for m in rx.finditer(t):
        if m.group(1):
            year = int(m.group(1))
            continue
        label = squash(html.unescape(m.group(3)))
        dtxt = squash(html.unescape(re.sub("<[^>]+>", "", m.group(4) or ""))) or ""
        d = re.search(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", dtxt)
        vol = re.search(r"Cilt:\s*(.+?)(?=\s+Sayı:|$)", label)
        iss = re.search(r"Sayı:\s*(.+)$", label)
        y = int(d.group(3)) if d else year
        out.append(dict(issue_id=m.group(2), label=label, volume=vol.group(1).strip() if vol else None,
                        issue=iss.group(1).strip() if iss else None, year=y,
                        month=int(d.group(2)) if d and int(d.group(3)) == y else None,
                        day=int(d.group(1)) if d and int(d.group(3)) == y else None))
    return (norm_issn(issn.group(1)) if issn else None), (norm_issn(eissn.group(1)) if eissn else None), out


def harvest_dp_archive(conn, raw, limit: int = 0, log=print):
    have = {r[0] for r in conn.execute("SELECT slug FROM dp_journal WHERE status IN ('tamam','yok','dis-alan')")}
    slugs = sorted({dp_slug(u) for (u,) in conn.execute(
        "SELECT url FROM source_record WHERE source='dergipark' AND url IS NOT NULL")} - {None} - have)
    if limit:
        slugs = slugs[:limit]
    log(f"DergiPark arşivi: {len(slugs)} dergi alınacak ({len(have)} hazır)")
    n = 0
    for slug in slugs:
        url = f"https://dergipark.org.tr/tr/pub/{slug}/archive"
        try:
            code, body = http_get(conn, url, ok_404=True)
        except AccessError as e:
            dis = e.http in (301, 302, 303, 307, 308)
            conn.execute("INSERT OR REPLACE INTO dp_journal(slug,status,http,fetched_at,note) VALUES (?,?,?,?,?)",
                         (slug, "dis-alan" if dis else "hata", e.http, now(), e.url[:200] if dis else str(e)[:200]))
            if dis:
                continue
            log(f"  {slug}: ERİŞİM HATASI {str(e)[:120]}")
            continue
        if code != 200:
            conn.execute("INSERT OR REPLACE INTO dp_journal(slug,status,http,fetched_at) VALUES (?,?,?,?)",
                         (slug, "yok", code, now()))
            continue
        issn, eissn, issues = parse_dp_archive(body, slug)
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("DELETE FROM dp_issue WHERE slug=?", (slug,))
        conn.executemany("INSERT OR REPLACE INTO dp_issue VALUES (?,?,?,?,?,?,?,?)",
                         [(slug, i["issue_id"], i["label"], i["volume"], i["issue"], i["year"], i["month"], i["day"])
                          for i in issues])
        conn.execute("INSERT OR REPLACE INTO dp_journal(slug,status,issn,eissn,n_issues,http,fetched_at) "
                     "VALUES (?,?,?,?,?,?,?)", (slug, "tamam", issn, eissn, len(issues), code, now()))
        conn.execute("COMMIT")
        raw.execute("INSERT OR REPLACE INTO raw_page VALUES (?,?,?,?,?,?)",
                    ("dergipark-arsiv", slug, 1, url, zlib.compress(body, 6), now()))
        raw.commit()
        n += 1
        if n % 100 == 0:
            log(f"  {n}/{len(slugs)} dergi")
    log(f"DergiPark arşivi: {n} dergi alındı")
    return n


def _nv(x) -> str:
    s = fold(str(x)) if x not in (None, "") else ""
    s = re.sub(r"\b0+(\d)", r"\1", s)
    return "" if s in ("0",) else s


_DP_CACHE: dict = {}


def dp_issue_info(conn, slug: str | None, volume, issue):
    """(yıl, ay, issn, eissn) — dergi arşivinden; bulunamazsa None'lar."""
    if not slug:
        return None, None, None, None
    if slug not in _DP_CACHE:
        j = conn.execute("SELECT issn, eissn FROM dp_journal WHERE slug=? AND status IN ('tamam','yenile')",
                         (slug,)).fetchone()
        rows = conn.execute("SELECT volume, issue, year, month FROM dp_issue WHERE slug=?", (slug,)).fetchall()
        entry = (j, [(_nv(v), _nv(i), y, m) for v, i, y, m in rows])
        if not j:  # arşiv henüz alınmadı: önbelleğe koyma, sonra yeniden bak
            return None, None, None, None
        _DP_CACHE[slug] = entry
        if len(_DP_CACHE) > 5000:
            _DP_CACHE.pop(next(iter(_DP_CACHE)))
    j, rows = _DP_CACHE[slug]
    issn, eissn = (j or (None, None))
    v, i = _nv(volume), _nv(issue)
    if not (v or i):
        return None, None, issn, eissn
    c = [r for r in rows if r[0] == v and r[1] == i]
    if not c and not v:
        c = [r for r in rows if r[1] == i]
    if not c and v and not i:
        c = [r for r in rows if r[0] == v and not r[1]]
    years = {r[2] for r in c if r[2]}
    if len(years) != 1:
        return None, None, issn, eissn
    months = {r[3] for r in c}
    return years.pop(), (months.pop() if len(months) == 1 else None), issn, eissn


# ---------------------------------------------------------------------------
# DergiPark sayfa toplayıcısı: sayfası olmayan makalelerin sayfa aralığı makale sayfasından (meta) ya da
# PDF'in ilk sayfalarından (metin katmanı, yoksa OCR). Aralık PDF'in sayfa sayısıyla doğrulanmadan kabul edilmez.
# ---------------------------------------------------------------------------
_OCR = None


def _ocr(paths: list[str]) -> list[str]:
    global _OCR
    import subprocess
    if _OCR is None or _OCR.poll() is not None:
        _OCR = subprocess.Popen(["node", os.path.join(HERE, "ocr.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                stderr=subprocess.DEVNULL, text=True, bufsize=1)
    out = []
    for p in paths:
        _OCR.stdin.write(p + "\n")
        _OCR.stdin.flush()
        out.append(json.loads(_OCR.stdout.readline() or "{}").get("text", ""))
    return out


def pages_from_text(t1: str, t2: str, n: int) -> tuple[str, str, str] | None:
    """(ilk, son, yöntem) ya da None. n: PDF'in sayfa sayısı."""
    for m in re.finditer(r"(?<![\d/,])(\d{1,4})\s*[-–—.]\s*(\d{1,4})(?![\d/,%])", t1):
        a, b = int(m.group(1)), int(m.group(2))
        if a < 1 or b <= a or (1900 <= a <= 2100 and b <= 2100):
            continue
        if b - a + 1 in (n, n - 1):
            return str(a), str(b), "pdf-aralik"

    def edge_numbers(t):
        lines = [l.strip() for l in t.splitlines() if l.strip()]
        nums = set()
        for l in lines[:3] + lines[-3:]:
            for x in re.findall(r"(?<![\d.,/])(\d{1,4})(?![\d.,/%])", l):
                if not (1900 <= int(x) <= 2100):
                    nums.add(int(x))
        return nums
    n1, n2 = edge_numbers(t1), edge_numbers(t2)
    # Yan yana iki basılı sayfa (1. PDF sayfasında "65 66", 2.'de "67 68"): her PDF sayfası iki sayfa
    for p in sorted(n1):
        if p >= 1 and p + 1 in n1 and p + 2 in n2 and p + 3 in n2:
            return str(p), str(p + 2 * n - 1), "pdf-sayfa-no-cift"
    for p in sorted(n1):
        if p >= 1 and p + 1 in n2 and p + 1 not in n1:
            return str(p), str(p + n - 1), "pdf-sayfa-no"
    return None


def _pdf_page_texts(pdf: bytes, tmpdir: str) -> tuple[int, str, str, str]:
    """(sayfa sayısı, 1. sayfa metni, 2. sayfa metni, yöntem: metin|ocr)."""
    import subprocess
    path = os.path.join(tmpdir, "a.pdf")
    with open(path, "wb") as fh:
        fh.write(pdf)
    info = subprocess.run(["pdfinfo", path], capture_output=True, text=True, timeout=60).stdout
    m = re.search(r"Pages:\s+(\d+)", info)
    n = int(m.group(1)) if m else 0
    texts = [subprocess.run(["pdftotext", "-f", str(i), "-l", str(i), "-layout", path, "-"], capture_output=True,
                            text=True, timeout=60).stdout for i in (1, 2)]
    if sum(len(re.sub(r"\s", "", t)) for t in texts) > 200:
        return n, texts[0], texts[1], "metin"
    # Taranmış PDF: ilk iki sayfanın üst %20'si ve alt %12'si OCR'lanır (sayfa numaraları ve künye satırı orada)
    sz = re.search(r"Page size:\s+([\d.]+) x ([\d.]+)", info)
    w, h = (float(sz.group(1)), float(sz.group(2))) if sz else (595.0, 842.0)
    dpi = 200
    W, H = int(w / 72 * dpi), int(h / 72 * dpi)
    imgs = []
    for page in (1, 2):
        for part, (y, hh) in (("ust", (0, int(H * 0.20))), ("alt", (int(H * 0.88), H - int(H * 0.88)))):
            out = os.path.join(tmpdir, f"p{page}{part}")
            subprocess.run(["pdftoppm", "-f", str(page), "-l", str(page), "-r", str(dpi), "-gray", "-png",
                            "-x", "0", "-y", str(y), "-W", str(W), "-H", str(hh), "-singlefile", path, out],
                           capture_output=True, timeout=120)
            imgs.append(out + ".png")
    t = _ocr([p for p in imgs if os.path.exists(p)] )
    t += [""] * (4 - len(t))
    return n, t[0] + "\n" + t[1], t[2] + "\n" + t[3], "ocr"


def pdf_page_choice(cands: list[tuple[str, str]], t1: str, t2: str, n: int) -> tuple[str, str, str] | None:
    """Kaynakların söylediği (ilk, son) sayfa çiftlerinden PDF'in basılı sayfa numaralarıyla tutanı.
    t1/t2: ilk iki PDF sayfasının metni, n: PDF'in sayfa sayısı. Tek aday tutmuyorsa None."""
    def edge(t):
        lines = [l.strip() for l in t.splitlines() if l.strip()]
        return {int(x) for l in lines[:3] + lines[-3:] for x in re.findall(r"(?<![\d.,/])(\d{1,4})(?![\d.,/%])", l)}
    e1, e2 = edge(t1), edge(t2)
    found = pages_from_text(t1, t2, n) if n else None
    score = {}
    for sp, ep in cands:
        if not sp.isdigit():
            continue
        a = int(sp)
        s = 0
        if found and found[0] == sp:
            s += 2
        if a in e1:
            s += 1
        if a + 1 in e2 and a + 1 not in e1:
            s += 1
        if ep and ep.isdigit() and n and int(ep) - a + 1 in (n, n - 1, 2 * n, 2 * n - 1):
            s += 1
        score[(sp, ep)] = s
    if not score:
        return None
    best = max(score.values())
    top = [c for c, v in score.items() if v == best]
    if best >= 2 and len(top) == 1:
        sp, ep = top[0]
        # Son sayfa adaylardan değil PDF'ten: ilk sayfa + PDF sayfa sayısı tutuyorsa o
        if found and found[0] == sp:
            ep = found[1]
        return sp, ep, f"pdf-dogrulama ({best})"
    return None


def verify_page_conflicts(conn, limit: int = 0, gap: float = 1.0, log=print) -> dict:
    """Sayfa farkıyla işaretli makaleler: DergiPark PDF'inin basılı sayfa numaraları hangi kaynağı doğruluyorsa o."""
    import tempfile, collections as _c
    pdfs = {sid: pid for sid, pid in conn.execute("SELECT source_id, pdf FROM dp_pdf WHERE pdf IS NOT NULL")}
    pdfs.update({sid: pid for sid, pid in conn.execute("SELECT source_id, pdf FROM dp_page WHERE pdf IS NOT NULL")})
    todo = []
    for aid, in conn.execute("""SELECT id FROM article WHERE n_sources>0 AND isnad_ready=1
            AND (review LIKE '%kaynak-farki-ilk-sayfa%' OR review LIKE '%kaynak-farki-son-sayfa%')
            AND id NOT IN (SELECT article_id FROM pg_verify) ORDER BY id"""):
        sids = conn.execute("SELECT source_id, url FROM source_record WHERE article_id=? AND source='dergipark' "
                            "AND in_scope=1", (aid,)).fetchall()
        pid = next((pdfs[x] for x, _ in sids if x in pdfs), None)
        if pid or sids:
            todo.append((aid, pid or sids[0][1]))
        if limit and len(todo) >= limit:
            break
    log(f"sayfa farkı doğrulama: {len(todo):,} makale")
    n = _c.Counter()
    with tempfile.TemporaryDirectory() as tmp:
        for k, (aid, pid) in enumerate(todo, 1):
            status, sp, ep, method, note = "tutmadı", None, None, None, None
            cands = sorted({(str(r[0]).strip(), str(r[1] or "").strip()) for r in conn.execute(
                "SELECT spage, epage FROM source_record WHERE article_id=? AND in_scope=1 AND spage IS NOT NULL AND spage!=''",
                (aid,))})
            try:
                time.sleep(gap)
                if not str(pid).isdigit():  # PDF numarası bilinmiyor: makale sayfasından
                    _, body = http_get(conn, str(pid).replace("/en/", "/tr/"), ok_404=True)
                    pm = re.search(r'<meta name="citation_pdf_url" content="[^"]*/article-file/(\d+)', body.decode("utf-8", "replace"))
                    if not pm:
                        raise AccessError(str(pid), "-", "PDF bağlantısı yok")
                    pid = pm.group(1)
                    time.sleep(gap)
                _, pdf = http_get(conn, f"https://dergipark.org.tr/tr/download/article-file/{pid}")
                if not pdf.startswith(b"%PDF"):
                    status, note = "hata", "PDF değil"
                else:
                    npg, t1, t2, how = _pdf_page_texts(pdf, tmp)
                    r = pdf_page_choice(cands, t1, t2, npg)
                    if r:
                        status, sp, ep, method = "tamam", r[0], r[1], f"{r[2]} {how}"
                    else:
                        note = f"adaylar {cands}, {npg} sayfa, {how}"[:200]
            except AccessError as e:
                status, note = "hata", str(e)[:200]
            except Exception as e:
                status, note = "hata", f"{type(e).__name__}: {str(e)[:150]}"
            conn.execute("INSERT OR REPLACE INTO pg_verify(article_id,status,spage,epage,method,note,fetched_at) "
                         "VALUES (?,?,?,?,?,?,?)", (aid, status, sp, ep, method, note, now()))
            n[status] += 1
            if status == "tamam":
                conn.execute("BEGIN IMMEDIATE")
                rebuild_article(conn, aid)
                conn.execute("COMMIT")
            if k % 100 == 0:
                log(f"{now()} sayfa farkı doğrulama: {k:,}/{len(todo):,} — {dict(n)}")
    log(f"sayfa farkı doğrulama bitti: {dict(n)}")
    return n


def harvest_dp_pages(conn, limit: int = 0, log=print) -> dict:
    import tempfile
    todo = conn.execute("""SELECT s.source_id, s.url FROM source_record s JOIN article a ON a.id=s.article_id
        WHERE s.source='dergipark' AND s.in_scope=1 AND (s.spage IS NULL OR s.spage='' OR s.spage GLOB '0*')
          AND (a.spage IS NULL OR a.spage='') AND (a.article_no IS NULL OR a.article_no='')
          AND NOT EXISTS (SELECT 1 FROM dp_page p WHERE p.source_id=s.source_id)
        ORDER BY s.source_id""" + (f" LIMIT {int(limit)}" if limit else "")).fetchall()
    log(f"sayfa toplayıcı: {len(todo):,} makale")
    import collections as _c
    n = _c.Counter()
    with tempfile.TemporaryDirectory() as tmp:
        for k, (sid, url) in enumerate(todo, 1):
            status, sp, ep, npg, method, note, pdf_id = "bulunamadı", None, None, None, None, None, None
            try:
                _, body = http_get(conn, url.replace("/en/", "/tr/"), ok_404=True)
                page = body.decode("utf-8", errors="replace")
                pm = re.search(r'<meta name="citation_pdf_url" content="[^"]*/article-file/(\d+)', page)
                pdf_id = pm.group(1) if pm else None
                fp = re.search(r'<meta name="citation_firstpage" content="([^"]*)"', page)
                lp = re.search(r'<meta name="citation_lastpage" content="([^"]*)"', page)
                if fp and fp.group(1).strip().isdigit() and int(fp.group(1)) > 0:
                    sp = fp.group(1).strip()
                    ep = lp.group(1).strip() if lp and lp.group(1).strip().isdigit() else None
                    status, method = "tamam", "meta"
                else:
                    pdf_url = re.search(r'<meta name="citation_pdf_url" content="([^"]+)"', page)
                    if not pdf_url:
                        note = "PDF bağlantısı yok"
                    else:
                        _, pdf = http_get(conn, urllib.parse.urljoin("https://dergipark.org.tr/", pdf_url.group(1)))
                        if not pdf.startswith(b"%PDF"):
                            note = "PDF değil"
                        else:
                            npg, t1, t2, how = _pdf_page_texts(pdf, tmp)
                            r = pages_from_text(t1, t2, npg) if npg else None
                            if r:
                                sp, ep, method = r[0], r[1], f"{r[2]} ({how})"
                                status = "tamam"
                            else:
                                note = f"sayfa okunamadı ({how}, {npg} sayfa)"
            except AccessError as e:
                status, note = "hata", str(e)[:200]
            except Exception as e:  # bozuk PDF vb.
                status, note = "hata", f"{type(e).__name__}: {str(e)[:150]}"
            conn.execute("INSERT OR REPLACE INTO dp_page(source_id,status,spage,epage,npages,method,note,fetched_at,pdf) "
                         "VALUES (?,?,?,?,?,?,?,?,?)", (sid, status, sp, ep, npg, method, note, now(), pdf_id))
            n[status] += 1
            if status == "tamam":
                aid = conn.execute("SELECT article_id FROM source_record WHERE source='dergipark' AND source_id=?",
                                   (sid,)).fetchone()
                if aid and aid[0]:
                    conn.execute("BEGIN IMMEDIATE")
                    rebuild_article(conn, aid[0])
                    conn.execute("COMMIT")
            if k % 100 == 0:
                log(f"{now()} sayfa toplayıcı: {k:,}/{len(todo):,} — {dict(n)}")
    log(f"sayfa toplayıcı bitti: {dict(n)}")
    return n


def harvest_dp_pdf(conn, limit: int = 0, gap: float = 1.5, log=print, retry: bool = False) -> dict:
    """Bütün DergiPark makalelerinin PDF dosya numarası (makale sayfasındaki citation_pdf_url). Yeni makaleler önce.
    Sayfa toplayıcıyla aynı anda çalıştığı için istekler arası en az `gap` saniye (DergiPark'a toplam ≤ 2/sn)."""
    import collections as _c
    done = {r[0] for r in conn.execute("SELECT source_id FROM dp_pdf")} | \
           {r[0] for r in conn.execute("SELECT source_id FROM dp_page WHERE pdf IS NOT NULL")}
    if retry:   # hata alanları yeniden: kendi alan adına (düz HTTP) yönlenen dergiler
        todo = conn.execute(
            "SELECT p.source_id, s.url FROM dp_pdf p JOIN source_record s ON s.source='dergipark' "
            "AND s.source_id=p.source_id WHERE p.status='hata' AND s.url IS NOT NULL "
            "ORDER BY CAST(p.source_id AS INTEGER) DESC").fetchall()
        done = set()
    else:
        todo = [(sid, url) for sid, url in conn.execute(
            "SELECT source_id, url FROM source_record WHERE source='dergipark' AND in_scope=1 AND url IS NOT NULL "
            "ORDER BY CAST(source_id AS INTEGER) DESC") if sid not in done]
    if limit:
        todo = todo[:limit]
    log(f"PDF bağlantıları: {len(todo):,} makale ({len(done):,} hazır)")
    n = _c.Counter()
    last = 0.0
    for k, (sid, url) in enumerate(todo, 1):
        wait = last + gap - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        last = time.monotonic()
        pdf = fp = lp = None
        try:
            try:
                code, body = http_get(conn, url.replace("/en/", "/tr/"), ok_404=True)
            except AccessError as e:
                loc = getattr(e, "location", None) or ""
                if not loc.startswith("http://"):
                    raise
                code, body = http_get_plain(conn, loc)
            page = body.decode("utf-8", errors="replace")
            m = re.search(r'<meta name="citation_pdf_url" content="[^"]*/article-file/(\d+)', page)
            pdf = m.group(1) if m else None
            f1 = re.search(r'<meta name="citation_firstpage" content="(\d+)"', page)
            f2 = re.search(r'<meta name="citation_lastpage" content="(\d+)"', page)
            fp, lp = (f1.group(1) if f1 else None), (f2.group(1) if f2 else None)
            status = "tamam" if pdf else ("yok" if code == 200 else f"http-{code}")
        except AccessError as e:
            status = "hata"
        conn.execute("INSERT OR REPLACE INTO dp_pdf(source_id,pdf,spage,epage,status,fetched_at) VALUES (?,?,?,?,?,?)",
                     (sid, pdf, fp, lp, status, now()))
        n[status] += 1
        if k % 500 == 0:
            log(f"{now()} PDF bağlantıları: {k:,}/{len(todo):,} — {dict(n)}")
    log(f"PDF bağlantıları bitti: {dict(n)}")
    return n


def _dp_pdf_missing(conn) -> int:
    return conn.execute("SELECT COUNT(*) FROM source_record s WHERE source='dergipark' AND in_scope=1 AND NOT EXISTS "
                        "(SELECT 1 FROM dp_pdf p WHERE p.source_id=s.source_id AND p.pdf IS NOT NULL)").fetchone()[0]


def harvest_dp_issue_pdf(conn, limit: int = 0, gap: float = 1.5, log=print, needed: bool = False) -> dict:
    """PDF bağlantıları sayı sayfalarından: bir sayı sayfası o sayıdaki bütün makalelerin PDF dosya numarasını verir
    (makale bağlantısından sonraki ilk article-file bağlantısı). Yeni sayılar önce; kaldığı yerden sürer.
    `needed` (yayından artımlı): son 200 sayı veritabanındaki makalelerden hiçbirine bağlantı getirmediyse durur;
    kalanlar makale sayfasından (dp-pdf) alınır."""
    import collections as _c
    conn.execute("CREATE TABLE IF NOT EXISTS dp_issue_pdf (slug TEXT, issue_id TEXT, n INTEGER, status TEXT, "
                 "fetched_at TEXT, PRIMARY KEY (slug, issue_id))")
    todo = conn.execute("""SELECT slug, issue_id FROM dp_issue i WHERE NOT EXISTS (SELECT 1 FROM dp_issue_pdf d
        WHERE d.slug=i.slug AND d.issue_id=i.issue_id) ORDER BY CAST(issue_id AS INTEGER) DESC""").fetchall()
    if limit:
        todo = todo[:limit]
    log(f"Sayı sayfalarından PDF: {len(todo):,} sayı")
    n = _c.Counter()
    last = 0.0
    for k, (slug, iid) in enumerate(todo, 1):
        wait = last + gap - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        last = time.monotonic()
        found = 0
        try:
            code, body = http_get(conn, f"https://dergipark.org.tr/tr/pub/{slug}/issue/{iid}", ok_404=True)
            t = body.decode("utf-8", errors="replace")
            arts = [(m.start(), m.group(1)) for m in re.finditer(r'href="/\w+/pub/[\w.-]+/article/(\d+)"', t)]
            pairs = {}
            ai = 0
            for m in re.finditer(r'href="/\w+/download/article-file/(\d+)"', t):
                while ai + 1 < len(arts) and arts[ai + 1][0] < m.start():
                    ai += 1
                if arts and arts[ai][0] < m.start() and arts[ai][1] not in pairs:
                    pairs[arts[ai][1]] = m.group(1)
            rows = [(sid, pdf, None, None, "tamam", now()) for sid, pdf in pairs.items()]
            if rows:
                conn.executemany("INSERT OR IGNORE INTO dp_pdf(source_id,pdf,spage,epage,status,fetched_at) "
                                 "VALUES (?,?,?,?,?,?)", rows)
            found = len(rows)
            status = "tamam" if code == 200 else f"http-{code}"
        except AccessError:
            status = "hata"
        conn.execute("INSERT OR REPLACE INTO dp_issue_pdf VALUES (?,?,?,?,?)", (slug, iid, found, status, now()))
        n[status] += 1
        n["pdf"] += found
        if k % 200 == 0:
            log(f"{now()} sayı sayfalarından PDF: {k:,}/{len(todo):,} — {dict(n)}")
            if needed:
                miss = _dp_pdf_missing(conn)
                if miss == 0 or miss == n.get("eksik"):
                    log(f"son 200 sayı eksik bağlantı getirmedi ({miss:,} makale eksik); kalanlar makale sayfasından")
                    break
                n["eksik"] = miss
    log(f"Sayı sayfalarından PDF bitti: {dict(n)}")
    return n


def check_doi(conn, doi: str) -> tuple[str, str | None, int | None, dict | None]:
    url = "https://api.crossref.org/works/" + urllib.parse.quote(doi, safe="/:;()<>.-_")
    code, body = http_get(conn, url, accept="application/json", ok_404=True)
    if code == 200:
        meta = json.loads(body).get("message", {})
        keep = {k: meta.get(k) for k in ("DOI", "title", "original-title", "author", "container-title", "ISSN",
                                         "issn-type", "volume", "issue", "page", "article-number", "issued",
                                         "journal-issue", "type", "resource", "prefix", "member")}
        return "var", "Crossref", 200, keep
    # Crossref'te yok: Handle sisteminde var mı, hangi ajans?
    hurl = "https://doi.org/api/handles/" + urllib.parse.quote(doi, safe="/:;()<>.-_")
    try:
        hcode, hbody = http_get(conn, hurl, accept="application/json", ok_404=True)
    except AccessError as e:
        if e.http == 400:  # "That prefix doesn't live here": önek hiçbir kayıt ajansında yok
            return "yok", None, 400, None
        raise
    if hcode == 200:
        try:
            ra = json.loads(http_get(conn, "https://doi.org/ra/" + urllib.parse.quote(doi, safe="/"),
                                     accept="application/json")[1])
            agency = (ra[0] or {}).get("RA") if isinstance(ra, list) and ra else "Handle"
        except (AccessError, ValueError):
            agency = "Handle"
        return "var", agency or "Handle", 200, None
    return "yok", None, hcode, None


CR_KEEP = ("DOI", "title", "original-title", "author", "container-title", "ISSN", "issn-type", "volume", "issue",
           "page", "article-number", "issued", "published-print", "published-online", "type", "prefix", "member")
CR_SELECT = ",".join(k for k in CR_KEEP)
CR_LIST_GAP = 1.0  # liste sorguları: public havuzda saniyede 1, eşzamanlılık 1


def crossref_bulk(conn, log=print, max_total: int = 150_000):
    """Kaynaklardaki DOI'lerin öneklerini Crossref'ten sayfa sayfa (1000 kayıt) çeker.
    - Kaynakta geçen DOI'ler: kayıt ajansı denetimi (doi_check) tek istekte 1000 DOI ilerler.
    - Kaynaklarda DOI'si yazılmamış ama Crossref'te olan makaleler: künye eşleşmesiyle (başlık + yazar/sayı/
      sayfa, aynı kurallar) bulunur ve 'crossref' kaynak kaydı olarak makaleye bağlanır.
    Büyük uluslararası önekler (max_total üstü) tek tek denetime (verify) bırakılır."""
    pref: dict[str, int] = {}
    for (d,) in conn.execute("SELECT DISTINCT doi FROM source_record WHERE doi IS NOT NULL AND in_scope=1"):
        p = d.split("/", 1)[0]
        pref[p] = pref.get(p, 0) + 1
    known = {r[0] for r in conn.execute("SELECT prefix FROM cr_prefix")}
    todo = sorted(set(pref) - known, key=lambda p: -pref[p])
    log(f"Crossref önekleri: {len(pref)} ({len(todo)} için toplam sorulacak)")
    for p in todo:
        time.sleep(CR_LIST_GAP)
        try:
            _, body = http_get(conn, f"https://api.crossref.org/prefixes/{p}/works?rows=0", accept="application/json",
                               ok_404=True)
            total = json.loads(body).get("message", {}).get("total-results", 0) if body else 0
        except (AccessError, ValueError) as e:
            log(f"  {p}: Crossref'te önek yok ya da toplam alınamadı ({str(e)[:80]}); DOI'ler tek tek denetlenecek")
            if isinstance(e, ValueError):  # 404 gövdesi: önek Crossref'te değil (ör. DataCite)
                conn.execute("INSERT OR REPLACE INTO cr_prefix(prefix,n_source,total,mode,updated_at) "
                             "VALUES (?,?,?,?,?)", (p, pref[p], 0, "tek", now()))
            continue
        mode = "toplu" if 0 < total <= max(max_total, 3 * pref[p]) and total <= 600_000 else "tek"
        conn.execute("INSERT OR REPLACE INTO cr_prefix(prefix,n_source,total,mode,updated_at) VALUES (?,?,?,?,?)",
                     (p, pref[p], total, mode, now()))
    rows = conn.execute("SELECT prefix, total FROM cr_prefix WHERE mode='toplu' AND done=0 ORDER BY n_source DESC"
                        ).fetchall()
    log(f"Toplu çekilecek önek: {len(rows)}, toplam {sum(r[1] for r in rows):,} Crossref kaydı")
    for p, total in rows:
        cursor, fetched, ms, found = "*", 0, 0, 0
        while True:
            time.sleep(CR_LIST_GAP)
            url = (f"https://api.crossref.org/prefixes/{p}/works?rows=1000&select={CR_SELECT}"
                   f"&cursor={urllib.parse.quote(cursor, safe='')}")
            try:
                _, body = http_get(conn, url, accept="application/json")
                msg = json.loads(body).get("message", {})
            except (AccessError, ValueError) as e:
                log(f"  {p}: sayfa alınamadı ({str(e)[:100]}); önek sonra yeniden denenecek")
                break
            items = msg.get("items") or []
            if not items:
                conn.execute("UPDATE cr_prefix SET done=1, fetched=?, matched_source=?, found=?, updated_at=? "
                             "WHERE prefix=?", (fetched, ms, found, now(), p))
                break
            a, b = crossref_store_page(conn, items)
            fetched, ms, found = fetched + len(items), ms + a, found + b
            conn.execute("UPDATE cr_prefix SET fetched=?, matched_source=?, found=?, updated_at=? WHERE prefix=?",
                         (fetched, ms, found, now(), p))
            cursor = msg.get("next-cursor")
            if not cursor or len(items) < 1000:
                conn.execute("UPDATE cr_prefix SET done=1, updated_at=? WHERE prefix=?", (now(), p))
                break
        log(f"  {p}: {fetched:,}/{total:,} Crossref kaydı; kaynak DOI'si doğrulanan {ms:,}, "
            f"künyeyle DOI'si bulunan {found:,}")


def crossref_store_page(conn, items) -> tuple[int, int]:
    ms = found = 0
    conn.execute("BEGIN IMMEDIATE")
    try:
        for it in items:
            doi = norm_doi(it.get("DOI"))
            if not doi:
                continue
            meta = {k: it.get(k) for k in CR_KEEP}
            in_src = [r[0] for r in conn.execute(
                "SELECT DISTINCT article_id FROM source_record WHERE doi=? AND article_id IS NOT NULL", (doi,))]
            if in_src or conn.execute("SELECT 1 FROM source_record WHERE doi=? LIMIT 1", (doi,)).fetchone():
                prev = conn.execute("SELECT status, meta FROM doi_check WHERE doi=?", (doi,)).fetchone()
                if not (prev and prev[0] == "var" and prev[1]):
                    conn.execute("INSERT OR REPLACE INTO doi_check(doi,status,agency,http,meta,checked_at) "
                                 "VALUES (?,?,?,?,?,?)", (doi, "var", "Crossref", 200,
                                                          json.dumps(meta, ensure_ascii=False), now()))
                    ms += 1
                    for aid in in_src:
                        rebuild_article(conn, aid)
                continue
            if it.get("type") != "journal-article":
                continue
            rec = crossref_view(meta)
            rec["source"], rec["source_id"] = "crossref", doi
            if not rec["title"] or conn.execute("SELECT 1 FROM source_record WHERE source='crossref' AND source_id=?",
                                                (doi,)).fetchone():
                continue
            aid, method, score, _ = find_match(conn, rec)
            if not aid or method != "kunye":
                continue
            v = load_article_view(conn, aid)
            if v["dois"] or best_title_sim(rec["titles"], v["titles"]) < 0.9:
                continue  # makalenin zaten DOI'si var ya da başlık yeterince tutmuyor
            vals = dict(rec)
            for k in ("titles", "authors", "journals", "extra"):
                vals[k] = json.dumps(rec[k], ensure_ascii=False)
            cols = ["source", "source_id", "in_scope", "scope_note", "url", "doi", "iz", "title", "titles", "lang",
                    "authors", "journal", "journals", "issn", "eissn", "pub_date", "year", "month", "volume", "issue",
                    "spage", "epage", "article_no", "doc_type", "extra"]
            vals["url"] = f"https://doi.org/{doi}"
            vals["scope_note"] = "Crossref'te künye eşleşmesiyle bulundu"
            conn.execute(f"INSERT INTO source_record({', '.join(cols)}, article_id, match_method, match_score, "
                         f"partition, page_no, fetched_at, updated_at) VALUES ({', '.join('?' * len(cols))},?,?,?,?,?,?,?)",
                         [vals[c] for c in cols] + [aid, "kunye-crossref", round(score, 3), "onek", 0, now(), now()])
            conn.execute("INSERT OR REPLACE INTO doi_check(doi,status,agency,http,meta,checked_at) VALUES (?,?,?,?,?,?)",
                         (doi, "var", "Crossref", 200, json.dumps(meta, ensure_ascii=False), now()))
            add_keys(conn, aid, rec)
            rebuild_article(conn, aid)
            found += 1
        conn.execute("COMMIT")
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    return ms, found


def load_rec(conn, source: str, sid: str) -> dict | None:
    cur = conn.execute("SELECT * FROM source_record WHERE source=? AND source_id=?", (source, sid))
    row = cur.fetchone()
    if not row:
        return None
    d = dict(zip([c[0] for c in cur.description], row))
    for k in ("titles", "authors", "journals", "extra"):
        d[k] = json.loads(d[k] or ("{}" if k == "extra" else "[]"))
    return d


def fix_bad_dois(conn, log=print) -> dict:
    """Bozuk DOI'leri (doi_suspect) kaynak kayıtlarından siler; bu DOI yüzünden birleşmiş makaleleri ayırıp
    kayıtları yeniden eşleştirir."""
    bad = [d for d, in conn.execute("SELECT DISTINCT doi FROM source_record WHERE doi IS NOT NULL AND doi!=''")
           if doi_suspect(d)]
    log(f"bozuk DOI: {len(bad):,}")
    out = {"doi": len(bad), "kayıt": 0, "ayrılan_makale": 0, "yeniden_eşleşen": 0}
    for d in bad:
        conn.execute("BEGIN IMMEDIATE")
        rows = conn.execute("SELECT source, source_id, article_id FROM source_record WHERE doi=?", (d,)).fetchall()
        conn.execute("UPDATE source_record SET doi=NULL WHERE doi=?", (d,))
        conn.execute("DELETE FROM match_key WHERE kind='doi' AND key=?", (d,))
        out["kayıt"] += len(rows)
        touched = set()
        for aid in {r[2] for r in rows if r[2]}:
            recs = conn.execute("SELECT source, source_id FROM source_record WHERE article_id=? AND in_scope=1 "
                                "ORDER BY source_id", (aid,)).fetchall()
            if len(recs) < 2 or sum(1 for r in rows if r[2] == aid) < 2:
                touched.add(aid)
                continue
            # Bu DOI'yi taşıyan birden çok kayıt aynı makalede: makale dağıtılır, kayıtlar baştan eşleştirilir
            out["ayrılan_makale"] += 1
            conn.execute("UPDATE source_record SET article_id=NULL WHERE article_id=?", (aid,))
            conn.execute("DELETE FROM match_key WHERE article_id=?", (aid,))
            reuse = aid
            for src, sid in recs:
                rec = load_rec(conn, src, sid)
                m, method, score, _ = find_match(conn, rec)
                if m is None:
                    m, reuse = (reuse, None) if reuse else (new_article(conn), None)
                    method = "yeniden"
                conn.execute("UPDATE source_record SET article_id=?, match_method=?, match_score=? "
                             "WHERE source=? AND source_id=?", (m, method, round(score, 3), src, sid))
                add_keys(conn, m, rec)
                touched.add(m)
                out["yeniden_eşleşen"] += 1
            touched.add(aid)
        for a in touched:
            rebuild_article(conn, a)
        conn.execute("COMMIT")
    log(f"bozuk DOI onarımı: {out}")
    return out


def merge_articles(conn, keep: int, drop: int):
    """İki makaleyi birleştir: drop'un kaynak kayıtları, anahtarları ve denetim kayıtları keep'e geçer."""
    conn.execute("UPDATE source_record SET article_id=? WHERE article_id=?", (keep, drop))
    conn.execute("INSERT OR IGNORE INTO match_key(kind,key,article_id) SELECT kind,key,? FROM match_key WHERE article_id=?",
                 (keep, drop))
    conn.execute("DELETE FROM match_key WHERE article_id=?", (drop,))
    conn.execute("UPDATE OR IGNORE match_review SET article_id=? WHERE article_id=?", (keep, drop))
    conn.execute("UPDATE OR IGNORE match_review SET candidate_id=? WHERE candidate_id=?", (keep, drop))
    conn.execute("UPDATE match_review SET status='birleşti' WHERE status='açık' AND (article_id=candidate_id "
                 "OR article_id=? AND candidate_id=? OR article_id=? AND candidate_id=?)", (keep, drop, drop, keep))
    conn.execute("UPDATE historical_link SET article_id=? WHERE article_id=?", (keep, drop))
    rebuild_article(conn, drop)
    rebuild_article(conn, keep)


def resolve_reviews(conn, log=print, batch: int = 200) -> dict:
    """Açık belirsiz eşleşmeleri güncel kurallarla yeniden değerlendirir: 'merge' -> makaleler birleşir,
    'new' -> 'ayrı' kapanır, 'review' -> açık kalır. Kaldığı yerden sürer (yalnız açık olanlara bakar)."""
    n = {"birleşti": 0, "ayrı": 0, "açık": 0}
    last = 0
    while True:
        rows = conn.execute("SELECT id, source, source_id, article_id, candidate_id FROM match_review "
                            "WHERE status='açık' AND id>? ORDER BY id LIMIT ?", (last, batch)).fetchall()
        if not rows:
            break
        conn.execute("BEGIN IMMEDIATE")
        for rid, src, sid, _, cand in rows:
            last = rid
            rec = load_rec(conn, src, sid)
            cur = rec and rec.get("article_id")
            if not rec or not cur or not cand or cur == cand:
                conn.execute("UPDATE match_review SET status='birleşti' WHERE id=?", (rid,))
                n["birleşti"] += 1
                continue
            v = load_article_view(conn, cand)
            if not v["sources"]:
                conn.execute("UPDATE match_review SET status='ayrı' WHERE id=?", (rid,))
                n["ayrı"] += 1
                continue
            # Farklı doğrulanmış DOI'ler asla birleşmez
            mine = load_article_view(conn, cur)
            if mine["dois"] and v["dois"] and not (mine["dois"] & v["dois"]):
                d = "new"
            else:
                t, f = score_candidate(rec, v)
                d = decide(t, f)
                # Aynı kaynaktan iki ayrı kayıt adayı tek makalede toplanırsa kaynak kendi içinde tekrar etmiş olur;
                # yalnız aday makalede o kaynaktan kayıt yoksa ya da kurala göre gerçek tekrarsa birleşir.
            if d == "merge":
                keep, drop = sorted((cur, cand))
                merge_articles(conn, keep, drop)
                conn.execute("UPDATE match_review SET status='birleşti' WHERE id=?", (rid,))
                n["birleşti"] += 1
            elif d == "new":
                conn.execute("UPDATE match_review SET status='ayrı' WHERE id=?", (rid,))
                rebuild_article(conn, cur)
                rebuild_article(conn, cand)
                n["ayrı"] += 1
            else:
                n["açık"] += 1
        conn.execute("COMMIT")
        time.sleep(0.05)
        if sum(n.values()) % 10000 < batch:
            log(f"{now()} eşleşme denetimi: birleşen {n['birleşti']:,}, ayrı {n['ayrı']:,}, açık kalan {n['açık']:,}")
    log(f"eşleşme denetimi bitti: birleşen {n['birleşti']:,}, ayrı {n['ayrı']:,}, açık kalan {n['açık']:,}")
    return n


def _pick_cr_link(links) -> tuple[str, str] | None:
    """Yayıncının tam metin adresi: önce PDF (content-type ya da adres), sonra herhangi biri; DergiPark adresleri hariç
    (DergiPark'ın kendi PDF bağlantısı ayrıca toplanıyor)."""
    best = None
    for l in links or []:
        u = l.get("URL") or ""
        if not u.startswith("http") or "dergipark.org.tr" in u or "api.crossref.org" in u:
            continue
        ct = (l.get("content-type") or "").lower()
        is_pdf = ct == "application/pdf" or re.search(r"\.pdf($|\?)|/pdf[/?]", u, re.I)
        score = 2 if is_pdf else 1
        if not best or score > best[0]:
            best = (score, u, "pdf" if is_pdf else "tam-metin")
    return (best[1], best[2]) if best else None


def crossref_links(conn, log=print):
    """Toplu çekilen Crossref öneklerinde yayıncının tam metin/PDF adreslerini (link alanı) toplar."""
    rows = conn.execute("SELECT prefix, total FROM cr_prefix WHERE mode='toplu' AND prefix NOT IN "
                        "(SELECT prefix FROM cr_link_prefix WHERE done=1) ORDER BY n_source DESC").fetchall()
    log(f"Crossref yayıncı bağlantıları: {len(rows)} önek")
    for p, total in rows:
        cursor, fetched, found = "*", 0, 0
        while True:
            time.sleep(CR_LIST_GAP)
            url = (f"https://api.crossref.org/prefixes/{p}/works?rows=1000&select=DOI,link"
                   f"&cursor={urllib.parse.quote(cursor, safe='')}")
            try:
                _, body = http_get(conn, url, accept="application/json")
                msg = json.loads(body).get("message", {})
            except (AccessError, ValueError) as e:
                log(f"  {p}: sayfa alınamadı ({str(e)[:100]})")
                break
            items = msg.get("items") or []
            batch = []
            for it in items:
                doi = norm_doi(it.get("DOI"))
                pick = _pick_cr_link(it.get("link"))
                if doi and pick:
                    batch.append((doi, pick[0], pick[1]))
            if batch:
                conn.executemany("INSERT OR REPLACE INTO cr_link VALUES (?,?,?)", batch)
            fetched, found = fetched + len(items), found + len(batch)
            cursor = msg.get("next-cursor")
            if not items or not cursor or len(items) < 1000:
                conn.execute("INSERT OR REPLACE INTO cr_link_prefix VALUES (?,?,?,?,?)", (p, fetched, found, 1, now()))
                break
        if found:
            log(f"  {p}: {fetched:,} kayıt, yayıncı bağlantısı {found:,}")


def rebuild_all(conn, name: str = "isnad-denetim-1", batch: int = 200, log=print):
    st = conn.execute("SELECT last_id, done FROM rebuild_state WHERE name=?", (name,)).fetchone()
    if st and st[1]:
        log(f"yeniden üretim '{name}' zaten tamam")
        return
    last = st[0] if st else 0
    if not st:
        conn.execute("INSERT INTO rebuild_state(name,last_id,started_at,updated_at) VALUES (?,?,?,?)",
                     (name, 0, now(), now()))
    top = conn.execute("SELECT MAX(id) FROM article").fetchone()[0] or 0
    t0, n0 = time.monotonic(), last
    while True:
        ids = [r[0] for r in conn.execute("SELECT id FROM article WHERE id>? ORDER BY id LIMIT ?", (last, batch))]
        if not ids:
            conn.execute("UPDATE rebuild_state SET done=1, updated_at=? WHERE name=?", (now(), name))
            log(f"yeniden üretim tamam ({top:,} makale kimliğine kadar)")
            return
        conn.execute("BEGIN IMMEDIATE")
        for i in ids:
            rebuild_article(conn, i)
        last = ids[-1]
        conn.execute("UPDATE rebuild_state SET last_id=?, updated_at=? WHERE name=?", (last, now(), name))
        conn.execute("COMMIT")
        time.sleep(0.15)  # yazma kilidini bırak: Crossref ve DOI doğrulama süreçleri de yazabilsin
        if (last // batch) % 100 == 0:
            rate = (last - n0) / max(time.monotonic() - t0, 1)
            log(f"{now()} yeniden üretim: {last:,}/{top:,} ({rate:,.0f}/sn)")


def verify(conn, limit: int, log=print):
    rows = conn.execute("""
        SELECT DISTINCT sr.doi FROM source_record sr
        LEFT JOIN doi_check dc ON dc.doi = sr.doi
        WHERE sr.doi IS NOT NULL AND sr.in_scope=1 AND (dc.doi IS NULL OR dc.status='hata')
        ORDER BY sr.rowid LIMIT ?""", (limit,)).fetchall()
    n = {"var": 0, "yok": 0, "hata": 0}
    for (doi,) in rows:
        try:
            status, agency, code, meta = check_doi(conn, doi)
        except AccessError as e:
            status, agency, code, meta = "hata", None, e.http, None
        n[status] += 1
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("INSERT OR REPLACE INTO doi_check(doi,status,agency,http,meta,checked_at) VALUES (?,?,?,?,?,?)",
                     (doi, status, agency, code, json.dumps(meta, ensure_ascii=False) if meta else None, now()))
        for (aid,) in conn.execute("SELECT DISTINCT article_id FROM source_record WHERE doi=? AND article_id IS NOT NULL",
                                   (doi,)).fetchall():
            rebuild_article(conn, aid)
        conn.execute("COMMIT")
    log(f"DOI doğrulama: {len(rows)} DOI denetlendi — ajansta var {n['var']}, yok {n['yok']}, hata {n['hata']}")
    return n


# ---------------------------------------------------------------------------
# Tarihsel bağlantılar
# ---------------------------------------------------------------------------
def historical_add(conn, path):
    added = dup = bad = 0
    conn.execute("BEGIN IMMEDIATE")
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            url = line.strip().split(",")[0].strip().strip('"')
            if not url:
                continue
            m = re.search(r"dergipark\.(?:org\.tr|gov\.tr|ulakbim\.gov\.tr)/.*?/article/(\d+)", url)
            if not m:
                conn.execute("INSERT OR IGNORE INTO historical_link(url,status,note,added_at,updated_at) "
                             "VALUES (?,?,?,?,?)", (url, "geçersiz", "makale kimliği çözülemedi", now(), now()))
                bad += 1
                continue
            art = m.group(1)
            exists = conn.execute("SELECT 1 FROM historical_link WHERE dergipark_article=?", (art,)).fetchone()
            cur = conn.execute("INSERT OR IGNORE INTO historical_link(url,dergipark_article,status,note,added_at,updated_at) "
                               "VALUES (?,?,?,?,?,?)", (url, art, "tekrar" if exists else "bekliyor",
                                                        "aynı makale kimliği daha önce eklendi" if exists else None,
                                                        now(), now()))
            if cur.rowcount:
                dup += bool(exists)
                added += not exists
    # Zaten aktarılmış DergiPark kayıtlarıyla eşleştir
    conn.execute("""UPDATE historical_link SET status='eşleşti', updated_at=?,
        article_id=(SELECT article_id FROM source_record s WHERE s.source='dergipark' AND s.source_id=historical_link.dergipark_article)
        WHERE status='bekliyor' AND EXISTS (SELECT 1 FROM source_record s WHERE s.source='dergipark'
              AND s.source_id=historical_link.dergipark_article AND s.article_id IS NOT NULL)""", (now(),))
    conn.execute("COMMIT")
    print(f"tarihsel bağlantı: yeni {added}, tekrar {dup}, geçersiz {bad}")


# ---------------------------------------------------------------------------
# Çıktı ve rapor
# ---------------------------------------------------------------------------
CSV_COLS = ["katalog_id", "doi", "doi_durumu", "doi_dogrulama_yolu", "yazarlar", "yazar_sayisi", "baslik",
            "baslik_dili", "dergi", "issn", "eissn", "yayin_tarihi", "yil", "ay", "cilt", "sayi", "ilk_sayfa",
            "son_sayfa", "makale_no", "iz", "isnad2_kunye", "kunye_hazir", "eksik_alanlar", "kaynak_farklari",
            "denetim", "kaynak_sayisi", "dergipark_id", "dergipark_url", "trdizin_id", "trdizin_url",
            "isam_id", "isam_url", "kaynakta_gecen_doiler"]


def export_csv(conn, path=CSV_PATH):
    tmp = f"{path}.{os.getpid()}.tmp"
    links: dict[int, dict] = {}
    for aid, src, sid, url in conn.execute(
            "SELECT article_id, source, source_id, url FROM source_record WHERE article_id IS NOT NULL AND in_scope=1 "
            "ORDER BY article_id, source, source_id"):
        d = links.setdefault(aid, {})
        d.setdefault(src, []).append((sid, url or ""))
    n = 0
    with open(tmp, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(CSV_COLS)
        for row in conn.execute("""SELECT id,catalog_id,doi,doi_status,doi_method,authors,title,title_lang,journal,issn,
                eissn,pub_date,year,month,volume,issue,spage,epage,article_no,iz,isnad2,isnad_ready,missing,conflicts,
                review,n_sources,doi_claimed FROM article WHERE n_sources>0 ORDER BY id"""):
            (aid, cid, doi, st, meth, authors, title, tl, journal, issn, eissn, pdate, year, month, vol, iss, sp, ep,
             ano, iz, isnad, ready, missing, conf, rev, ns, claimed) = row
            au = json.loads(authors or "[]")
            l = links.get(aid, {})
            j = lambda s, i: " | ".join(x[i] for x in l.get(s, []))
            w.writerow([cid, doi if st == DOI_OK else "", st, meth,
                        "; ".join(f"{a[0]}, {a[1]}" if a[1] else a[0] for a in au), len(au), title, tl, journal,
                        issn, eissn, pdate, year, month, vol, iss, sp, ep, ano, iz, isnad, "evet" if ready else "hayır",
                        missing, conf, rev, ns, j("dergipark", 0), j("dergipark", 1), j("trdizin", 0), j("trdizin", 1),
                        j("isam", 0), j("isam", 1), " | ".join(json.loads(claimed or "[]"))])
            n += 1
    os.replace(tmp, path)
    return n


# ---------------------------------------------------------------------------
# Künye eklentisinin yerleşik veritabanı: yalnız kesin makaleler
# ---------------------------------------------------------------------------
BUILTIN_PATH = os.path.join(HERE, "..", "data", "builtin", "makale.jsonl.gz")  # klasörü kullanılır; parçalar makale-N.jsonl.gz
BUILTIN_BAD_REVIEW = {"olasi-tekrar", "yil-farki", "doi-baslik-uyusmazligi", "birden-fazla-doi", "baslik-buyuk-harf"}
BUILTIN_BAD_CONFLICT = {"ilk_yazar", "doi"}  # cilt/sayı/sayfa/yıl farkları rebuild'de çözülür ya da işaretlenir


# Geri çekilmiş makaleler ve geri çekme bildirimleri: başlığın başındaki işaret ya da açık not
RETRACTED_RE = re.compile(
    r"^\W*(?:geri çekildi|geri çekilmiştir|makale geri çekildi|makalenin geri çekilmesi|geri çekme notu"
    r"|geri çekil(?:en|miş) makale\s*:|retract(?:ed|ion)(?![a-z])|notice of retraction)"
    r"|\bmakale\b.{0,200}\bgeri çekilmiştir|this article (?:was|has been) (?:withdrawn|retracted)")
def is_retracted(title) -> bool:
    """Geri çekilmiş makale ya da geri çekme bildirimi (başlıktaki işaretten); yerleşik veritabanına girmez."""
    t = title or ""
    return bool(RETRACTED_RE.search(t.replace("İ", "i").replace("I", "ı").lower())
                or RETRACTED_RE.search(t.replace("İ", "i").lower()))


def builtin_how(conn, aid, st, meth, ns, year) -> str | None:
    """Kesinlik yolu: 'ajans' (DOI kayıt ajansında, başlık tutuyor), 'iki' (en az iki kaynak çelişkisiz),
    'arsiv' (DergiPark yayın kaydı, cilt/sayı derginin arşivindeki sayı tarihiyle tutuyor)."""
    if st == DOI_OK and "ajans" in (meth or ""):
        return "ajans"
    if ns >= 2:
        return "iki"
    for url, vol, iss in conn.execute("SELECT url, volume, issue FROM source_record WHERE article_id=? AND "
                                      "source='dergipark' AND in_scope=1", (aid,)):
        y, _, _, _ = dp_issue_info(conn, dp_slug(url), vol if _nv(vol) else None, iss if _nv(iss) else None)
        if y and y == year:
            return "arsiv"
    # Tek kaynakta, künyesi tam ve işaretsiz: ikinci doğrulama yok ama yerleşik veritabanına "tek kaynak" diye girer.
    return "tek"


def builtin_export(conn, path=BUILTIN_PATH, log=print) -> dict:
    rows, counts = builtin_rows(conn)
    pub = (json.load(open(ARTIMLI_STATE, encoding="utf-8")).get("makale", 0)
           if os.path.exists(ARTIMLI_STATE) else 0)
    if len(rows) < 0.9 * pub:   # yayından artımlı veritabanı tam yayını ezmesin
        raise SystemExit(f"builtin-export durdu: bu veritabanında {len(rows):,} kesin makale var, yayında {pub:,}. "
                         "Artımlı veritabanıyla builtin-merge kullanın.")
    write_builtin([rec for _, _, rec in rows], path)
    d = os.path.dirname(path)
    log(f"yerleşik veritabanı: {len(rows):,} makale -> {os.path.relpath(d, HERE)}/makale-*.jsonl.gz "
        f"(ajans {counts['ajans']:,}, iki kaynak {counts['iki']:,}, arşiv {counts['arsiv']:,}, tek kaynak {counts['tek']:,}; dışarıda: işaretli "
        f"{counts['işaretli']:,}, çelişkili {counts['çelişkili']:,}, geri çekilmiş {counts['geri çekilmiş']:,}, "
        f"doğrulanamadı {counts['doğrulanamadı']:,})")
    return counts


def builtin_rows(conn) -> tuple[list, dict]:
    """Yerleşik veritabanına girecek kesin makaleler: (-yıl, makale no, kayıt) üçlüleri ve sayımlar."""
    counts = {"ajans": 0, "iki": 0, "arsiv": 0, "tek": 0, "işaretli": 0, "çelişkili": 0, "doğrulanamadı": 0,
              "geri çekilmiş": 0}
    clean = lambda x: re.sub(r"[|;]", " ", x or "").strip()
    # Açılabilir bağlantılar (kısa biçim): p:<PDF dosya no>, d:<dergi>/<makale no>, t:<TR Dizin no>, i:<İSAM no>
    pdfs = {sid: pid for sid, pid in conn.execute("SELECT source_id, pdf FROM dp_pdf WHERE pdf IS NOT NULL")}
    pdfs.update({sid: pid for sid, pid in conn.execute("SELECT source_id, pdf FROM dp_page WHERE pdf IS NOT NULL")})
    links: dict[int, list] = {}
    for aid, src, sid, url in conn.execute("SELECT article_id, source, source_id, url FROM source_record "
                                           "WHERE article_id IS NOT NULL AND in_scope=1 AND source IN ('dergipark','trdizin','isam')"):
        lst = links.setdefault(aid, [])
        if src == "dergipark":
            m = re.search(r"/pub/([\w.-]+)/article/(\d+)", url or "")
            if sid in pdfs:
                lst.append(f"p:{pdfs[sid]}")
            if m:
                lst.append(f"d:{m.group(1)}/{m.group(2)}")
        elif src == "trdizin":
            m = re.search(r"/yayin/detay/(\d+)", url or "")
            if m:
                lst.append(f"t:{m.group(1)}")
        elif src == "isam":
            m = re.search(r"makale\.isam\.org\.tr/handle/\d+/(\d+)", url or "")
            if m:
                lst.append(f"i:{m.group(1)}")
    crl = dict(conn.execute("SELECT doi, url FROM cr_link"))
    rows = []
    for (aid, cid, st, meth, ns, rev, conf, authors, title, journal, year, month, vol, iss, sp, ep, ano, doi, issn,
         eissn, lang) in conn.execute("""SELECT id, catalog_id, doi_status, doi_method, n_sources, review, conflicts,
            authors, title, journal, year, month, volume, issue, spage, epage, article_no, doi, issn, eissn, title_lang
            FROM article WHERE n_sources>0 AND isnad_ready=1"""):
        if set((rev or "").split(",")) & BUILTIN_BAD_REVIEW or "kaynak-farki-" in (rev or ""):
            counts["işaretli"] += 1
            continue
        if conf and set(json.loads(conf)) & BUILTIN_BAD_CONFLICT:
            counts["çelişkili"] += 1
            continue
        if is_retracted(title):
            counts["geri çekilmiş"] += 1
            continue
        how = builtin_how(conn, aid, st, meth, ns, year)
        if not how:
            counts["doğrulanamadı"] += 1
            continue
        counts[how] += 1
        au = ";".join(f"{clean(a[0])}|{clean(a[1] if len(a) > 1 else '')}" for a in json.loads(authors or "[]"))
        num = lambda x: "" if not x or not _nv(x) else (str(int(x)) if str(x).isdigit() else str(x))
        vol, iss = num(vol), num(iss)
        rows.append((-(year or 0), aid, [cid, au, title, journal or "", year, month, vol, iss, sp or "",
                                         ep or "", ano or "", doi if st == DOI_OK else "", issn or eissn or "",
                                         (lang or "")[:2], how,
                                         ";".join(sorted(set(links.get(aid, []) + (
                                             [f"u:{crl[doi].replace(';', '%3B')}"] if st == DOI_OK and doi in crl else [])),
                                             key=lambda t: "pudti".index(t[0])))]))
    rows.sort(key=lambda r: (r[0], r[1]))
    return rows, counts


def write_builtin(recs: list, path=BUILTIN_PATH):
    import gzip
    d = os.path.dirname(path)
    os.makedirs(d, exist_ok=True)
    # GitHub'ın önerdiği dosya boyutunun (50 MB) altında kalmak için 250.000 kayıtlık parçalar:
    # makale-1.jsonl.gz, makale-2.jsonl.gz, ... (derleme hepsini sırayla okur).
    per = 250_000
    import glob
    for old in glob.glob(os.path.join(d, "makale*.jsonl.gz")):
        os.remove(old)
    for k in range(0, len(recs), per):
        part = os.path.join(d, f"makale-{k // per + 1}.jsonl.gz")
        with gzip.open(part + ".tmp", "wt", encoding="utf-8", compresslevel=9) as fh:
            for rec in recs[k:k + per]:
                fh.write(json.dumps(rec, ensure_ascii=False, separators=(",", ":")) + "\n")
        os.replace(part + ".tmp", part)


ARTIMLI_STATE = os.path.join(HERE, "artimli.json")  # yayından artımlı güncellemenin kaldığı yer (depoda)
HOW_RANK = {"tek": 0, "arsiv": 1, "iki": 2, "ajans": 3}


def read_builtin(path=BUILTIN_PATH) -> list:
    import glob
    import gzip
    d = os.path.dirname(path)
    parts = sorted(glob.glob(os.path.join(d, "makale-*.jsonl.gz")),
                   key=lambda f: int(re.search(r"makale-(\d+)", f).group(1)))
    recs = []
    for f in parts:
        with gzip.open(f, "rt", encoding="utf-8") as fh:
            recs.extend(json.loads(line) for line in fh if line.strip())
    return recs


def _merge_keys(rec) -> tuple[list, str | None]:
    """Kesin anahtarlar (DergiPark makale no, DOI) ve künye anahtarı (başlık + yıl + ilk yazar soyadı)."""
    keys = [f"d:{m}" for m in re.findall(r"(?:^|;)d:[\w.-]+/(\d+)", rec[15] or "")]
    if rec[11]:
        keys.append("doi:" + rec[11].lower())
    t = fold(rec[2])
    fam = fold((rec[1] or "").split(";")[0].split("|")[0])
    weak = f"{t}|{rec[4]}|{fam}" if len(t) >= 20 and fam and rec[4] else None
    return keys, weak


def builtin_merge(conn, path=BUILTIN_PATH, log=print) -> dict:
    """Yayından artımlı güncelleme: yayımlanmış yerleşik veritabanı (data/builtin) temel alınır; bu veritabanındaki
    (yalnız son eklenen kayıtlar) kesin makaleler eklenir. Yayında olan makale (aynı DergiPark makale no, aynı DOI
    ya da aynı başlık + yıl + ilk yazar) değiştirilmez, yalnız boş alanları ve bağlantıları tamamlanır; kesinlik
    yolu güçlüyse yükseltilir. Yeni makaleler yayındaki en büyük katalog numarasından sonra numaralanır."""
    old = read_builtin(path)
    n_ret = len(old)
    old = [r for r in old if not is_retracted(r[2])]
    n_ret -= len(old)
    rows, counts = builtin_rows(conn)
    idx: dict[str, int] = {}
    weak: dict[str, int] = {}
    for i, r in enumerate(old):
        keys, w = _merge_keys(r)
        for k in keys:
            idx.setdefault(k, i)
        if w:
            weak.setdefault(w, i)
    nxt = max(int(r[0][3:]) for r in old) + 1
    n = {"yeni": 0, "tamamlanan": 0, "aynı": 0}
    for _, _, rec in rows:
        keys, w = _merge_keys(rec)
        hit = next((idx[k] for k in keys if k in idx), None)
        if hit is None and w:
            hit = weak.get(w)
        if hit is None:
            rec[0] = f"DKR{nxt:07d}"
            nxt += 1
            old.append(rec)
            i = len(old) - 1
            for k in keys:
                idx.setdefault(k, i)
            if w:
                weak.setdefault(w, i)
            n["yeni"] += 1
            continue
        cur = old[hit]
        changed = False
        for f in (5, 6, 7, 8, 9, 10, 12, 13):
            if (cur[f] in ("", None)) and rec[f] not in ("", None):
                cur[f] = rec[f]
                changed = True
        if rec[11] and not cur[11]:
            cur[11] = rec[11]
            changed = True
        if HOW_RANK.get(rec[14], 0) > HOW_RANK.get(cur[14], 0) and (rec[14] != "ajans" or cur[11] == rec[11]):
            cur[14] = rec[14]
            changed = True
        links = set(filter(None, (cur[15] or "").split(";")))
        if not set(filter(None, (rec[15] or "").split(";"))) <= links:
            links |= set(filter(None, (rec[15] or "").split(";")))
            cur[15] = ";".join(sorted(links, key=lambda t: "pudti".index(t[0])))
            changed = True
        n["tamamlanan" if changed else "aynı"] += 1
    old.sort(key=lambda r: (-(r[4] or 0), int(r[0][3:])))
    write_builtin(old, path)
    part = conn.execute("SELECT MAX(partition) FROM harvest_state WHERE source='dergipark' AND "
                        "partition LIKE 'artimli:%' AND done=1").fetchone()[0]
    if part:
        with open(ARTIMLI_STATE, "w", encoding="utf-8") as fh:
            json.dump({"son_baslangic": part.split(":")[1], "son_bolum": part, "makale": len(old)}, fh,
                      ensure_ascii=False, indent=1)
            fh.write("\n")
    log(f"yayından artımlı birleştirme: bu güncellemede kesin {len(rows):,} makale (yeni {n['yeni']:,}, yayındaki "
        f"kaydı tamamlanan {n['tamamlanan']:,}, değişmeyen {n['aynı']:,}; dışarıda: işaretli {counts['işaretli']:,}, "
        f"çelişkili {counts['çelişkili']:,}, geri çekilmiş {counts['geri çekilmiş']:,}; yayından çıkarılan geri "
        f"çekilmiş {n_ret:,}); yerleşik veritabanı {len(old):,} makale")
    return n


def stats(conn) -> dict:
    q = lambda s, *a: conn.execute(s, a).fetchone()[0]
    s = {}
    s["toplam"] = q("SELECT COUNT(*) FROM article WHERE n_sources>0")
    s["doi"] = dict(conn.execute("SELECT doi_status, COUNT(*) FROM article WHERE n_sources>0 GROUP BY doi_status"))
    s["doi_yol"] = dict(conn.execute("SELECT doi_method, COUNT(*) FROM article WHERE n_sources>0 AND doi_status=? "
                                     "GROUP BY doi_method", (DOI_OK,)))
    s["hazir"] = q("SELECT COUNT(*) FROM article WHERE n_sources>0 AND isnad_ready=1")
    s["eksik"] = {}
    for (m,) in conn.execute("SELECT missing FROM article WHERE n_sources>0 AND missing<>''"):
        for x in m.split(","):
            s["eksik"][x] = s["eksik"].get(x, 0) + 1
    s["fark"] = q("SELECT COUNT(*) FROM article WHERE n_sources>0 AND conflicts IS NOT NULL")
    s["kaynak"] = {}
    for src in SOURCES:
        s["kaynak"][src] = dict(
            kayit=q("SELECT COUNT(*) FROM source_record WHERE source=?", src),
            kapsam=q("SELECT COUNT(*) FROM source_record WHERE source=? AND in_scope=1", src),
            makale=q("SELECT COUNT(DISTINCT article_id) FROM source_record WHERE source=? AND article_id IS NOT NULL", src),
            doi=q("SELECT COUNT(*) FROM source_record WHERE source=? AND in_scope=1 AND doi IS NOT NULL", src),
            sayfa=q("SELECT COALESCE(SUM(pages),0) FROM harvest_state WHERE source=?", src),
            liste=q("SELECT MAX(total) FROM harvest_state WHERE source=? AND partition='tum'", src)
            if src != "trdizin" else q("SELECT SUM(total) FROM harvest_state WHERE source='trdizin'"),
        )
    s["kaynak_sayisi"] = dict(conn.execute("SELECT n_sources, COUNT(*) FROM article WHERE n_sources>0 GROUP BY n_sources"))
    s["coklu_baglanti"] = q("SELECT COUNT(*) FROM (SELECT article_id FROM source_record WHERE article_id IS NOT NULL "
                            "GROUP BY article_id HAVING COUNT(*)>1)")
    s["eslesme_yontemi"] = dict(conn.execute("SELECT match_method, COUNT(*) FROM source_record WHERE article_id IS NOT NULL "
                                             "GROUP BY match_method"))
    s["denetim_acik"] = q("SELECT COUNT(*) FROM match_review WHERE status='açık'")
    s["doi_bekleyen_dogrulama"] = q("SELECT COUNT(DISTINCT sr.doi) FROM source_record sr LEFT JOIN doi_check dc "
                                    "ON dc.doi=sr.doi WHERE sr.doi IS NOT NULL AND sr.in_scope=1 AND dc.doi IS NULL")
    s["doi_check"] = dict(conn.execute("SELECT status, COUNT(*) FROM doi_check GROUP BY status"))
    s["tarihsel"] = dict(conn.execute("SELECT status, COUNT(*) FROM historical_link GROUP BY status"))
    return s


def report(conn, run_id=None, before=None, title="Durum raporu", group=None) -> str:
    s = stats(conn)
    L = [f"# {title}", "", f"Zaman: {now()}" + (f" · çalışma {run_id}" if run_id else ""), ""]
    if group:
        g = conn.execute("SELECT COUNT(*), COALESCE(SUM(n_records),0), COALESCE(SUM(n_new_articles),0), "
                         "COALESCE(SUM(n_merged),0) FROM harvest_page WHERE run_id=? AND id>?",
                         (run_id, group["page_id"])).fetchone()
        L += [f"- Grup: {', '.join(SOURCE_LABEL[x] for x in group['sources'])}, {g[0]:,} sayfa, {g[1]:,} kaynak kaydı",
              f"- Bu grubun açtığı yeni tekil makale: **{g[2]:,}** · var olan makaleye bağlanan kayıt: {g[3]:,}"]
    if before is not None:
        L.append(f"- Katalogdaki artış (paralel süreçler dahil): {s['toplam'] - before:,}")
    L += [f"- Toplam tekil makale: **{s['toplam']:,}** / hedef {TARGET:,} (%{100 * s['toplam'] / TARGET:.2f})",
          f"- Hazır İSNAD 2 künyesi: **{s['hazir']:,}** (eksik alanı olan: {s['toplam'] - s['hazir']:,})", "",
          "## DOI durumu", ""]
    for k in (DOI_OK, DOI_PENDING, DOI_NONE):
        L.append(f"- {k}: {s['doi'].get(k, 0):,}")
        if k == DOI_OK:
            for m, v in sorted(s["doi_yol"].items(), key=lambda x: -x[1]):
                L.append(f"  - {m}: {v:,}")
    L += [f"- Kayıt ajansında denetim bekleyen tekil DOI: {s['doi_bekleyen_dogrulama']:,}",
          f"- Ajans denetimi sonuçları: " + ", ".join(f"{k} {v:,}" for k, v in s["doi_check"].items()), "",
          "## Kaynağa göre kapsam", "",
          "| Kaynak | Aktarılan kayıt | Kapsamda | Bağlı makale | DOI'li kayıt | Sayfa | Kaynak listesi |",
          "|---|---:|---:|---:|---:|---:|---:|"]
    for src in SOURCES:
        k = s["kaynak"][src]
        L.append(f"| {SOURCE_LABEL[src]} | {k['kayit']:,} | {k['kapsam']:,} | {k['makale']:,} | {k['doi']:,} | "
                 f"{k['sayfa']:,} | {k['liste'] if k['liste'] else '—'} |")
    L += ["", "## Birleştirme ve bekleyen eşleşmeler", "",
          "- Kaynak sayısına göre makale: " + ", ".join(f"{k} kaynak: {v:,}" for k, v in sorted(s["kaynak_sayisi"].items())),
          f"- Birden fazla kaynak bağlantısı olan makale: {s['coklu_baglanti']:,}",
          "- Eşleşme yöntemi: " + ", ".join(f"{k}: {v:,}" for k, v in s["eslesme_yontemi"].items()),
          f"- Denetim bekleyen belirsiz eşleşme: {s['denetim_acik']:,}",
          f"- Kaynaklar arası farkı işaretli makale: {s['fark']:,}",
          "- Tarihsel bağlantılar: " + (", ".join(f"{k} {v:,}" for k, v in s["tarihsel"].items()) or "kayıt yok"),
          "- Eksik alanlar: " + (", ".join(f"{k} {v:,}" for k, v in sorted(s["eksik"].items(), key=lambda x: -x[1])) or "yok"),
          "", "## Erişim hataları", ""]
    where = "WHERE run_id=?" if run_id else ""
    errs = conn.execute(f"SELECT host, http, COUNT(*), MAX(error) FROM access_log {where} GROUP BY host, http",
                        (run_id,) if run_id else ()).fetchall()
    if errs:
        for host, code, n, e in errs:
            L.append(f"- {host} HTTP {code}: {n} kez (son: {(e or '')[:120]})")
    else:
        L.append("- Bu çalışmada erişim hatası yok.")
    return "\n".join(L) + "\n"


def write_report(text, name):
    os.makedirs(REPORT_DIR, exist_ok=True)
    p = os.path.join(REPORT_DIR, name)
    with open(p, "w", encoding="utf-8") as fh:
        fh.write(text)
    return p


# ---------------------------------------------------------------------------
# Komutlar
# ---------------------------------------------------------------------------
def count_articles(conn):
    return conn.execute("SELECT COUNT(*) FROM article WHERE n_sources>0").fetchone()[0]


def run_group(conn, raw, sources, group_pages, verify_limit, log=print, do_export=True):
    before = count_articles(conn)
    page_id = conn.execute("SELECT COALESCE(MAX(id),0) FROM harvest_page").fetchone()[0]
    conn.execute("INSERT OR IGNORE INTO run(run_id,started_at,articles_before) VALUES (?,?,?)", (RUN_ID, now(), before))
    blocked = {}
    for src in sources:
        try:
            if src == "trdizin":
                harvest_trdizin(conn, raw, group_pages, log)
            else:
                harvest_oai(conn, raw, src, group_pages, log)
        except AccessError as e:
            blocked[src] = str(e)[:200]
            kind = ("ENGELLENDİ" if e.http in (401, 403, 407, 451) else
                    "YANIT HATASI" if e.http is None and "ayrıştırılamadı" in str(e) else "ERİŞİLEMEDİ")
            log(f"{src} {kind}: {e} — diğer kaynaklarla devam ediliyor")
    if verify_limit:
        verify(conn, verify_limit, log)
    n = export_csv(conn) if do_export else None
    after = count_articles(conn)
    conn.execute("UPDATE run SET finished_at=?, articles_after=?, note=? WHERE run_id=?",
                 (now(), after, json.dumps(blocked, ensure_ascii=False) or None, RUN_ID))
    text = report(conn, RUN_ID, before, title="Aktarım grubu raporu",
                  group={"page_id": page_id, "sources": sources})
    if blocked:
        text += "\n## Durdurulan kaynaklar (engel ya da yanıt hatası)\n\n" + "\n".join(f"- {SOURCE_LABEL[k]}: {v}" for k, v in blocked.items()) + "\n"
    tag = "-".join(sources)
    p = write_report(text, f"aktarim-{tag}-{dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S')}.md")
    log(text)
    log((f"CSV: {CSV_PATH} ({n:,} satır) · " if n is not None else "") + f"rapor: {p}")
    return blocked


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init")
    h = sub.add_parser("harvest")
    h.add_argument("source", choices=SOURCES)
    h.add_argument("--pages", type=int, default=1)
    v = sub.add_parser("verify")
    v.add_argument("--limit", type=int, default=200)
    hl = sub.add_parser("historical-add")
    hl.add_argument("path")
    sub.add_parser("export")
    sub.add_parser("report")
    r = sub.add_parser("run")
    r.add_argument("--sources", default="dergipark,trdizin,isam")
    r.add_argument("--group-pages", type=int, default=20)
    r.add_argument("--groups", type=int, default=1, help="0 = kaynaklar bitene kadar")
    r.add_argument("--verify", type=int, default=500, help="her grup sonunda denetlenecek DOI sayısı")
    r.add_argument("--no-export", action="store_true", help="CSV'yi bu süreç yazmasın (verify-loop yazar)")
    sub.add_parser("dp-archive", help="DergiPark dergi arşivleri: sayı tarihleri ve ISSN")
    dpp = sub.add_parser("dp-pages", help="sayfası olmayan DergiPark makalelerinin sayfalarını makale sayfasından/PDF'ten topla")
    dpp.add_argument("--limit", type=int, default=0)
    sub.add_parser("dp-update", help="aylık: DergiPark'a son aktarımdan bu yana eklenen kayıtlar (kaldığı yerden)")
    sub.add_parser("fix-bad-dois", help="bozuk DOI'leri sil, bu yüzden birleşmiş makaleleri ayır")
    vpc = sub.add_parser("verify-pages", help="sayfa farkıyla işaretli makaleleri PDF'teki basılı sayfa numaralarıyla çöz")
    vpc.add_argument("--limit", type=int, default=0)
    vpc.add_argument("--gap", type=float, default=1.0)
    dpf = sub.add_parser("dp-pdf", help="bütün DergiPark makalelerinin PDF bağlantıları (yeni makaleler önce)")
    dpf.add_argument("--limit", type=int, default=0)
    dpf.add_argument("--gap", type=float, default=1.5)
    dpf.add_argument("--retry", action="store_true", help="hata alan makaleleri yeniden dene (kendi alan adlı dergiler)")
    sub.add_parser("crossref-links", help="Crossref'ten yayıncının PDF/tam metin adresleri")
    dip = sub.add_parser("dp-issue-pdf", help="PDF bağlantıları DergiPark sayı sayfalarından (sayı başına bir istek)")
    dip.add_argument("--limit", type=int, default=0)
    dip.add_argument("--gap", type=float, default=1.5)
    dip.add_argument("--needed", action="store_true", help="veritabanındaki makaleler kapsanınca dur (yayından artımlı)")
    sub.add_parser("resolve-reviews", help="açık belirsiz eşleşmeleri güncel kurallarla yeniden değerlendir")
    sub.add_parser("builtin-export", help="eklentinin yerleşik veritabanı için kesin makaleler (data/builtin/makale.jsonl.gz)")
    sub.add_parser("builtin-merge", help="yayından artımlı: bu veritabanının kesin makalelerini yayımlanmış yerleşik veritabanına ekle")
    cb = sub.add_parser("crossref-bulk", help="Crossref önek bazında toplu DOI doğrulama ve DOI bulma")
    cb.add_argument("--max-total", type=int, default=150_000)
    rb = sub.add_parser("rebuild-all", help="bütün makaleleri yeniden üret (kaldığı yerden)")
    rb.add_argument("--name", default="isnad-denetim-1")
    vl = sub.add_parser("verify-loop", help="DOI doğrulama + CSV + genel rapor döngüsü")
    vl.add_argument("--batch", type=int, default=2000)
    vl.add_argument("--export-every", type=int, default=600, help="saniye")
    vl.add_argument("--no-report", action="store_true", help="CSV ve genel rapor yazılmasın (yayından artımlı güncelleme)")
    a = ap.parse_args(argv)

    conn = connect()
    if a.cmd == "init":
        print(f"veritabanı: {DB_PATH}")
        print(report(conn, title="Başlangıç durumu"))
        return
    if a.cmd == "export":
        print(f"{export_csv(conn):,} satır -> {CSV_PATH}")
        return
    if a.cmd == "report":
        print(report(conn))
        return
    if a.cmd == "historical-add":
        historical_add(conn, a.path)
        return
    if a.cmd == "verify":
        verify(conn, a.limit)
        return
    if a.cmd == "crossref-bulk":
        crossref_bulk(conn, log=lambda m: print(m, flush=True), max_total=a.max_total)
        return
    if a.cmd == "rebuild-all":
        rebuild_all(conn, a.name, log=lambda m: print(m, flush=True))
        return
    if a.cmd == "fix-bad-dois":
        fix_bad_dois(conn, log=lambda m: print(m, flush=True))
        return
    if a.cmd == "verify-pages":
        verify_page_conflicts(conn, a.limit, a.gap, log=lambda m: print(m, flush=True))
        return
    if a.cmd == "dp-pages":
        harvest_dp_pages(conn, a.limit, log=lambda m: print(m, flush=True))
        return
    if a.cmd == "dp-pdf":
        harvest_dp_pdf(conn, a.limit, a.gap, log=lambda m: print(m, flush=True), retry=a.retry)
        return
    if a.cmd == "crossref-links":
        crossref_links(conn, log=lambda m: print(m, flush=True))
        return
    if a.cmd == "dp-issue-pdf":
        harvest_dp_issue_pdf(conn, a.limit, a.gap, log=lambda m: print(m, flush=True), needed=a.needed)
        return
    if a.cmd == "resolve-reviews":
        resolve_reviews(conn, log=lambda m: print(m, flush=True))
        return
    if a.cmd == "builtin-export":
        builtin_export(conn)
        return
    if a.cmd == "builtin-merge":
        builtin_merge(conn, log=lambda m: print(m, flush=True))
        return
    if a.cmd == "dp-archive":
        harvest_dp_archive(conn, raw_connect(), log=lambda m: print(m, flush=True))
        return
    if a.cmd == "verify-loop":
        last = 0.0
        while True:
            n = verify(conn, a.batch)
            if not a.no_report and (time.monotonic() - last >= a.export_every or not sum(n.values())):
                rows = export_csv(conn)
                text = report(conn, title="Genel durum raporu")
                write_report(text, "son-rapor.md")
                print(f"{now()} CSV {rows:,} satır; rapor yazıldı", flush=True)
                last = time.monotonic()
            busy = conn.execute("SELECT COUNT(*) FROM harvest_state WHERE done=0").fetchone()[0]
            if not sum(n.values()):
                if not busy:
                    break
                time.sleep(60)
    raw = raw_connect()
    if a.cmd == "harvest":
        if a.source == "trdizin":
            print(harvest_trdizin(conn, raw, a.pages))
        else:
            print(harvest_oai(conn, raw, a.source, a.pages))
        return
    if a.cmd == "dp-update":
        dp_update(conn, raw, log=lambda m: print(m, flush=True))
        return
    if a.cmd == "run":
        sources = [s for s in a.sources.split(",") if s]
        g = 0
        while True:
            g += 1
            blocked = run_group(conn, raw, sources, a.group_pages, a.verify, do_export=not a.no_export)
            sources = [s for s in sources if s not in blocked]
            pending = [s for s in sources if conn.execute(
                "SELECT COUNT(*) FROM harvest_state WHERE source=? AND done=0", (s,)).fetchone()[0]
                or not conn.execute("SELECT COUNT(*) FROM harvest_state WHERE source=?", (s,)).fetchone()[0]]
            if not pending or (a.groups and g >= a.groups):
                break
            sources = pending


if __name__ == "__main__":
    main()
