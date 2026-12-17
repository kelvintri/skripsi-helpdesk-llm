#!/usr/bin/env python3
"""Parse and anonymize exported WhatsApp 1-on-1 chat files locally (100% offline).

Reads .txt and .zip exports from a local folder outside git (default:
D:\\Project\\skripsi\\wa-data\\raw), segments employee-initiated IT incidents,
skips pure greeting exchanges, handles <Media omitted>, anonymizes PII using
regex + custom_redact.json + auto-harvested contact names, and writes a review
workbook (candidates_review.xlsx + candidates_review.csv).
"""

from __future__ import annotations

import argparse
import collections
import csv
import dataclasses
import datetime as dt
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
from typing import Iterable, Optional

import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

DEFAULT_WORK_DIR = Path(r"D:\Project\skripsi\wa-data")
DEFAULT_RAW_DIR = DEFAULT_WORK_DIR / "raw"

# Regex matching standard Android/iOS WhatsApp export lines:
# - 12/03/2026, 09:01 - Sender: Message
# - 3/12/26, 9:01\u202fAM - Sender: Message
# - 12/03/26, 09.01 - Sender: Message
# - [12/03/2026, 09:01:23] Sender: Message
WA_LINE_RE = re.compile(
    r"^[\u200e\u200f\ufeff]*"
    r"(?:\[?"
    r"(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})"
    r",?\s+"
    r"(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?"
    r"(?:[\s\u202f]*([AaPp][Mm]))?"
    r"\]?\s*(?:-\s+)?)"
    r"(.*)$"
)

MEDIA_PATTERNS = [
    re.compile(r"[\u200e\u200f]*<Media omitted>", re.IGNORECASE),
    re.compile(r"[\u200e\u200f]*<Media tidak disertakan>", re.IGNORECASE),
    re.compile(r"[\u200e\u200f]*(?:image|video|audio|document|sticker|GIF|Contact card)\s+omitted", re.IGNORECASE),
    re.compile(r"[\u200e\u200f]*(?:gambar|video|audio|dokumen|stiker)\s+tidak\s+disertakan", re.IGNORECASE),
    re.compile(r"[\u200e\u200f]*\S+\.(?:jpg|jpeg|png|webp|mp4|opus|ogg|m4a|pdf|docx|xlsx|vcf)\s+\(file attached\)", re.IGNORECASE),
    re.compile(r"[\u200e\u200f]*[^/\n]+\.vcf\s+\(file attached\)", re.IGNORECASE),
]

EDITED_RE = re.compile(
    r"[\u200e\u200f]*<(?:This message was edited|Pesan ini diedit)>",
    re.IGNORECASE,
)

DELETED_MSG_RE = re.compile(
    r"^[\u200e\u200f]*(?:This message was deleted|You deleted this message|"
    r"Pesan ini dihapus|Anda menghapus pesan ini|Waiting for this message|"
    r"null)$",
    re.IGNORECASE,
)

GREETING_WORDS = {
    "pagi", "selamat", "siang", "sore", "malam", "malem", "halo", "hallo",
    "hello", "hi", "hai", "hay", "permisi", "punten", "assalamualaikum",
    "assalamu", "alaikum", "aslm", "ass", "wr", "wb", "om", "swastiastu",
    "mas", "mbak", "mba", "pak", "bapak", "bu", "ibu", "bang", "bro", "sis",
    "min", "admin", "kak", "bos", "boss", "ko", "koh", "ci", "cik", "bli",
    "it", "tim", "team", "support", "mau", "nanya", "tanya", "izin", "ijin",
    "mohon", "maaf", "ganggu", "mengganggu", "sibuk", "nggak", "enggak",
    "gak", "ga", "gk", "tdk", "tidak", "lagi", "lg", "di", "kantor", "ho",
    "ada", "waktu", "bisa", "bs", "bantu", "dibantu", "minta", "tolong",
    "cek", "ya", "yah", "yaa", "dong", "nih", "deh", "sih", "p", "ping",
    "tes", "test", "woy", "oi", "oy", "salam", "sehat", "kabar", "apa",
    "gimana", "bagaimana", "info", "infonya", "bentar", "sebentar", "dulu",
    "dl", "nya", "kah", "gak", "kan", "hehe", "wkwk", "haha",
}

CLOSING_PHRASES = {
    "makasih", "terima kasih", "terimakasih", "thanks", "thank you", "tq",
    "thx", "ty", "ok", "oke", "okay", "oke siap", "siap", "siap mas",
    "siap pak", "baik", "baik mas", "baik pak", "mantap", "mantap mas",
    "sip", "sipp", "noted", "beres", "aman", "sudah bisa", "udah bisa",
    "sudah aman", "udah aman", "sudah jalan", "udah jalan", "suksma",
    "matur suksma", "sama sama", "sama-sama", "oke makasih", "makasih mas",
    "makasih pak", "terima kasih mas", "terima kasih pak", "siap terima kasih",
}

TECH_PROBLEM_CLUES = {
    "error", "eror", "rusak", "mati", "lemot", "lambat", "putus", "wifi",
    "wi-fi", "internet", "inet", "lan", "vpn", "printer", "print", "ngeprint",
    "tinta", "toner", "macet", "jam", "paper", "laptop", "pc", "komputer",
    "monitor", "layar", "keyboard", "mouse", "baterai", "batre", "charger",
    "cas", "autocad", "cad", "office", "excel", "word", "powerpoint", "ppt",
    "outlook", "pdf", "windows", "install", "instal", "lisensi", "license",
    "aktivasi", "akun", "account", "email", "mail", "password", "sandi",
    "pass", "pw", "login", "masuk", "terkunci", "locked", "reset", "server",
    "folder", "sharing", "share", "akses", "access", "bluescreen", "bsod",
    "hang", "freeze", "restart", "nyala", "gabisa", "buka", "gagal",
    "kendala", "masalah", "trouble", "aplikasi", "app", "software",
    "hardware", "jaringan", "network", "kabel", "scan", "scanner", "anydesk",
    "teamviewer", "rustdesk", "remote", "driver", "update", "backup", "file",
    "data", "virus", "antivirus", "zoom", "teams", "telegram", "sap",
    "sketchup", "revit", "etabs", "primavera", "msproject", "project",
    "cctv", "mikrotik", "router", "switch", "nas", "synology", "erp",
    "absen", "absensi", "fingerprint", "harddisk", "ssd", "ram", "usb",
}

CONTACT_STOPWORDS = {
    "pak", "bapak", "bu", "ibu", "mas", "mbak", "mba", "bang", "bro", "kak",
    "ko", "ci", "bli", "om", "tante", "site", "proyek", "project", "ho",
    "head", "office", "kantor", "hrd", "hr", "ga", "finance", "accounting",
    "acc", "admin", "administrasi", "teknik", "engineering", "eng", "logistik",
    "logistic", "purchasing", "proc", "procurement", "qs", "qc", "qa", "hse",
    "k3", "pm", "sm", "cm", "spv", "supervisor", "manager", "mgr", "kabag",
    "direktur", "dir", "it", "support", "staff", "staf", "divisi", "dept",
    "departemen", "bagian", "tim", "team", "pt", "cv", "tbk", "konstruksi",
    "bali", "jakarta", "surabaya", "denpasar", "badung", "proyek", "lapangan",
    "gudang", "warehouse", "bengkel", "workshop", "surveyor", "drafter",
    "pelaksana", "mandor", "driver", "security", "satpam", "resepsionis",
    "new", "baru", "lama", "kantor", "kerja", "work", "wa", "hp", "nomor",
    "aset", "asset", "umum", "legal", "pajak", "audit", "koperasi", "pengadaan",
    "operasional", "produksi", "estimasi", "estimator", "interior", "sipil",
    "arsitek", "mep", "scm", "corp", "corpsec", "secretary", "sekretaris",
    "pimpinan", "komisaris", "direksi", "konsultan", "owner", "cabang",
    "pusat", "lantai", "ruang", "meja", "core", "lobby", "parkir",
}

PASSWORD_NON_SECRET_TOKENS = {
    "email", "mail", "akun", "account", "wifi", "wi-fi", "laptop", "pc",
    "windows", "outlook", "office", "saya", "aku", "ku", "nya", "kantor",
    "baru", "lama", "salah", "lupa", "terkunci", "locked", "ganti", "ubah",
    "reset", "bisa", "tidak", "gak", "ga", "gk", "tdk", "eror", "error",
    "minta", "tolong", "belum", "sudah", "udah", "apa", "gimana", "kok",
    "lagi", "masih", "tetap", "tetep", "masuk", "login", "buat", "untuk",
    "di", "ke", "dari", "yang", "yg", "ini", "itu", "server", "folder",
    "anydesk", "teamviewer", "vpn", "aplikasi", "app", "komputer", "hp",
}

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b")
URL_RE = re.compile(r"https?://[^\s<>\"']+")
MEETING_ID_RE = re.compile(r"(?i)\b(meeting\s*id)\s*[:=]\s*[\d\s\-]{8,15}\b")
PASSCODE_RE = re.compile(r"(?i)\b(passcode)\s*[:=]\s*[^\s,;]{3,32}")
UNC_RE = re.compile(r"\\\\(?:[A-Za-z0-9._\-]+)(?:\\[^\s,;\"'()<>]+)+")
IPV4_RE = re.compile(r"\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{1,5}))?\b")
PHONE_RE = re.compile(
    r"(?<!\d)(?:\+62|62|0)[\s\-]?8\d{1,2}[\s\-]?\d{3,4}[\s\-]?\d{3,5}(?!\d)"
)
LANDLINE_RE = re.compile(
    r"(?<!\d)(?:\+62|62|0)(?:21|22|24|31|361|362|366|61|711)[\s\-]?\d{3,4}[\s\-]?\d{3,4}(?!\d)"
)
REMOTE_CTX_RE = re.compile(
    r"(?i)\b(anydesk|any\s*desk|teamviewer|team\s*viewer|rustdesk|id\s*remote|remote\s*id|id\s*ad)\b"
    r"([^\n]{0,20}?)(\b\d{1,3}(?:[\s\-]?\d{3}){2,3}\b|\b\d{9,10}\b)"
)
STANDALONE_REMOTE_RE = re.compile(r"(?<!\d)(?:\d{3}\s\d{3}\s\d{3,4}|\d\s\d{3}\s\d{3}\s\d{3})(?!\d)")
PASSWORD_RE = re.compile(
    r"(?i)\b(password|pass|pw|kata\s+sandi|sandi|pin)\b(\s*(?:nya)?\s*(?:[:=\-]|adalah)?\s*)([^\s,;\"'()]{3,40})"
)
RP_NOMINAL_RE = re.compile(
    r"(?i)\b(?:rp\.?|idr)\s*\d[\d.,]*(?:\s*(?:rb|ribu|jt|juta|m|miliar))?\b"
)

AUDIT_HONORIFIC_NAME_RE = re.compile(
    r"(?i)\b(pak|bapak|bu|ibu|mas|mbak|mba|ko|ci|bli|kak|bang)\s+([a-z]{3,20})\b"
)
AUDIT_LONG_DIGITS_RE = re.compile(r"(?<!\d)\d{6,}(?!\d)")
AUDIT_SENSITIVE_KW_RE = re.compile(
    r"(?i)\b(password|sandi|pw|pin|nik|ktp|rekening|anydesk|teamviewer|rustdesk|pt\.)\b"
)
AUDIT_NON_NAME_WORDS = {
    "untuk", "utk", "boleh", "bs", "bisa", "hari", "besok", "nanti", "kapan",
    "apakah", "tapi", "kalau", "kalo", "klo", "buat", "jadi", "dalam", "pada",
    "aku", "saya", "kami", "kita", "kok", "koq", "tau", "punya", "sempet",
    "sampe", "sampai", "sekarang", "skrg", "biasanya", "thankyou", "terimakasih",
    "terima", "makasi", "makasih", "spy", "supaya", "agar", "connect", "tutorial",
    "diruang", "ruang", "lngsng", "langsung", "brow", "bro", "eeee", "kepala",
    "nitro", "laptopnya", "wifinya", "passwordnya", "lisencenya", "lisensinya",
    "excelnya", "printernya", "komputernya", "ini", "itu", "nya", "mau", "udah",
    "sudah", "belum", "masih", "lagi", "kemarin", "tadi", "juga", "sama",
    "dengan", "dari", "yang", "yg", "dan", "atau", "jika", "bila", "soalnya",
    "karena", "karna", "terus", "trus", "gimana", "bagaimana", "kenapa", "knp",
    "tolong", "mintol", "minta", "bantu", "dibantu", "cek", "maaf", "mohon",
}


@dataclasses.dataclass
class WaMessage:
    timestamp: dt.datetime
    sender: str
    text: str
    is_system: bool = False


@dataclasses.dataclass
class CandidateReport:
    cand_id: str
    source_anon_id: str
    bulan: str
    jumlah_bubble: int
    pesan_anonim: str
    pii_audit_flag: str
    lolos_review: str = "YA"
    catatan_review: str = ""


def _normalize_repeated_chars(word: str) -> str:
    return re.sub(r"(.)\1{2,}", r"\1", word)


def _strip_media_and_edited(text: str) -> tuple[str, bool]:
    cleaned = EDITED_RE.sub("", text).strip()
    if DELETED_MSG_RE.match(cleaned):
        return "", False
    had_media = False
    for pat in MEDIA_PATTERNS:
        if pat.search(cleaned):
            had_media = True
            cleaned = pat.sub(" [lampiran] ", cleaned)
    cleaned = re.sub(r"(?:\s*\[lampiran\]\s*)+", " [lampiran] ", cleaned)
    cleaned = re.sub(r"[ \t]+", " ", cleaned).strip()
    return cleaned, had_media


def is_pure_greeting(text: str, extra_names: set[str] | None = None) -> bool:
    plain = text.replace("[lampiran]", " ")
    tokens = re.findall(r"[a-zA-Z0-9]+", plain.lower())
    if not tokens:
        return True
    if len(tokens) > 12:
        return False
    norm_tokens = [_normalize_repeated_chars(t) for t in tokens]
    if any(t in TECH_PROBLEM_CLUES for t in norm_tokens):
        return False
    allowed = GREETING_WORDS | (extra_names or set())
    return all(t in allowed for t in norm_tokens)


def is_pure_closing(text: str) -> bool:
    plain = re.sub(r"[^a-z0-9\s]", " ", text.lower())
    plain = re.sub(r"\s+", " ", plain).strip()
    if not plain:
        return True
    if plain in CLOSING_PHRASES:
        return True
    words = [_normalize_repeated_chars(w) for w in plain.split()]
    if len(words) <= 6 and any(w in {"makasih", "terimakasih", "thanks", "tq", "thx", "suksma"} for w in words):
        if not any(w in TECH_PROBLEM_CLUES for w in words):
            return True
    return False


def _detect_date_order(
    raw_tuples: list[tuple[int, int, int, int, int, int, Optional[str]]],
    override: Optional[str],
) -> str:
    if override in {"DMY", "MDY"}:
        return override
    dmy_impossible = any(p2 > 12 for p1, p2, *_ in raw_tuples)
    mdy_impossible = any(p1 > 12 for p1, p2, *_ in raw_tuples)
    if mdy_impossible and not dmy_impossible:
        return "DMY"
    if dmy_impossible and not mdy_impossible:
        return "MDY"

    # Break ambiguity by counting backward timestamp inversions
    def score(order: str) -> tuple[int, int]:
        invalid = 0
        inversions = 0
        prev: Optional[dt.datetime] = None
        for p1, p2, yr, hr, mn, sec, ampm in raw_tuples:
            ts = _make_datetime(p1, p2, yr, hr, mn, sec, ampm, order)
            if ts is None:
                invalid += 1
                continue
            if prev is not None and ts < prev:
                inversions += 1
            prev = ts
        return invalid, inversions

    s_mdy = score("MDY")
    s_dmy = score("DMY")
    return "DMY" if s_dmy < s_mdy else "MDY"


def _make_datetime(
    p1: int,
    p2: int,
    yr: int,
    hr: int,
    mn: int,
    sec: int,
    ampm: Optional[str],
    order: str,
) -> Optional[dt.datetime]:
    year = yr + 2000 if yr < 100 else yr
    day, month = (p1, p2) if order == "DMY" else (p2, p1)
    hour = hr
    if ampm:
        ap = ampm.lower()
        if ap == "pm" and hour < 12:
            hour += 12
        elif ap == "am" and hour == 12:
            hour = 0
    try:
        return dt.datetime(year, month, day, hour, mn, sec)
    except ValueError:
        return None


def parse_whatsapp_text(content: str, *, date_format: Optional[str] = None) -> list[WaMessage]:
    raw_entries: list[tuple[tuple[int, int, int, int, int, int, Optional[str]], str]] = []
    for line in content.splitlines():
        m = WA_LINE_RE.match(line)
        if m:
            p1, p2, yr = int(m.group(1)), int(m.group(2)), int(m.group(3))
            hr, mn = int(m.group(4)), int(m.group(5))
            sec = int(m.group(6)) if m.group(6) else 0
            ampm = m.group(7)
            rest = m.group(8)
            raw_entries.append(((p1, p2, yr, hr, mn, sec, ampm), rest))
        elif raw_entries:
            prev_ts, prev_rest = raw_entries[-1]
            raw_entries[-1] = (prev_ts, f"{prev_rest}\n{line}")

    if not raw_entries:
        return []

    order = _detect_date_order([t for t, _ in raw_entries], date_format)
    messages: list[WaMessage] = []
    for tup, rest in raw_entries:
        ts = _make_datetime(*tup, order)
        if ts is None:
            continue
        colon_idx = rest.find(": ")
        if colon_idx == -1:
            messages.append(WaMessage(timestamp=ts, sender="", text=rest.strip(), is_system=True))
        else:
            sender = rest[:colon_idx].strip().lstrip("\u200e\u200f")
            body = rest[colon_idx + 2 :].strip()
            messages.append(WaMessage(timestamp=ts, sender=sender, text=body, is_system=False))
    return messages


def extract_contact_from_filename(filename: str) -> Optional[str]:
    stem = Path(filename).stem
    for prefix in ("WhatsApp Chat with ", "Chat WhatsApp dengan ", "WhatsApp Chat - "):
        if stem.lower().startswith(prefix.lower()):
            return stem[len(prefix) :].strip()
    return None


def load_raw_chats(raw_dir: Path, *, date_format: Optional[str] = None) -> list[tuple[str, Optional[str], list[WaMessage]]]:
    chats: list[tuple[str, Optional[str], list[WaMessage]]] = []
    if not raw_dir.exists():
        return chats
    for path in sorted(raw_dir.iterdir()):
        if not path.is_file():
            continue
        ext = path.suffix.lower()
        if ext == ".txt":
            text = path.read_text(encoding="utf-8", errors="replace")
            msgs = parse_whatsapp_text(text, date_format=date_format)
            chats.append((path.name, extract_contact_from_filename(path.name), msgs))
        elif ext == ".zip":
            with zipfile.ZipFile(path, "r") as zf:
                txt_names = [n for n in zf.namelist() if n.lower().endswith(".txt")]
                if not txt_names:
                    continue
                with zf.open(txt_names[0], "r") as fp:
                    text = fp.read().decode("utf-8", errors="replace")
                contact = extract_contact_from_filename(txt_names[0]) or extract_contact_from_filename(path.name)
                msgs = parse_whatsapp_text(text, date_format=date_format)
                chats.append((path.name, contact, msgs))
    return chats


def detect_self_senders(
    chats: list[tuple[str, Optional[str], list[WaMessage]]],
    explicit_self: list[str],
) -> set[str]:
    if explicit_self:
        return {s.strip() for s in explicit_self if s.strip()}

    sender_file_counts: collections.Counter[str] = collections.Counter()
    for _, _, msgs in chats:
        senders = {m.sender for m in msgs if not m.is_system and m.sender}
        for s in senders:
            sender_file_counts[s] += 1

    if len(chats) >= 2 and sender_file_counts:
        top_sender, top_count = sender_file_counts.most_common(1)[0]
        if top_count >= max(2, int(len(chats) * 0.5)):
            return {top_sender}

    # Single-file fallback: sender that does NOT match contact name in filename
    if len(chats) == 1:
        _, contact, msgs = chats[0]
        senders = {m.sender for m in msgs if not m.is_system and m.sender}
        if contact and len(senders) == 2:
            others = [s for s in senders if s.casefold() != contact.casefold()]
            if len(others) == 1:
                return {others[0]}
    return set()


def split_episodes(
    messages: list[WaMessage],
    *,
    episode_gap_hours: float = 12.0,
    next_day_gap_hours: float = 4.0,
) -> list[list[WaMessage]]:
    non_sys = [m for m in messages if not m.is_system]
    if not non_sys:
        return []
    episodes: list[list[WaMessage]] = [[non_sys[0]]]
    for msg in non_sys[1:]:
        prev = episodes[-1][-1]
        gap_hours = (msg.timestamp - prev.timestamp).total_seconds() / 3600.0
        new_day = msg.timestamp.date() > prev.timestamp.date()
        if gap_hours >= episode_gap_hours or (new_day and gap_hours >= next_day_gap_hours):
            episodes.append([msg])
        else:
            episodes[-1].append(msg)
    return episodes


def extract_initial_report_from_episode(
    episode: list[WaMessage],
    self_senders: set[str],
    *,
    burst_gap_minutes: float = 15.0,
    min_chars: int = 8,
    extra_greeting_names: set[str] | None = None,
) -> tuple[Optional[tuple[str, int, dt.datetime]], str]:
    """Return ((report_text, bubble_count, first_ts), status_reason)."""
    if not episode:
        return None, "empty"

    self_lower = {s.casefold() for s in self_senders}
    if episode[0].sender.casefold() in self_lower:
        return None, "outbound_it"

    reporter = episode[0].sender.casefold()

    def collect_burst(start_idx: int) -> tuple[list[WaMessage], int]:
        burst: list[WaMessage] = []
        idx = start_idx
        while idx < len(episode):
            cur = episode[idx]
            if cur.sender.casefold() != reporter:
                break
            if burst:
                gap_min = (cur.timestamp - burst[-1].timestamp).total_seconds() / 60.0
                if gap_min > burst_gap_minutes:
                    break
            burst.append(cur)
            idx += 1
        return burst, idx

    idx = 0
    greeting_rounds = 0
    while idx < len(episode):
        # Move to reporter message if needed
        if episode[idx].sender.casefold() != reporter:
            break
        burst, next_idx = collect_burst(idx)
        cleaned_parts: list[str] = []
        had_media = False
        for msg in burst:
            c, mflag = _strip_media_and_edited(msg.text)
            if mflag:
                had_media = True
            if c:
                cleaned_parts.append(c)

        joined = " ".join(cleaned_parts).strip()
        joined = re.sub(r"(?:\s*\[lampiran\]\s*)+", " [lampiran] ", joined).strip()
        without_media_tag = joined.replace("[lampiran]", "").strip(" \t\r\n.,!?-:")

        if not without_media_tag:
            if had_media:
                return None, "media_only"
            return None, "deleted_or_empty"

        if is_pure_greeting(joined, extra_greeting_names) and greeting_rounds < 2:
            # Skip IT's short greeting reply and inspect next reporter burst
            greeting_rounds += 1
            it_idx = next_idx
            while it_idx < len(episode) and episode[it_idx].sender.casefold() in self_lower:
                it_idx += 1
            if it_idx < len(episode) and episode[it_idx].sender.casefold() == reporter:
                gap_h = (episode[it_idx].timestamp - burst[-1].timestamp).total_seconds() / 3600.0
                if gap_h <= 4.0:
                    idx = it_idx
                    continue
            return None, "greeting_only"

        if is_pure_closing(joined):
            return None, "closing_or_thanks"

        plain_len = len(joined.replace("[lampiran]", "").strip())
        if plain_len < min_chars:
            return None, "too_short"

        return (joined, len(burst), burst[0].timestamp), "ok"

    return None, "no_substantive_turn"


def ensure_custom_redact_template(path: Path) -> dict:
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    template = {
        "_catatan": (
            "Isi daftar entitas sensitif PT XYZ di sini (file ini berada di luar git). "
            "Jalankan ulang wa_parse_anonymize.py setelah mengisi."
        ),
        "company_names": [],
        "site_project_names": [],
        "it_staff_names": [],
        "person_names": [],
        "internal_domains": [],
        "extra_replacements": {},
        "exclude_keywords": [],
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(template, indent=2, ensure_ascii=False), encoding="utf-8")
    return template


def harvest_name_tokens(names: Iterable[str]) -> tuple[list[str], list[str]]:
    """Split contact/sender names into full phrases and safe individual name tokens."""
    full_phrases: set[str] = set()
    tokens: set[str] = set()
    for raw in names:
        if not raw:
            continue
        clean = re.sub(r"[()\[\]\-_,./]+", " ", raw).strip()
        if len(clean) >= 4 and clean.lower() not in CONTACT_STOPWORDS:
            full_phrases.add(clean)
        for tok in re.findall(r"[A-Za-z]{4,}", clean):
            low = tok.lower()
            if low in CONTACT_STOPWORDS or low in TECH_PROBLEM_CLUES or low in GREETING_WORDS:
                continue
            tokens.add(tok)
    return sorted(full_phrases, key=len, reverse=True), sorted(tokens, key=len, reverse=True)


def _replace_terms(
    text: str,
    terms: Iterable[str],
    replacement: str,
    *,
    allow_repeated_last_char: bool = False,
) -> str:
    sorted_terms = sorted({t.strip() for t in terms if t and t.strip()}, key=len, reverse=True)
    for term in sorted_terms:
        low = term.lower()
        if low == "pin":
            # Avoid replacing technical PIN phrases ("lupa pin", "pin laptop", "pin: [KATA_SANDI]")
            pattern = re.compile(
                r"(?i)(?<!\w)"
                r"(?<!lupa\s)(?<!reset\s)(?<!ganti\s)(?<!ubah\s)(?<!masukkan\s)(?<!isi\s)(?<!kode\s)(?<!salah\s)"
                r"pin+"
                r"(?!\s*(?:[:=]|\d|laptop|pc|windows|login|akun|email|atm|hp|\[KATA_SANDI\]))"
                r"(?!\w)"
            )
        elif allow_repeated_last_char and len(term) >= 3 and term[-1].isalpha():
            body = re.escape(term[:-1])
            last = re.escape(term[-1])
            pattern = re.compile(rf"(?<!\w){body}{last}+(?!\w)", re.IGNORECASE)
        else:
            pattern = re.compile(rf"(?<!\w){re.escape(term)}(?!\w)", re.IGNORECASE)
        text = pattern.sub(replacement, text)
    return text


def anonymize_text(
    text: str,
    *,
    custom_dict: dict,
    auto_person_terms: list[str],
    auto_it_terms: list[str],
) -> tuple[str, str]:
    out = text

    # 1. Emails, URLs, Meeting IDs/Passcodes
    out = EMAIL_RE.sub("[EMAIL]", out)
    out = URL_RE.sub("[TAUTAN]", out)
    out = MEETING_ID_RE.sub(r"\1: [ID_MEETING]", out)
    out = PASSCODE_RE.sub(r"\1: [KATA_SANDI]", out)

    # 2. UNC server paths (\\192.168.1.5\share or \\fileserver\proyek)
    out = UNC_RE.sub("[ALAMAT_SERVER]", out)

    # 3. IPv4 addresses (validate octets 0..255)
    def _ip_repl(m: re.Match[str]) -> str:
        octets = [int(m.group(i)) for i in range(1, 5)]
        if all(0 <= o <= 255 for o in octets):
            return "[IP_INTERNAL]"
        return m.group(0)

    out = IPV4_RE.sub(_ip_repl, out)

    # 4. Passwords / PINs (careful not to eat non-secret nouns or nickname "Pin")
    def _pw_repl(m: re.Match[str]) -> str:
        kw, sep, val = m.group(1), m.group(2), m.group(3)
        val_clean = val.strip(".,!?")
        low = val_clean.lower()
        kw_low = kw.lower()
        has_explicit_sep = any(ch in sep for ch in (":", "=")) or "nya" in sep.lower()
        if low in PASSWORD_NON_SECRET_TOKENS or low in TECH_PROBLEM_CLUES:
            return m.group(0)
        if kw_low == "pin":
            # "Pin" is also an IT nickname; only redact PIN values that are digits (or after : / =)
            if re.fullmatch(r"\d{4,8}", val_clean) or (any(ch in sep for ch in (":", "=")) and re.search(r"\d", val_clean)):
                return f"{kw}{sep}[KATA_SANDI]"
            return m.group(0)
        looks_like_secret = bool(re.search(r"\d", val_clean)) or (
            bool(re.search(r"[^A-Za-z0-9]", val_clean)) and len(val_clean) >= 5
        )
        if has_explicit_sep or looks_like_secret:
            return f"{kw}{sep}[KATA_SANDI]"
        return m.group(0)

    out = PASSWORD_RE.sub(_pw_repl, out)

    # 5. Remote desktop IDs (AnyDesk / TeamViewer / RustDesk)
    out = REMOTE_CTX_RE.sub(lambda m: f"{m.group(1)}{m.group(2)}[ID_REMOTE]", out)
    out = STANDALONE_REMOTE_RE.sub("[ID_REMOTE]", out)

    # 6. Indonesian mobile & landline phone numbers + currency nominals
    out = PHONE_RE.sub("[NO_TELP]", out)
    out = LANDLINE_RE.sub("[NO_TELP]", out)
    out = RP_NOMINAL_RE.sub("[NOMINAL]", out)

    # 7. Custom dictionary replacements (company, sites, internal domains, staff, persons)
    out = _replace_terms(out, custom_dict.get("internal_domains", []), "[DOMAIN_INTERNAL]")
    out = _replace_terms(out, custom_dict.get("company_names", []), "PT XYZ")
    out = _replace_terms(out, custom_dict.get("site_project_names", []), "[SITE_PROYEK]")
    out = _replace_terms(
        out,
        list(custom_dict.get("it_staff_names", [])) + auto_it_terms,
        "[STAF_IT]",
        allow_repeated_last_char=True,
    )
    out = _replace_terms(
        out,
        list(custom_dict.get("person_names", [])) + auto_person_terms,
        "[NAMA]",
    )
    for src, dst in custom_dict.get("extra_replacements", {}).items():
        out = _replace_terms(out, [src], str(dst))

    # Clean repeated spaces
    out = re.sub(r"[ \t]+", " ", out).strip()

    # 8. Build manual PII audit flags
    flags: list[str] = []
    for m in AUDIT_HONORIFIC_NAME_RE.finditer(out):
        cand_word = m.group(2).lower()
        if cand_word in (
            GREETING_WORDS | TECH_PROBLEM_CLUES | CONTACT_STOPWORDS | AUDIT_NON_NAME_WORDS
        ):
            continue
        flags.append(f"CEK_NAMA({m.group(1)} {m.group(2)})")

    for m in AUDIT_LONG_DIGITS_RE.finditer(out):
        flags.append(f"CEK_ANGKA({m.group(0)})")

    for m in AUDIT_SENSITIVE_KW_RE.finditer(out):
        kw = m.group(1).lower()
        if kw in {"password", "sandi", "pw", "pin"} and "[KATA_SANDI]" in out:
            continue
        if kw in {"anydesk", "teamviewer", "rustdesk"} and "[ID_REMOTE]" in out:
            continue
        flags.append(f"CEK_KW({m.group(1)})")

    dedup_flags = list(dict.fromkeys(flags))
    return out, "; ".join(dedup_flags)


def write_review_files(candidates: list[CandidateReport], work_dir: Path) -> tuple[Path, Path]:
    work_dir.mkdir(parents=True, exist_ok=True)
    csv_path = work_dir / "candidates_review.csv"
    xlsx_path = work_dir / "candidates_review.xlsx"

    fieldnames = [
        "cand_id",
        "source_anon_id",
        "bulan",
        "jumlah_bubble",
        "pesan_anonim",
        "pii_audit_flag",
        "lolos_review",
        "catatan_review",
    ]
    with csv_path.open("w", encoding="utf-8-sig", newline="") as fp:
        writer = csv.DictWriter(fp, fieldnames=fieldnames)
        writer.writeheader()
        for c in candidates:
            writer.writerow(dataclasses.asdict(c))

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Review_Kandidat"

    header_fill = PatternFill("solid", fgColor="1F4E78")
    header_font = Font(bold=True, color="FFFFFF", size=11)
    warn_fill = PatternFill("solid", fgColor="FFF2CC")
    reject_fill = PatternFill("solid", fgColor="F2F2F2")
    reject_font = Font(color="7F7F7F", italic=True)
    ok_fill = PatternFill("solid", fgColor="FFFFFF")

    ws.append(fieldnames)
    for col_idx in range(1, len(fieldnames) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    for row_idx, c in enumerate(candidates, start=2):
        row_vals = [
            c.cand_id,
            c.source_anon_id,
            c.bulan,
            c.jumlah_bubble,
            c.pesan_anonim,
            c.pii_audit_flag,
            c.lolos_review,
            c.catatan_review,
        ]
        ws.append(row_vals)
        is_rejected = c.lolos_review.upper() != "YA"
        row_fill = reject_fill if is_rejected else (warn_fill if c.pii_audit_flag else ok_fill)
        for col_idx in range(1, len(fieldnames) + 1):
            cell = ws.cell(row=row_idx, column=col_idx)
            cell.fill = row_fill
            if is_rejected:
                cell.font = reject_font
            cell.alignment = Alignment(
                vertical="top",
                horizontal="center" if col_idx in (1, 2, 3, 4, 7) else "left",
                wrap_text=True,
            )

    if candidates:
        dv = DataValidation(type="list", formula1='"YA,TIDAK"', allow_blank=False)
        dv.error = "Pilih YA atau TIDAK"
        ws.add_data_validation(dv)
        dv.add(f"G2:G{len(candidates) + 1}")

    widths = {"A": 12, "B": 15, "C": 11, "D": 14, "E": 72, "F": 32, "G": 14, "H": 26}
    for col_letter, width in widths.items():
        ws.column_dimensions[col_letter].width = width
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:H{max(2, len(candidates) + 1)}"

    try:
        wb.save(xlsx_path)
    except PermissionError:
        print(
            f"[PERINGATAN] Tidak dapat menimpa {xlsx_path} karena sedang terbuka di Excel.\n"
            "             Tutup dulu file Excel tersebut lalu jalankan ulang perintah ini "
            "(candidates_review.csv sudah diperbarui).",
            file=sys.stderr,
        )
    return csv_path, xlsx_path


def run_pipeline(
    *,
    raw_dir: Path,
    work_dir: Path,
    explicit_self: list[str],
    date_format: Optional[str],
    episode_gap_hours: float,
    next_day_gap_hours: float,
    burst_gap_minutes: float,
    min_chars: int,
    since_month: Optional[str] = None,
    until_month: Optional[str] = None,
) -> tuple[list[CandidateReport], collections.Counter[str]]:
    chats = load_raw_chats(raw_dir, date_format=date_format)
    if not chats:
        return [], collections.Counter({"no_files": 1})

    self_senders = detect_self_senders(chats, explicit_self)
    custom_dict = ensure_custom_redact_template(work_dir / "custom_redact.json")

    # Harvest names from contacts & senders for automatic anonymization
    all_contacts: list[str] = []
    all_reporter_senders: list[str] = []
    self_lower = {s.casefold() for s in self_senders}
    for _, contact, msgs in chats:
        if contact:
            all_contacts.append(contact)
        for m in msgs:
            if not m.is_system and m.sender and m.sender.casefold() not in self_lower:
                all_reporter_senders.append(m.sender)

    it_full, it_toks = harvest_name_tokens(self_senders)
    person_full, person_toks = harvest_name_tokens(all_contacts + all_reporter_senders)
    auto_it_terms = list(dict.fromkeys(it_full + it_toks))
    auto_person_terms = list(dict.fromkeys(person_full + person_toks))
    custom_it_greeting = {
        _normalize_repeated_chars(t.lower())
        for t in custom_dict.get("it_staff_names", [])
        if t and t.strip()
    }
    extra_greeting_names = {t.lower() for t in it_toks} | custom_it_greeting

    # Save local inspection file for auto-detected names (strictly outside git)
    work_dir.mkdir(parents=True, exist_ok=True)
    (work_dir / "_auto_detected_names.txt").write_text(
        "=== STAF IT TERDETEKSI ===\n"
        + "\n".join(sorted(self_senders))
        + "\n\n=== TOKEN NAMA OTOMATIS (PERSON) ===\n"
        + "\n".join(auto_person_terms)
        + "\n",
        encoding="utf-8",
    )

    exclude_terms = [
        re.compile(rf"(?<!\w){re.escape(kw.strip())}(?!\w)", re.IGNORECASE)
        for kw in custom_dict.get("exclude_keywords", [])
        if kw and kw.strip()
    ]

    stats: collections.Counter[str] = collections.Counter()
    chat_map: dict[str, str] = {}
    seen_hashes: set[str] = set()
    candidates: list[CandidateReport] = []

    for chat_idx, (filename, _, msgs) in enumerate(chats, start=1):
        anon_chat_id = f"CHAT-{chat_idx:03d}"
        chat_map[anon_chat_id] = filename
        episodes = split_episodes(
            msgs,
            episode_gap_hours=episode_gap_hours,
            next_day_gap_hours=next_day_gap_hours,
        )
        stats["total_files"] += 1
        stats["total_episodes"] += len(episodes)

        for ep in episodes:
            result, reason = extract_initial_report_from_episode(
                ep,
                self_senders,
                burst_gap_minutes=burst_gap_minutes,
                min_chars=min_chars,
                extra_greeting_names=extra_greeting_names,
            )
            if result is None:
                stats[f"skip_{reason}"] += 1
                continue

            raw_report, bubble_count, first_ts = result
            if any(pat.search(raw_report) for pat in exclude_terms):
                stats["skip_excluded_keyword"] += 1
                continue
            month_str = first_ts.strftime("%Y-%m")
            if since_month and month_str < since_month:
                stats["skip_out_of_range"] += 1
                continue
            if until_month and month_str > until_month:
                stats["skip_out_of_range"] += 1
                continue

            anon_text, audit_flag = anonymize_text(
                raw_report,
                custom_dict=custom_dict,
                auto_person_terms=auto_person_terms,
                auto_it_terms=auto_it_terms,
            )
            norm_key = hashlib.sha256(re.sub(r"\s+", " ", anon_text.lower()).encode("utf-8")).hexdigest()
            if norm_key in seen_hashes:
                stats["skip_duplicate"] += 1
                continue
            seen_hashes.add(norm_key)

            cand_id = f"CAND-{len(candidates) + 1:03d}"
            candidates.append(
                CandidateReport(
                    cand_id=cand_id,
                    source_anon_id=anon_chat_id,
                    bulan=month_str,
                    jumlah_bubble=bubble_count,
                    pesan_anonim=anon_text,
                    pii_audit_flag=audit_flag,
                )
            )
            stats["kept_candidates"] += 1
            if audit_flag:
                stats["flagged_for_audit"] += 1

    curation_path = work_dir / "_curation_decisions.json"
    curation_map: dict[str, dict[str, str]] = {}
    if curation_path.exists():
        curation_map = json.loads(curation_path.read_text(encoding="utf-8"))

    for c in candidates:
        if c.cand_id in curation_map:
            dec = curation_map[c.cand_id]
            c.lolos_review = dec.get("lolos_review", c.lolos_review)
            c.catatan_review = dec.get("catatan_review", c.catatan_review)

    stats["approved_ya"] = sum(1 for c in candidates if c.lolos_review.upper() == "YA")
    stats["rejected_tidak"] = sum(1 for c in candidates if c.lolos_review.upper() != "YA")

    (work_dir / "_private_chat_map.json").write_text(
        json.dumps(chat_map, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    write_review_files(candidates, work_dir)
    return candidates, stats


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Parse, potong insiden, dan anonimisasi ekspor chat WhatsApp secara lokal."
    )
    p.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    p.add_argument("--work-dir", type=Path, default=DEFAULT_WORK_DIR)
    p.add_argument(
        "--self-name",
        default="",
        help="Nama tampilan WA staf IT (pisah koma jika lebih dari satu; kosong = deteksi otomatis).",
    )
    p.add_argument(
        "--date-format",
        choices=["DMY", "MDY"],
        default=None,
        help="Paksa format tanggal ekspor WA (default: deteksi otomatis per file).",
    )
    p.add_argument("--episode-gap-hours", type=float, default=12.0)
    p.add_argument("--next-day-gap-hours", type=float, default=4.0)
    p.add_argument("--burst-gap-minutes", type=float, default=15.0)
    p.add_argument("--min-chars", type=int, default=8)
    p.add_argument(
        "--since",
        default=None,
        help="Filter batas awal bulan (format YYYY-MM, misal 2025-09).",
    )
    p.add_argument(
        "--until",
        default=None,
        help="Filter batas akhir bulan inklusif (format YYYY-MM, misal 2026-12).",
    )
    return p


def main(argv: Optional[list[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    explicit_self = [s.strip() for s in args.self_name.split(",") if s.strip()]

    candidates, stats = run_pipeline(
        raw_dir=args.raw_dir,
        work_dir=args.work_dir,
        explicit_self=explicit_self,
        date_format=args.date_format,
        episode_gap_hours=args.episode_gap_hours,
        next_day_gap_hours=args.next_day_gap_hours,
        burst_gap_minutes=args.burst_gap_minutes,
        min_chars=args.min_chars,
        since_month=args.since,
        until_month=args.until,
    )

    if stats.get("no_files"):
        print(f"Belum ada berkas .txt/.zip di {args.raw_dir}")
        return 1

    print("\n=== Ringkasan Parsing & Anonimisasi WA (100% Lokal) ===")
    for k, v in sorted(stats.items()):
        print(f"  {k:<24}: {v}")
    print(f"\nBerkas review siap diperiksa:")
    print(f"  - {args.work_dir / 'candidates_review.xlsx'}")
    print(f"  - {args.work_dir / 'candidates_review.csv'}")
    print(f"  - Kamus kustom (isi nama PT/site/orang tambahan): {args.work_dir / 'custom_redact.json'}")
    print(
        "\nLangkah berikutnya: buka candidates_review.xlsx, cek baris berwarna kuning (pii_audit_flag), "
        "ubah lolos_review jadi TIDAK untuk chat non-TI/pribadi, lalu jalankan wa_build_sheets.py."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
