#!/usr/bin/env python3
"""Fast semi-automatic WhatsApp chat exporter via local USB ADB / uiautomator2.

Safety guarantees:
- 100% local offline over USB (no cloud/AI transmission).
- Verifies foreground package is com.whatsapp and inside an open chat before tapping.
- Hard guard refuses to tap any node matching destructive terms
  (delete/clear/block/report/exit/archive/mute/hapus/bersihkan/blokir) on EVERY step.
- Semi-auto mode: user opens each relevant employee chat on the phone and presses Enter
  on the laptop, eliminating risk of exporting personal chats.

Speed:
- Uses uiautomator2 persistent local USB service (~130ms/dump) when available for
  ~2-4s total per chat, with automatic fallback to pure ADB CLI.
- Auto-presses Back after saving so the phone immediately returns to the chat list.
"""

from __future__ import annotations

import argparse
import dataclasses
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Iterable, Optional

try:
    import uiautomator2 as u2  # type: ignore[import-not-found]
except ImportError:
    u2 = None

DEFAULT_OUT_DIR = Path(r"D:\Project\skripsi\wa-data\raw")
DEFAULT_PHONE_DIR = "/sdcard/Download/Saved shares"
DEFAULT_TARGET_LABEL = "File Manager, Save to File Manager|Save to File Manager"
REMOTE_UI_XML = "/sdcard/wa_ui_tmp.xml"

WHATSAPP_PACKAGES = {"com.whatsapp", "com.whatsapp.w4b"}

FORBIDDEN_PATTERN = re.compile(
    r"\b("
    r"delete|clear|hapus|bersihkan|block|blokir|report|laporkan|"
    r"exit|keluar|archive|arsip|mute|bisukan|uninstall|remove|"
    r"format|wipe|empty|kosongkan|trash|buang"
    r")\b",
    re.IGNORECASE,
)

BOUNDS_RE = re.compile(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]")


class SafetyAbortError(RuntimeError):
    """Raised when the hard guard detects a forbidden or unexpected UI state."""


class AdbCommandError(RuntimeError):
    """Raised when an ADB/device command fails."""


@dataclasses.dataclass(frozen=True)
class UiNode:
    text: str
    content_desc: str
    resource_id: str
    package: str
    class_name: str
    clickable: bool
    enabled: bool
    bounds: tuple[int, int, int, int]

    @property
    def center(self) -> tuple[int, int]:
        x1, y1, x2, y2 = self.bounds
        return (x1 + x2) // 2, (y1 + y2) // 2

    @property
    def label(self) -> str:
        return self.text or self.content_desc

    def is_destructive(self) -> bool:
        combined = " ".join(part for part in (self.text, self.content_desc) if part)
        return bool(FORBIDDEN_PATTERN.search(combined))


def parse_bounds(bounds_str: str) -> Optional[tuple[int, int, int, int]]:
    match = BOUNDS_RE.fullmatch(bounds_str.strip())
    if not match:
        return None
    return tuple(int(v) for v in match.groups())  # type: ignore[return-value]


def parse_ui_xml(xml_text: str) -> list[UiNode]:
    xml_start = xml_text.find("<?xml")
    if xml_start == -1:
        xml_start = xml_text.find("<hierarchy")
    if xml_start == -1:
        return []
    root = ET.fromstring(xml_text[xml_start:])
    nodes: list[UiNode] = []
    for elem in root.iter("node"):
        bounds = parse_bounds(elem.attrib.get("bounds", ""))
        if not bounds:
            continue
        nodes.append(
            UiNode(
                text=elem.attrib.get("text", "").strip(),
                content_desc=elem.attrib.get("content-desc", "").strip(),
                resource_id=elem.attrib.get("resource-id", "").strip(),
                package=elem.attrib.get("package", "").strip(),
                class_name=elem.attrib.get("class", "").strip(),
                clickable=elem.attrib.get("clickable", "false") == "true",
                enabled=elem.attrib.get("enabled", "true") == "true",
                bounds=bounds,
            )
        )
    return nodes


def assert_safe_node(node: UiNode, context: str) -> None:
    if node.is_destructive():
        raise SafetyAbortError(
            f"[HARD GUARD] Menolak mengetuk elemen berbahaya pada {context}: "
            f"text={node.text!r}, desc={node.content_desc!r}, id={node.resource_id!r}"
        )


def find_exact_node(
    nodes: Iterable[UiNode],
    labels: Iterable[str],
    *,
    packages: Optional[set[str]] = None,
    match_desc: bool = True,
    match_text: bool = True,
) -> Optional[UiNode]:
    wanted = {lbl.casefold() for lbl in labels}
    for node in nodes:
        if not node.enabled:
            continue
        if packages and node.package not in packages:
            continue
        if match_text and node.text.casefold() in wanted:
            assert_safe_node(node, f"exact text {node.text!r}")
            return node
        if match_desc and node.content_desc.casefold() in wanted:
            assert_safe_node(node, f"exact desc {node.content_desc!r}")
            return node
    return None


def find_contains_node(
    nodes: Iterable[UiNode],
    substrings: Iterable[str],
    *,
    packages: Optional[set[str]] = None,
    exclude_packages: Optional[set[str]] = None,
) -> Optional[UiNode]:
    wanted = [s.casefold() for s in substrings if s.strip()]
    for node in nodes:
        if not node.enabled:
            continue
        if packages and node.package not in packages:
            continue
        if exclude_packages and node.package in exclude_packages:
            continue
        haystacks = [node.text.casefold(), node.content_desc.casefold()]
        for sub in wanted:
            if any(sub in h for h in haystacks if h):
                assert_safe_node(node, f"contains {sub!r}")
                return node
    return None


class AdbClient:
    """Device driver with fast uiautomator2 UI backend + ADB file transfer."""

    def __init__(self, serial: Optional[str] = None, *, backend: str = "auto") -> None:
        self.serial = serial
        self.backend_pref = backend
        self._u2 = None
        self._screen_size: Optional[tuple[int, int]] = None
        self.fast_mode: bool = False

    def _base_cmd(self) -> list[str]:
        cmd = ["adb"]
        if self.serial:
            cmd.extend(["-s", self.serial])
        return cmd

    def run(self, args: list[str], *, check: bool = True, timeout: int = 20) -> str:
        cmd = self._base_cmd() + args
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
        )
        if check and proc.returncode != 0:
            raise AdbCommandError(
                f"ADB gagal ({proc.returncode}): {' '.join(cmd)}\n"
                f"stderr: {proc.stderr.strip()}"
            )
        return proc.stdout

    def shell(self, *args: str, check: bool = True, timeout: int = 20) -> str:
        return self.run(["shell", *args], check=check, timeout=timeout)

    def ensure_connected(self) -> str:
        out = self.run(["devices"])
        devices = []
        for line in out.splitlines()[1:]:
            parts = line.strip().split()
            if len(parts) >= 2:
                devices.append((parts[0], parts[1]))
        if not devices:
            raise AdbCommandError(
                "Tidak ada perangkat Android terdeteksi. Pastikan kabel USB & USB Debugging aktif."
            )
        if self.serial:
            matched = [state for dev, state in devices if dev == self.serial]
            if not matched:
                raise AdbCommandError(f"Perangkat {self.serial} tidak ditemukan.")
            if matched[0] != "device":
                raise AdbCommandError(
                    f"Perangkat {self.serial} berstatus {matched[0]!r}. Ketuk Allow di layar HP."
                )
        else:
            ready = [dev for dev, state in devices if state == "device"]
            if not ready:
                raise AdbCommandError(
                    f"Perangkat belum siap: {devices}. Ketuk Allow USB Debugging di layar HP."
                )
            self.serial = ready[0]

        if self.backend_pref in {"auto", "u2"} and u2 is not None:
            try:
                self._u2 = u2.connect(self.serial)
                self._screen_size = self._u2.window_size()
                self.fast_mode = True
            except Exception as exc:
                if self.backend_pref == "u2":
                    raise AdbCommandError(f"Gagal menginisialisasi uiautomator2: {exc}") from exc
                self._u2 = None
                self.fast_mode = False
        return self.serial

    def screen_size(self) -> tuple[int, int]:
        if self._screen_size is not None:
            return self._screen_size
        if self._u2 is not None:
            self._screen_size = self._u2.window_size()
            return self._screen_size
        out = self.shell("wm", "size")
        matches = re.findall(r"(\d+)x(\d+)", out)
        if matches:
            w, h = matches[-1]
            self._screen_size = (int(w), int(h))
            return self._screen_size
        self._screen_size = (1080, 2400)
        return self._screen_size

    def current_package(self) -> str:
        if self._u2 is not None:
            try:
                info = self._u2.app_current()
                return str(info.get("package", ""))
            except Exception:
                pass
        out = self.shell("dumpsys window | grep -E 'mCurrentFocus|mFocusedApp'", check=False)
        m = re.search(r"([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)/", out)
        return m.group(1) if m else ""

    def dump_ui(self) -> list[UiNode]:
        if self._u2 is not None:
            xml_text = self._u2.dump_hierarchy(compressed=True)
            return parse_ui_xml(xml_text)
        xml_bytes = subprocess.run(
            self._base_cmd()
            + [
                "exec-out",
                f"uiautomator dump {REMOTE_UI_XML} >/dev/null 2>&1 && cat {REMOTE_UI_XML}",
            ],
            capture_output=True,
            timeout=15,
        ).stdout
        return parse_ui_xml(xml_bytes.decode("utf-8", errors="replace"))

    def cleanup_remote_xml(self) -> None:
        if self._u2 is None:
            self.shell("rm", "-f", REMOTE_UI_XML, check=False)

    def tap(self, x: int, y: int) -> None:
        if self._u2 is not None:
            self._u2.click(x, y)
            return
        proc = subprocess.run(
            self._base_cmd() + ["shell", "input", "tap", str(x), str(y)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=10,
        )
        combined = f"{proc.stdout}\n{proc.stderr}"
        if proc.returncode != 0 or "INJECT_EVENTS" in combined or "SecurityException" in combined:
            raise AdbCommandError(
                "ADB tidak diizinkan mengirim sentuhan (INJECT_EVENTS ditolak).\n"
                "Pada HP vivo/Android: buka Settings -> System -> Developer options -> "
                "aktifkan 'USB debugging (Security settings)' atau 'Disable permission monitoring', "
                "lalu coba lagi."
            )

    def tap_node(self, node: UiNode, step_name: str) -> None:
        assert_safe_node(node, step_name)
        x, y = node.center
        print(f"  -> [{step_name}]: {node.label!r} ({x}, {y})")
        self.tap(x, y)

    def swipe(self, x1: int, y1: int, x2: int, y2: int, duration_ms: int = 180) -> None:
        if self._u2 is not None:
            self._u2.swipe(x1, y1, x2, y2, duration=max(0.08, duration_ms / 1000.0))
            return
        self.shell(
            "input",
            "swipe",
            str(x1),
            str(y1),
            str(x2),
            str(y2),
            str(duration_ms),
        )

    def press_back(self) -> None:
        if self._u2 is not None:
            self._u2.press("back")
            return
        self.shell("input", "keyevent", "4", check=False)

    def list_remote_exports(self, phone_dir: str) -> list[str]:
        quoted = "'" + phone_dir.replace("'", "'\"'\"'") + "'"
        out = self.shell(f"ls -1 {quoted}", check=False)
        files = []
        for line in out.splitlines():
            name = line.strip()
            if not name or "No such file" in name:
                continue
            if name.lower().endswith((".txt", ".zip")):
                files.append(name)
        return sorted(files)

    def pull_exports(self, phone_dir: str, out_dir: Path) -> tuple[int, int]:
        out_dir.mkdir(parents=True, exist_ok=True)
        remote_files = self.list_remote_exports(phone_dir)
        pulled = 0
        for name in remote_files:
            dest = out_dir / name
            if dest.exists() and dest.stat().st_size > 0:
                continue
            remote_path = f"{phone_dir.rstrip('/')}/{name}"
            self.run(["pull", remote_path, str(dest)], timeout=60)
            pulled += 1
        local_total = len(
            [p for p in out_dir.iterdir() if p.is_file() and p.suffix.lower() in {".txt", ".zip"}]
        )
        return pulled, local_total


def wait_for_node(
    adb: AdbClient,
    finder,
    *,
    timeout: float = 4.0,
    interval: Optional[float] = None,
) -> tuple[Optional[UiNode], list[UiNode]]:
    poll_interval = interval if interval is not None else (0.05 if adb.fast_mode else 0.25)
    deadline = time.monotonic() + timeout
    last_nodes: list[UiNode] = []
    while time.monotonic() < deadline:
        last_nodes = adb.dump_ui()
        node = finder(last_nodes)
        if node is not None:
            return node, last_nodes
        time.sleep(poll_interval)
    return None, last_nodes


def is_in_whatsapp_chat(nodes: list[UiNode]) -> bool:
    wa_nodes = [n for n in nodes if n.package in WHATSAPP_PACKAGES]
    if not wa_nodes:
        return False
    for n in wa_nodes:
        rid = n.resource_id.lower()
        desc = n.content_desc.lower()
        if any(tok in rid for tok in ("entry", "input_layout", "voice_note_btn", "conversation_contact")):
            return True
        if desc in {"navigate up", "back", "kembali"}:
            return True
    return False


def find_more_options_toolbar(nodes: list[UiNode], screen_w: int, screen_h: int) -> Optional[UiNode]:
    for n in nodes:
        if n.package not in WHATSAPP_PACKAGES or not n.enabled:
            continue
        if n.content_desc.casefold() in {"more options", "opsi lainnya"}:
            cx, cy = n.center
            if cy < int(screen_h * 0.22) and cx > int(screen_w * 0.65):
                assert_safe_node(n, "More options")
                return n
    return None


def inspect_ui_safe(adb: AdbClient) -> None:
    """Print sanitized UI buttons/menus without leaking long chat message bodies."""
    nodes = adb.dump_ui()
    pkgs = sorted({n.package for n in nodes if n.package})
    print(f"Paket aktif di layar: {', '.join(pkgs) if pkgs else '(kosong)'}")
    shown = 0
    for n in nodes:
        if not (n.text or n.content_desc):
            continue
        rid_short = n.resource_id.split("/")[-1]
        if n.package in WHATSAPP_PACKAGES and (
            len(n.text) > 35 or "message_text" in rid_short.lower() or "contact_name" in rid_short.lower()
        ):
            continue
        flag = " [BLOCKED-GUARD]" if n.is_destructive() else ""
        print(
            f"  pkg={n.package} | text={n.text!r} | desc={n.content_desc!r} | "
            f"id={rid_short!r} | click={n.clickable} | bounds={n.bounds}{flag}"
        )
        shown += 1
        if shown >= 50:
            print("  ... (dibatasi 50 elemen)")
            break


def export_current_chat(
    adb: AdbClient,
    *,
    target_label: Optional[str],
    save_steps: list[str],
    phone_dir: str,
    auto_back: bool = True,
    delay_scale: float = 1.0,
) -> bool:
    t_start = time.perf_counter()
    screen_w, screen_h = adb.screen_size()
    nodes = adb.dump_ui()

    def pause(seconds: float) -> None:
        time.sleep(max(0.05, seconds * delay_scale))

    if not any(n.package in WHATSAPP_PACKAGES for n in nodes):
        print("[BATAL] Layar aktif bukan WhatsApp. Buka dulu satu chat karyawan di WhatsApp.")
        return False

    if not is_in_whatsapp_chat(nodes):
        print(
            "[BATAL] Masih di daftar chat utama, belum masuk ke dalam chat karyawan.\n"
            "        Buka dulu satu chat 1-on-1 karyawan lalu tekan Enter lagi."
        )
        return False

    more_opts = find_more_options_toolbar(nodes, screen_w, screen_h)
    if not more_opts:
        print("[BATAL] Tombol 'More options' (titik tiga kanan atas) tidak ditemukan.")
        return False

    # Step 1: More options
    adb.tap_node(more_opts, "1/5 More options")
    pause(0.28)

    # Step 2: More / Lainnya
    more_btn, _ = wait_for_node(
        adb,
        lambda ns: find_exact_node(ns, ("More", "Lainnya"), packages=WHATSAPP_PACKAGES),
        timeout=3.5,
        interval=0.12 if adb.fast_mode else 0.25,
    )
    if not more_btn:
        print("[BATAL] Menu 'More' tidak muncul. Pastikan yang dibuka adalah chat 1-on-1.")
        return False
    adb.tap_node(more_btn, "2/5 More")
    pause(0.28)

    # Step 3: Export chat / Ekspor chat
    export_btn, _ = wait_for_node(
        adb,
        lambda ns: find_exact_node(
            ns, ("Export chat", "Ekspor chat"), packages=WHATSAPP_PACKAGES
        ),
        timeout=3.5,
        interval=0.12 if adb.fast_mode else 0.25,
    )
    if not export_btn:
        print("[BATAL] Menu 'Export chat' tidak muncul.")
        return False
    adb.tap_node(export_btn, "3/5 Export chat")
    pause(0.32)

    # Step 4: Without media (or direct Share Sheet if chat has zero media)
    deadline = time.monotonic() + 7.0
    reached_share = False
    poll_sleep = 0.12 if adb.fast_mode else 0.22
    while time.monotonic() < deadline:
        cur_nodes = adb.dump_ui()
        without_media = find_exact_node(
            cur_nodes,
            ("Without media", "Tanpa media"),
            packages=WHATSAPP_PACKAGES,
        )
        if without_media:
            adb.tap_node(without_media, "4/5 Without media")
            # Wait for Share Sheet package to take foreground and finish sliding up
            share_deadline = time.monotonic() + 18.0
            while time.monotonic() < share_deadline:
                pkg = adb.current_package()
                if pkg and pkg not in WHATSAPP_PACKAGES and pkg != "com.android.systemui":
                    reached_share = True
                    pause(0.55)
                    break
                time.sleep(0.10)
            break

        non_wa = [
            n
            for n in cur_nodes
            if n.package and n.package not in WHATSAPP_PACKAGES and n.package != "com.android.systemui"
        ]
        if non_wa:
            print("  -> Chat tanpa media, langsung masuk Share Sheet.")
            pause(0.45)
            reached_share = True
            break
        time.sleep(poll_sleep)

    if not reached_share:
        print("[PERINGATAN] Share Sheet belum terdeteksi dalam batas waktu. Periksa layar HP.")
        return False

    # Step 5: Tap Share Sheet target if configured
    if not target_label:
        elapsed = time.perf_counter() - t_start
        print(f"[SIAP] Share Sheet terbuka ({elapsed:.1f} dtk). Ketuk target simpan lokal di HP.")
        return True

    target_terms = [t.strip() for t in target_label.split("|") if t.strip()]
    target_node = None
    carousel_y = int(screen_h * 0.88)
    for attempt in range(5):
        cur_nodes = adb.dump_ui()
        app_row_nodes = [
            n
            for n in cur_nodes
            if n.package not in WHATSAPP_PACKAGES
            and (n.package != "com.android.intentresolver" or n.center[1] >= int(screen_h * 0.78))
        ]
        clickable_candidates = [n for n in app_row_nodes if n.clickable]
        target_node = (
            find_exact_node(clickable_candidates, target_terms)
            or find_contains_node(clickable_candidates, target_terms)
            or find_exact_node(app_row_nodes, target_terms)
            or find_contains_node(app_row_nodes, target_terms)
        )
        if target_node:
            break
        if attempt < 4:
            # Controlled horizontal drag (no inertial fling) so icon coordinates stay stable
            adb.swipe(
                int(screen_w * 0.84),
                carousel_y,
                int(screen_w * 0.18),
                carousel_y,
                340,
            )
            pause(0.45)

    if not target_node:
        print(
            f"[PERINGATAN] Target Share Sheet {target_label!r} tidak ditemukan otomatis.\n"
            "             Ketuk manual di HP atau tekan 'i' untuk inspect label Share Sheet."
        )
        return False

    adb.tap_node(target_node, f"5/5 {target_node.label}")
    pause(0.45)

    # Optional follow-up taps inside target File Manager
    for idx, step_lbl in enumerate(save_steps, start=1):
        step_terms = [t.strip() for t in step_lbl.split("|") if t.strip()]
        found_step = None
        for attempt in range(3):
            found_step, _ = wait_for_node(
                adb,
                lambda ns: find_exact_node(ns, step_terms)
                or find_contains_node(ns, step_terms, exclude_packages=WHATSAPP_PACKAGES),
                timeout=2.5,
            )
            if found_step:
                break
            if attempt < 2:
                adb.swipe(
                    screen_w // 2,
                    int(screen_h * 0.72),
                    screen_w // 2,
                    int(screen_h * 0.35),
                    280,
                )
                pause(0.35)
        if not found_step:
            print(
                f"[PERINGATAN] Langkah simpan #{idx} ({step_lbl!r}) tidak ditemukan otomatis. "
                "Selesaikan tap simpan di HP."
            )
            return False
        adb.tap_node(found_step, f"6.{idx} {step_lbl}")
        pause(0.35)

    # Wait until save finishes and WhatsApp cleanly returns to foreground
    ret_deadline = time.monotonic() + 5.0
    while time.monotonic() < ret_deadline:
        if adb.current_package() in WHATSAPP_PACKAGES:
            break
        time.sleep(0.12)

    if auto_back:
        pause(0.35)
        adb.press_back()

    elapsed = time.perf_counter() - t_start
    back_note = " -> kembali ke daftar chat" if auto_back else ""
    print(f"[OK] Tersimpan ({elapsed:.1f} dtk){back_note}.")
    return True


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Ekspor cepat semi-otomatis chat WhatsApp 1-on-1 via USB ADB / uiautomator2."
    )
    p.add_argument("--serial", help="Serial ADB jika terhubung lebih dari satu HP.")
    p.add_argument(
        "--backend",
        choices=["auto", "u2", "adb"],
        default="auto",
        help="Backend UI (default: auto -> pakai uiautomator2 cepat jika terpasang).",
    )
    p.add_argument(
        "--out-dir",
        type=Path,
        default=DEFAULT_OUT_DIR,
        help=f"Folder tujuan tarik file mentah di laptop (default: {DEFAULT_OUT_DIR}).",
    )
    p.add_argument(
        "--phone-dir",
        default=DEFAULT_PHONE_DIR,
        help=f"Folder simpan ekspor lokal di HP (default: {DEFAULT_PHONE_DIR}).",
    )
    p.add_argument(
        "--target",
        default=DEFAULT_TARGET_LABEL,
        help=f"Label aplikasi target Share Sheet, pisah '|' (default: {DEFAULT_TARGET_LABEL!r}).",
    )
    p.add_argument(
        "--stop-at-share",
        action="store_true",
        help="Berhenti saat Share Sheet terbuka tanpa mengetuk target otomatis.",
    )
    p.add_argument(
        "--no-back",
        action="store_true",
        help="Jangan otomatis tekan tombol Back ke daftar chat setelah menyimpan.",
    )
    p.add_argument(
        "--delay-scale",
        type=float,
        default=1.0,
        help="Pengali jeda antar-animasi UI (default: 1.0; naikkan ke 1.3 jika masih terlalu cepat).",
    )
    p.add_argument(
        "--save-steps",
        default="",
        help="Urutan tombol lanjutan setelah target Share Sheet terbuka, pisah koma.",
    )
    p.add_argument(
        "--inspect",
        action="store_true",
        help="Tampilkan daftar tombol/elemen UI layar aktif (tersanitasi, tanpa isi chat) lalu keluar.",
    )
    p.add_argument(
        "--pull",
        action="store_true",
        help="Tarik seluruh file .txt/.zip dari --phone-dir ke --out-dir lalu keluar.",
    )
    p.add_argument(
        "--once",
        action="store_true",
        help="Jalankan ekspor satu kali pada chat yang sedang terbuka lalu keluar.",
    )
    return p


def main(argv: Optional[list[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    save_steps = [s.strip() for s in args.save_steps.split(",") if s.strip()]
    adb = AdbClient(serial=args.serial, backend=args.backend)

    try:
        serial = adb.ensure_connected()
        mode_str = "uiautomator2 (CEPAT ~2-4 dtk/chat)" if adb.fast_mode else "ADB fallback"
        print(f"Terhubung ke {serial} | Engine: {mode_str}")

        quoted_dir = "'" + args.phone_dir.replace("'", "'\"'\"'") + "'"
        adb.shell(f"mkdir -p {quoted_dir}", check=False)

        effective_target = None if args.stop_at_share else args.target
        auto_back = not args.no_back

        if args.inspect:
            inspect_ui_safe(adb)
            return 0

        if args.pull:
            pulled, total = adb.pull_exports(args.phone_dir, args.out_dir)
            print(f"Tarik selesai: {pulled} file baru, total {total} file di {args.out_dir}")
            return 0

        if args.once:
            ok = export_current_chat(
                adb,
                target_label=effective_target,
                save_steps=save_steps,
                phone_dir=args.phone_dir,
                auto_back=auto_back,
                delay_scale=args.delay_scale,
            )
            return 0 if ok else 1

        session_count = 0
        remote_est = len(adb.list_remote_exports(args.phone_dir))
        print("\n=== Mode Cepat Semi-Otomatis Ekspor WhatsApp (100% Lokal) ===")
        print(f"Folder HP     : {args.phone_dir} (awal: {remote_est} file)")
        print(f"Folder laptop : {args.out_dir}")
        print(f"Target Share  : {effective_target or '(berhenti di Share Sheet)'}")
        print(f"Auto Back     : {'YA (langsung balik ke daftar chat)' if auto_back else 'TIDAK'}")
        print("Perintah: [Enter]=Ekspor chat aktif | p=Pull ke laptop | i=Inspect UI | q=Keluar\n")

        while True:
            try:
                cmd = input(f"[Sesi:{session_count} | HP:~{remote_est}] > ").strip().lower()
            except (EOFError, KeyboardInterrupt):
                print("\nKeluar.")
                break

            if cmd in {"q", "quit", "exit"}:
                break
            if cmd == "i":
                inspect_ui_safe(adb)
                continue
            if cmd == "p":
                pulled, total = adb.pull_exports(args.phone_dir, args.out_dir)
                remote_est = len(adb.list_remote_exports(args.phone_dir))
                print(f"Tarik selesai: {pulled} file baru, total {total} file di {args.out_dir}")
                continue
            if cmd == "":
                try:
                    ok = export_current_chat(
                        adb,
                        target_label=effective_target,
                        save_steps=save_steps,
                        phone_dir=args.phone_dir,
                        auto_back=auto_back,
                        delay_scale=args.delay_scale,
                    )
                    if ok:
                        session_count += 1
                        remote_est += 1
                except SafetyAbortError as exc:
                    print(exc)
                except AdbCommandError as exc:
                    print(f"[GALAT ADB] {exc}")
                continue

            print("Perintah tidak dikenal. Gunakan Enter, p, i, atau q.")

        pulled, total = adb.pull_exports(args.phone_dir, args.out_dir)
        print(f"Sinkronisasi akhir: {pulled} file baru ditarik, total {total} file di {args.out_dir}")
        return 0

    except (AdbCommandError, SafetyAbortError) as exc:
        print(f"[BERHENTI] {exc}", file=sys.stderr)
        return 1
    finally:
        try:
            adb.cleanup_remote_xml()
        except Exception:
            pass


if __name__ == "__main__":
    raise SystemExit(main())
