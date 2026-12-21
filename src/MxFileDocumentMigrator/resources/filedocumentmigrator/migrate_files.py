#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Mendix FileDocument 移行用 送信スクリプト

Files only バックアップを展開したフォルダのファイルを、DBから出した対応表
(UUID -> オブジェクトID) と突き合わせ、子アプリの移行用API
  PUT /rest/filedocumentmigration/v1/batch
へ zip にまとめて並列送信する。

サブコマンド:
  init    対応表CSVとファイルフォルダを読み、進捗DB(SQLite)を作る
  send    未送信/失敗分を送信する（中断しても再実行で続きから）
  report  進捗の集計と、失敗一覧CSVの出力

詳細は README.md を参照。
"""
import argparse
import csv
import getpass
import io
import logging
import os
import sqlite3
import sys
import threading
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor, FIRST_COMPLETED, wait

try:
    import requests
except ImportError:
    sys.exit("requests が必要です:  pip install requests")

log = logging.getLogger("migrate")

PENDING, OK, SKIP, ERROR = "pending", "ok", "skip", "error"
CHUNK = 10000  # SQLite へまとめて書き込む件数


# ---------------------------------------------------------------- 共通
def setup_logging(logfile):
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    log.setLevel(logging.INFO)
    sh = logging.StreamHandler(sys.stdout)
    sh.setFormatter(fmt)
    log.addHandler(sh)
    if logfile:
        fh = logging.FileHandler(logfile, encoding="utf-8")
        fh.setFormatter(fmt)
        log.addHandler(fh)


def open_db(path):
    con = sqlite3.connect(path)
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA synchronous=NORMAL")
    return con


# ---------------------------------------------------------------- init
def cmd_init(a):
    if os.path.exists(a.state) and not a.force:
        sys.exit(f"{a.state} は既にあります。作り直す場合は --force を付けてください。")
    if os.path.exists(a.state):
        os.remove(a.state)
    con = open_db(a.state)
    con.executescript("""
        CREATE TABLE mapping(key TEXT PRIMARY KEY, id INTEGER NOT NULL, entity TEXT,
                             size INTEGER, changeddate TEXT);
        CREATE TABLE scanned(key TEXT PRIMARY KEY, path TEXT NOT NULL);
        CREATE TABLE files(seq INTEGER PRIMARY KEY, id INTEGER NOT NULL UNIQUE,
                           path TEXT NOT NULL, size INTEGER, entity TEXT, changeddate TEXT,
                           status TEXT NOT NULL DEFAULT 'pending',
                           attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT);
    """)
    exclude = set(a.exclude_entity or [])

    # 1) 対応表CSV -> mapping（UUID と 旧方式の数字ファイル名 の両方をキーにする）
    log.info("対応表を読み込み中: %s", a.mapping)
    rows, n_map, n_excl = [], 0, 0
    bad = []
    # utf-8-sig: Excel で保存したBOM付きCSVも読めるようにする
    with open(a.mapping, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        cols = [c.strip() for c in (reader.fieldnames or [])]
        reader.fieldnames = cols
        if "id" not in cols or not ({"__uuid__", "__filename__"} & set(cols)):
            con.close()
            os.remove(a.state)
            sys.exit("対応表CSVの列が不足しています。必須: id と、__uuid__ または __filename__ "
                     f"（実際の列: {cols}）")
        for line_no, r in enumerate(reader, start=2):
            if r.get("submetaobjectname") in exclude:
                n_excl += 1
                continue
            uuid = (r.get("__uuid__") or "").strip()
            fname = (r.get("__filename__") or "").strip()
            try:
                oid = int((r.get("id") or "").strip())
                size = int(r["size"]) if (r.get("size") or "").strip() else None
            except ValueError:
                bad.append(f"{line_no}行目: id または size が数値ではありません: {r}")
                continue
            if not uuid and not fname:
                bad.append(f"{line_no}行目: __uuid__ と __filename__ が両方とも空です (id={oid})")
                continue
            rec = (oid, r.get("submetaobjectname"), size, (r.get("changeddate") or "").strip())
            if uuid:
                rows.append((uuid,) + rec)
            if fname:
                rows.append((fname,) + rec)
            n_map += 1
            if len(rows) >= CHUNK:
                con.executemany("INSERT OR IGNORE INTO mapping VALUES(?,?,?,?,?)", rows)
                rows = []
    if bad:
        for msg in bad[:20]:
            log.error(msg)
        con.close()
        os.remove(a.state)
        sys.exit(f"対応表CSVに不正な行が {len(bad)} 件あります（先頭20件を表示）。CSVを修正して再実行してください。")
    con.executemany("INSERT OR IGNORE INTO mapping VALUES(?,?,?,?,?)", rows)
    con.commit()
    n_dup = n_map - con.execute("SELECT COUNT(DISTINCT id) FROM mapping").fetchone()[0]
    log.info("対応表: %d 件（除外エンティティ %d 件、重複id %d 件は無視）", n_map, n_excl, n_dup)

    # 2) ファイルフォルダを走査 -> scanned（キー = ファイル名、階層は無視）
    log.info("ファイルを走査中: %s", a.files_dir)
    root = os.path.abspath(a.files_dir)
    rows, n_scan = [], 0
    for dirpath, _, names in os.walk(root):
        rel_dir = os.path.relpath(dirpath, root)
        for name in names:
            rows.append((name, os.path.join(rel_dir, name) if rel_dir != "." else name))
            n_scan += 1
            if len(rows) >= CHUNK:
                con.executemany("INSERT OR IGNORE INTO scanned VALUES(?,?)", rows)
                rows = []
                if n_scan % 1000000 == 0:
                    log.info("  走査 %d 件...", n_scan)
    con.executemany("INSERT OR IGNORE INTO scanned VALUES(?,?)", rows)
    con.commit()
    log.info("ファイル: %d 件", n_scan)

    # 3) 突き合わせ -> files（新しい順に seq を振る = 送信順）
    con.execute("""
        INSERT OR IGNORE INTO files(id, path, size, entity, changeddate)
        SELECT m.id, s.path, m.size, m.entity, m.changeddate
        FROM scanned s JOIN mapping m ON m.key = s.key
        ORDER BY m.changeddate DESC, m.id DESC
    """)
    con.commit()
    con.execute("CREATE INDEX ix_files_status ON files(status, seq)")

    n_files = con.execute("SELECT COUNT(*) FROM files").fetchone()[0]
    n_orphan = con.execute(
        "SELECT COUNT(*) FROM scanned s WHERE NOT EXISTS (SELECT 1 FROM mapping m WHERE m.key=s.key)"
    ).fetchone()[0]
    n_missing = con.execute(
        "SELECT COUNT(DISTINCT m.id) FROM mapping m WHERE NOT EXISTS (SELECT 1 FROM files f WHERE f.id=m.id)"
    ).fetchone()[0]
    total_gb = (con.execute("SELECT COALESCE(SUM(size),0) FROM files").fetchone()[0]) / 1024 ** 3
    log.info("送信対象: %d 件 / %.1f GB", n_files, total_gb)
    log.info("対応表にないファイル(移行対象外・孤立ファイル): %d 件 -> 送信しません", n_orphan)
    log.info("対応表にあるがファイルが見つからない: %d 件 -> 送信できません（unmatched.csv で確認）", n_missing)

    if a.export_unmatched:
        with open(a.export_unmatched, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["type", "key_or_id", "path_or_entity"])
            if a.export_not_in_mapping:
                for k, p in con.execute(
                    "SELECT s.key, s.path FROM scanned s WHERE NOT EXISTS (SELECT 1 FROM mapping m WHERE m.key=s.key)"):
                    w.writerow(["not_in_mapping", k, p])
            for i, e in con.execute(
                "SELECT DISTINCT m.id, m.entity FROM mapping m WHERE NOT EXISTS (SELECT 1 FROM files f WHERE f.id=m.id)"):
                w.writerow(["file_not_found", i, e])
        log.info("不一致の一覧を出力しました: %s", a.export_unmatched)

    # 作業用テーブルは不要なので削除して軽くする
    con.executescript("DROP TABLE scanned; DROP TABLE mapping; VACUUM;")
    con.execute("CREATE TABLE meta(k TEXT PRIMARY KEY, v TEXT)")
    con.execute("INSERT INTO meta VALUES('files_dir', ?)", (root,))
    con.commit()
    con.close()
    log.info("init 完了: %s", a.state)


# ---------------------------------------------------------------- send
_tls = threading.local()


def get_session(a):
    s = getattr(_tls, "s", None)
    if s is None:
        s = requests.Session()
        s.auth = (a.user, a.password)
        _tls.s = s
    return s


def build_zip(root, batch):
    """batch: [(seq, id, path, size)] -> (zip bytes, 送れたID一覧, ローカル失敗{id: msg})"""
    buf = io.BytesIO()
    sent, local_fail = [], {}
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as z:
        for _, oid, rel, _ in batch:
            try:
                z.write(os.path.join(root, rel), arcname=str(oid))
                sent.append(oid)
            except OSError as e:
                local_fail[oid] = f"local: {e}"
    return buf.getvalue(), sent, local_fail


def send_batch(a, root, batch):
    """1バッチを送信。戻り値: (kind, batch, info)
       kind = done / fail / fatal"""
    data, sent, local_fail = build_zip(root, batch)
    if not sent:
        return "done", batch, {"summary": {"ok": 0, "skip": 0, "error": 0, "failed": ""},
                               "sent": sent, "local_fail": local_fail, "bytes": 0}
    last = ""
    for attempt in range(a.http_retries + 1):
        if attempt:
            time.sleep(min(60, 2 ** attempt))
        try:
            r = get_session(a).put(a.url, data=data,
                                   headers={"Content-Type": "application/octet-stream"},
                                   timeout=(10, a.timeout))
        except requests.RequestException as e:
            last = f"network: {e.__class__.__name__}: {e}"
            continue
        if r.status_code in (401, 403):
            return "fatal", batch, f"HTTP {r.status_code}: 認証/権限エラー。ユーザー・パスワード・ロールを確認してください。"
        if r.status_code in (200, 207):
            try:
                summary = r.json()
            except ValueError:
                last = f"HTTP {r.status_code} 本文がJSONではありません: {r.text[:200]}"
                continue
            return "done", batch, {"summary": summary, "sent": sent,
                                   "local_fail": local_fail, "bytes": len(data)}
        last = f"HTTP {r.status_code}: {r.text[:200]}"
    return "fail", batch, last


def iter_batches(con, a, after_seq=0):
    """未送信・失敗分を seq 順にバッチ化して返す"""
    last = after_seq
    remaining = a.limit
    while True:
        rows = con.execute(
            "SELECT seq, id, path, size FROM files WHERE status IN ('pending','error') "
            "AND attempts < ? AND seq > ? ORDER BY seq LIMIT 5000",
            (a.max_attempts, last)).fetchall()
        if not rows:
            return
        batch, bsize = [], 0
        for r in rows:
            if remaining is not None and remaining <= 0:
                break
            last = r[0]
            size = r[3] or 0
            if batch and (len(batch) >= a.batch_files or bsize + size > a.batch_bytes):
                yield batch
                batch, bsize = [], 0
            batch.append(r)
            bsize += size
            if remaining is not None:
                remaining -= 1
        if batch:
            yield batch
        if remaining is not None and remaining <= 0:
            return


def apply_result(con, kind, batch, info, stats):
    ids = [r[1] for r in batch]
    if kind == "fail":
        con.executemany("UPDATE files SET status='error', attempts=attempts+1, last_error=? WHERE id=?",
                        [(info, i) for i in ids])
        stats["error"] += len(ids)
        log.warning("バッチ失敗 (%d件, 先頭id=%s): %s", len(ids), ids[0], info)
        return
    s, sent, local_fail = info["summary"], info["sent"], info["local_fail"]
    stats["bytes"] += info["bytes"]
    for oid, msg in local_fail.items():
        con.execute("UPDATE files SET status='error', attempts=attempts+1, last_error=? WHERE id=?", (msg, oid))
        stats["error"] += 1
    if not sent:
        return
    total = int(s.get("ok", 0)) + int(s.get("skip", 0)) + int(s.get("error", 0))
    if total != len(sent):
        # zipが途中で切れた等。中身0件でも200が返ることがあるため、件数で必ず照合する
        msg = f"件数不一致: 送信 {len(sent)} / 応答 {total}"
        con.executemany("UPDATE files SET status='error', attempts=attempts+1, last_error=? WHERE id=?",
                        [(msg, i) for i in sent])
        stats["error"] += len(sent)
        log.warning("%s (先頭id=%s) -> 次回再送", msg, sent[0])
        return
    failed = {}
    for item in (s.get("failed") or "").split(","):
        if ":" in item:
            k, v = item.rsplit(":", 1)
            failed[k] = v
    upd = []
    for oid in sent:
        st = failed.get(str(oid))
        if st == "skip":
            upd.append(("skip", "server: skip (id not found / not FileDocument)", oid))
            stats["skip"] += 1
        elif st == "error":
            upd.append(("error", "server: error", oid))
            stats["error"] += 1
        else:
            upd.append(("ok", None, oid))
            stats["ok"] += 1
    con.executemany("UPDATE files SET status=?, attempts=attempts+1, last_error=? WHERE id=?", upd)


def cmd_send(a):
    if not a.password:
        a.password = os.environ.get("MX_MIGRATION_PASSWORD") or getpass.getpass("API password: ")
    con = open_db(a.state)
    root = con.execute("SELECT v FROM meta WHERE k='files_dir'").fetchone()[0]
    if a.files_dir:
        root = os.path.abspath(a.files_dir)
    log.info("送信開始: url=%s workers=%d batch=%d件/%dMB root=%s",
             a.url, a.workers, a.batch_files, a.batch_bytes // 1024 ** 2, root)

    stats = {"ok": 0, "skip": 0, "error": 0, "bytes": 0}
    started = time.time()
    state = {"fatal": None, "last_report": started, "n_done": 0}

    def drain(inflight, until_below):
        # Windows でも Ctrl+C が効くよう、タイムアウト付きで待つ
        while len(inflight) > until_below:
            done, inflight = wait(inflight, timeout=1, return_when=FIRST_COMPLETED)
            for fu in done:
                kind, b, info = fu.result()
                if kind == "fatal":
                    state["fatal"] = state["fatal"] or info
                else:
                    apply_result(con, kind, b, info, stats)
                state["n_done"] += 1
                if state["n_done"] % 20 == 0:
                    con.commit()
            if time.time() - state["last_report"] > a.report_every:
                state["last_report"] = time.time()
                con.commit()
                report_progress(con, stats, started, a)
        return inflight

    ex = ThreadPoolExecutor(max_workers=a.workers)
    inflight = set()
    interrupted = False
    try:
        for pass_no in range(1, a.passes + 1):
            todo = con.execute("SELECT COUNT(*) FROM files WHERE status IN ('pending','error') AND attempts < ?",
                               (a.max_attempts,)).fetchone()[0]
            if todo == 0:
                break
            log.info("== パス %d: 対象 %d 件", pass_no, todo)
            for batch in iter_batches(con, a):
                inflight.add(ex.submit(send_batch, a, root, batch))
                inflight = drain(inflight, a.workers * 2 - 1)
                if state["fatal"]:
                    break
            inflight = drain(inflight, 0)
            con.commit()
            if state["fatal"] or a.limit is not None:
                break
    except KeyboardInterrupt:
        interrupted = True
        log.warning("中断要求を受けました。送信中のバッチの完了を待って終了します（もう一度 Ctrl+C で強制終了）...")
        for fu in inflight:
            fu.cancel()
        try:
            inflight = drain({f for f in inflight if not f.cancelled()}, 0)
        except KeyboardInterrupt:
            pass
    finally:
        con.commit()
        ex.shutdown(wait=False)
    if state["fatal"]:
        log.error("中断します: %s", state["fatal"])
    report_progress(con, stats, started, a)
    if interrupted:
        log.info("中断しました。同じコマンドを再実行すると続きから送信します。")
    con.close()
    if state["fatal"]:
        sys.exit(2)


def report_progress(con, stats, started, a):
    el = max(1e-6, time.time() - started)
    done = stats["ok"] + stats["skip"] + stats["error"]
    rest = con.execute("SELECT COUNT(*) FROM files WHERE status IN ('pending','error') AND attempts < ?",
                       (a.max_attempts,)).fetchone()[0]
    rate = done / el
    eta = f"約{rest / rate / 3600:.1f}時間" if rate > 0 else "-"
    log.info("進捗: ok=%d skip=%d error=%d | %.1f件/秒 %.1fMB/秒 | 残り %d件 (%s)",
             stats["ok"], stats["skip"], stats["error"], rate,
             stats["bytes"] / el / 1024 ** 2, rest, eta)


# ---------------------------------------------------------------- report
def cmd_report(a):
    con = open_db(a.state)
    print("状態別:")
    for st, n, sz in con.execute(
            "SELECT status, COUNT(*), COALESCE(SUM(size),0) FROM files GROUP BY status ORDER BY status"):
        print(f"  {st:8s} {n:>12,d} 件  {sz / 1024 ** 3:>8.1f} GB")
    print("エンティティ別 (ok / 全体):")
    for e, okn, n in con.execute(
            "SELECT entity, SUM(status='ok'), COUNT(*) FROM files GROUP BY entity ORDER BY COUNT(*) DESC"):
        print(f"  {e or '(不明)':40s} {okn:>12,d} / {n:,d}")
    giveup = con.execute("SELECT COUNT(*) FROM files WHERE status='error' AND attempts >= ?",
                         (a.max_attempts,)).fetchone()[0]
    if giveup:
        print(f"  ※ 再試行上限({a.max_attempts}回)に達した error: {giveup} 件")
    if a.export_failed:
        with open(a.export_failed, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["id", "status", "attempts", "entity", "path", "last_error"])
            for row in con.execute(
                    "SELECT id, status, attempts, entity, path, last_error FROM files "
                    "WHERE status IN ('error','skip') ORDER BY status, id"):
                w.writerow(row)
        print(f"失敗・skip一覧を出力しました: {a.export_failed}")
    con.close()


# ---------------------------------------------------------------- main
def main():
    p = argparse.ArgumentParser(description="Mendix FileDocument 移行 送信スクリプト")
    p.add_argument("--state", default="migration_state.db", help="進捗DB(SQLite)のパス")
    p.add_argument("--log", default="migration.log", help="ログファイル")
    sub = p.add_subparsers(dest="cmd", required=True)

    pi = sub.add_parser("init", help="対応表とファイルを突き合わせて進捗DBを作る")
    pi.add_argument("--mapping", required=True, help="対応表CSV (id,__uuid__,__filename__,submetaobjectname,size,changeddate)")
    pi.add_argument("--files-dir", required=True, help="Files only を展開したフォルダ")
    pi.add_argument("--exclude-entity", action="append", help="送らないエンティティ（複数指定可）例: Main.TempFile")
    pi.add_argument("--export-unmatched", help="対応表にあるがファイルが見つからないものの一覧CSV")
    pi.add_argument("--export-not-in-mapping", action="store_true",
                    help="--export-unmatched に、対応表にないファイル（移行対象外）も含める（件数が多いと巨大になる）")
    pi.add_argument("--force", action="store_true", help="既存の進捗DBを作り直す")

    ps = sub.add_parser("send", help="送信する（再実行で続きから）")
    ps.add_argument("--url", required=True, help="例: https://xxx.mendixcloud.com/rest/filedocumentmigration/v1/batch")
    ps.add_argument("--user", required=True)
    ps.add_argument("--password", help="省略時は環境変数 MX_MIGRATION_PASSWORD か入力プロンプト")
    ps.add_argument("--files-dir", help="init 時と場所が変わった場合のみ指定")
    ps.add_argument("--workers", type=int, default=4, help="並列数 (既定 4)")
    ps.add_argument("--batch-files", type=int, default=100, help="1zipあたりの最大件数 (既定 100)")
    ps.add_argument("--batch-mb", type=int, default=50, help="1zipあたりの最大MB (既定 50)")
    ps.add_argument("--timeout", type=int, default=300, help="1リクエストの読み取りタイムアウト秒")
    ps.add_argument("--http-retries", type=int, default=3, help="500/通信エラー時の即時リトライ回数")
    ps.add_argument("--max-attempts", type=int, default=5, help="1ファイルあたりの送信試行の上限")
    ps.add_argument("--passes", type=int, default=3, help="error を再送する周回数")
    ps.add_argument("--limit", type=int, help="この件数だけ送って終了（テスト用）")
    ps.add_argument("--report-every", type=int, default=30, help="進捗表示の間隔(秒)")

    pr = sub.add_parser("report", help="進捗の集計")
    pr.add_argument("--export-failed", help="error/skip の一覧CSV")
    pr.add_argument("--max-attempts", type=int, default=5)

    a = p.parse_args()
    # 英語版Windows等で日本語が出力できなくても落ちないようにする（ログファイルはUTF-8）
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(errors="replace")
        except AttributeError:
            pass
    setup_logging(a.log)
    if a.cmd == "init":
        cmd_init(a)
    elif a.cmd == "send":
        a.batch_bytes = a.batch_mb * 1024 ** 2
        cmd_send(a)
    else:
        cmd_report(a)


if __name__ == "__main__":
    main()
