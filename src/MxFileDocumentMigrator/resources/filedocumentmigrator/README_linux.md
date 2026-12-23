# FileDocument 移行スクリプト 実行手順（Linux / bash版）

親会社アプリの **Files only バックアップ** に入っているファイルを、移行先アプリの移行用API（`FileDocumentMigrator` モジュール）へ送るためのスクリプトです。
作業はすべて **Linux サーバー（EC2）上の bash** で行います。

```
Files only バックアップ（ファイル名 = UUID）
        +  対応表CSV（移行対象の一覧。UUID → オブジェクトID）
        ↓  migrate_files.py が 100件ずつ zip にまとめて並列送信
PUT https://<移行先アプリ>/rest/filedocumentmigration/v1/batch
        ↓  移行先アプリが、同じIDの FileDocument に中身を書き込む
```

- 送信状況は進捗DB（`migration_state.db`）に記録されます。中断しても、**同じコマンドをもう一度実行すれば続きから**送ります。
- 同じIDに同じファイルを何度送っても上書きされるだけなので、再送しても問題ありません。
- **送るのは対応表CSVに載っているファイルだけ**です。何を移行するかは、対応表CSVの中身で決まります。

**配布物**

| ファイル | 内容 |
|---|---|
| `migrate_files.py` | 送信スクリプト本体（Windows / Linux 共通） |
| `export_mapping.sql` | 対応表CSVを出力するSQLのサンプル |
| `README.md` | 手順書（Windows版） |
| `README_linux.md` | この手順書（Linux / bash版） |

---

## 0. 前提（ここが崩れると全件 skip になります）

| # | 前提 |
|---|---|
| 1 | 移行先アプリの DB は、**親の DB-only バックアップをリストア済み**であること（オブジェクトIDが親と同じになっている必要がある） |
| 2 | 対応表CSVは、**手順1でリストアしたものと同じ DB-only バックアップ**から作ること（形式は手順3） |
| 3 | Files only バックアップは、DB-only バックアップと**同じタイミング（凍結後）**に取得すること |
| 4 | 移行先アプリに `FileDocumentMigrator` モジュールがデプロイされていて、移行専用ユーザー（ロール `MigrationAPI` のみ）が作成されていること |

---

## 1. 作業用サーバーの準備（EC2 Linux）

### 1-1. インスタンス

| 項目 | 推奨 |
|---|---|
| リージョン | Mendix Cloud と同じ（東京なら ap-northeast-1） |
| OS | Amazon Linux 2023 |
| ディスク | ルートとは別に、データ用の **EBS（gp3、750GB 以上）** を付ける |
| IP | **Elastic IP** を付け、移行先アプリの Access Restriction Profile に登録する |

### 1-2. データ用ディスクのマウント

追加したEBSを `/data` にマウントします。数百万件のファイルを扱うので、ファイルシステムは **XFS** にします（ext4 より大量のファイルに強い）。

```bash
lsblk                                    # 追加したディスクの名前を確認（例: nvme1n1）
sudo mkfs.xfs /dev/nvme1n1               # ※ 必ず「追加した空のディスク」を指定すること
sudo mkdir -p /data
sudo mount /dev/nvme1n1 /data
sudo chown ec2-user:ec2-user /data
mkdir -p /data/work /data/files
df -h /data
```

以降、作業フォルダは `/data/work`、ファイルの展開先は `/data/files` とします。

### 1-3. ソフトウェアのインストール

```bash
sudo dnf install -y python3 python3-pip tmux
python3 --version                        # 3.9 以上であること
pip3 install --user requests
```

配布物（`migrate_files.py` など）を `/data/work` に置きます（例：手元のPCから `scp`）。

```bash
# 手元のPCで実行する例
scp -i <鍵ファイル> migrate_files.py export_mapping.sql ec2-user@<EC2のIP>:/data/work/
```

### 1-4. 長時間実行に備えて

- 送信は **tmux の中で実行**します（SSHが切れても処理が止まらない）。手順5-3を参照してください。
- インスタンスを停止したり、自動で再起動する設定を入れたりしないでください。

---

## 2. バックアップを取得する

Mendix Portal の親アプリ（本番環境）の Backups 画面で、凍結後に Create Backup を実行します。このバックアップから、次の2種類を取得します。

| 種類 | 用途 |
|---|---|
| Database only（`.backup`） | 移行先アプリへのリストアと、対応表CSVの作成（このサーバーには不要） |
| Files only（`.tar.gz`） | 送信するファイルの本体 |

このサーバーで使うのは Files only だけです。Portal の画面で Download（Files only）を押すとダウンロード用のURLが発行されるので、そのURLをコピーして、EC2 から取得します。

```bash
cd /data/work

# Files only：ダウンロードしながら展開する（アーカイブを保存しないので容量が半分で済む）
curl -L "<Files only のダウンロードURL>" | tar -xz -C /data/files
```

> 時間がかかるので、これも tmux の中で実行するのがおすすめです（`tmux new -s dl`）。
> URL に `&` などの記号が含まれるため、**必ずダブルクォートで囲んで**ください。
> ディスクに余裕があるなら、ダウンロードと展開を分けても構いません。
> `curl -L -o /data/work/files.tar.gz "<URL>"` → `tar -xzf /data/work/files.tar.gz -C /data/files`

展開後、ファイル（名前がUUIDのもの）が入っていることを確認します。サブフォルダに分かれていても問題ありません（スクリプトはファイル名だけで照合します）。

```bash
find /data/files -type f | head -5
find /data/files -type f | wc -l         # 件数（数百万件だと数分かかります）
du -sh /data/files
```

---

## 3. 対応表CSV（移行対象の一覧）を用意する

対応表CSVは、DB-only バックアップをリストアしたDBから、**移行対象の条件を付けたSQLで抽出**して作ります（作業場所や方法は問いません）。
`export_mapping.sql` にサンプルがあります。WHERE 句を条件に合わせて書き換え、出力先のパス（サンプルでは `D:/work/mapping.csv`）を実行する環境に合わせて変更してください。

### 3-1. 形式

- 文字コード：UTF-8（BOM付きでも可）
- 1行目：列名（ヘッダー）
- 区切り：カンマ

| 列名 | 必須 | 内容 | 取得元 |
|---|---|---|---|
| `id` | ○ | オブジェクトID（数値） | `system$filedocument.id` |
| `__uuid__` | ○ ※ | ファイル名と照合するキー | `system$filedocument.__uuid__` |
| `__filename__` | ※ | 古い方式のファイル名（数字） | `system$filedocument.__filename__` |
| `submetaobjectname` | | エンティティ名（レポートでの集計、`--exclude-entity` に使う） | `system$filedocument.submetaobjectname` |
| `size` | | ファイルサイズ（バイト）。zipの分割と容量の集計に使う | `system$filedocument.size` |
| `changeddate` | | 変更日時。新しいものから送る | `system$filedocument.changeddate` |

※ `__uuid__` と `__filename__` は、少なくともどちらか一方が必要です（両方あれば両方で照合します）。
※ 対象は `hascontents = true` のレコードに限ってください。

**例**

```csv
id,__uuid__,__filename__,submetaobjectname,size,changeddate
844424930132370,101cbd13-3058-4823-81ba-1ff7febecba6,4030,Main.FileDocument,69652,2018-02-19 04:50:10.155
46724846133971108,3ed8d118-5c20-4876-bf46-3ad2c9f691ad,34682,Main.FacilityFileDocument,73293,2019-02-06 07:46:54.721
```

### 3-2. 自動チェック

`init` の実行時に、次のチェックが自動で行われます。不正な行が1件でもあれば、**進捗DBを作らずに停止**するので、CSVを直してから再実行してください。

| チェック | 結果 |
|---|---|
| 必須の列（`id` と、`__uuid__` または `__filename__`）がない | 停止 |
| `id` や `size` が数値ではない | 停止（該当行を先頭20件まで表示） |
| `__uuid__` と `__filename__` が両方とも空 | 停止（同上） |
| 同じ `id` が複数行ある | 最初の1行だけを使う（件数を表示） |

### 3-3. 移行しないファイルのレコードについて（PJで要判断）

移行先アプリは DB-only でリストアするため、**移行対象外のファイルの FileDocument レコードも移行先アプリに残ります**（中身のないレコードになり、開こうとするとエラーになります）。
移行が終わった後で、削除する、`HasContents` を false にする、そのまま残す、のどれにするかを決めておいてください。

`/data/work/mapping.csv` に置いたら（例：手元のPCから `scp`）、手順4に進みます。

```bash
head -3 /data/work/mapping.csv
wc -l /data/work/mapping.csv             # ヘッダーを含む行数
```

---

## 4. init：突き合わせと進捗DBの作成

```bash
cd /data/work
python3 migrate_files.py init --mapping mapping.csv --files-dir /data/files --export-unmatched unmatched.csv
```

送る必要のないエンティティがあれば、`--exclude-entity Main.TempFile` のように指定して除外できます（複数指定可）。

**出力例と確認ポイント**

```
対応表: 3000000 件（除外エンティティ 0 件、重複id 0 件は無視）
ファイル: 12000120 件
送信対象: 2999990 件 / 180.2 GB
対応表にないファイル(移行対象外・孤立ファイル): 9000130 件 -> 送信しません
対応表にあるがファイルが見つからない: 10 件 -> 送信できません（unmatched.csv で確認）
```

- **送信対象**が、対応表の件数とほぼ同じであること。
- **ファイルが見つからない**件数が少数であること。中身は `unmatched.csv` で確認できます。
- 「対応表にないファイル」は移行対象外の分なので、多くても問題ありません。
- 送信対象が極端に少ない場合は、ファイル名がUUIDではない可能性があります。手順2の確認で出たファイル名と、`mapping.csv` の `__uuid__` / `__filename__` を見比べてください。

---

## 5. send：送信する

パスワードはコマンド履歴に残らないよう、入力して環境変数に入れます（入力した文字は表示されません。ターミナルを閉じると消えるので、開き直したら再設定してください）。

```bash
cd /data/work
read -rsp "API password: " MX_MIGRATION_PASSWORD; echo; export MX_MIGRATION_PASSWORD
URL="https://<移行先アプリ>.mendixcloud.com/rest/filedocumentmigration/v1/batch"
```

### 5-1. スモークテスト（10件）

```bash
python3 migrate_files.py send --url "$URL" --user migration_user --limit 10
```

- `ok=10` などと表示されること。
- 移行先アプリの画面から、送ったファイルを開けること。

### 5-2. 速度の計測（数千件）

```bash
python3 migrate_files.py send --url "$URL" --user migration_user --limit 5000 --workers 4
python3 migrate_files.py send --url "$URL" --user migration_user --limit 5000 --workers 8
```

ログに出る `件/秒` と `残り○時間` で、本番の所要時間を見積もります。
あわせて、Mendix Portal の Metrics で**移行先アプリの CPU、メモリ、DB の負荷**を確認してください。

### 5-3. 本実行（tmux の中で）

```bash
tmux new -s mig
# --- ここから tmux の中 ---
cd /data/work
read -rsp "API password: " MX_MIGRATION_PASSWORD; echo; export MX_MIGRATION_PASSWORD
URL="https://<移行先アプリ>.mendixcloud.com/rest/filedocumentmigration/v1/batch"
python3 migrate_files.py send --url "$URL" --user migration_user --workers 8
```

- tmux から抜ける（処理は動き続ける）：**Ctrl+b を押してから d**
- 再接続する：`tmux attach -t mig`
- 30秒ごとに、進捗（ok / skip / error、速度、残りの時間）が表示されます。
- 止めたいときは **Ctrl+C** を押します。送信中のバッチが終わるのを待ってから止まります。**同じコマンドを再実行すれば続きから**送ります。
- error になった分は、自動で最大3周まで再送します（`--passes`）。

別のターミナルで、ログをリアルタイムに見ることもできます。

```bash
tail -f /data/work/migration.log
```

### 主なオプション

| オプション | 既定値 | 説明 |
|---|---|---|
| `--workers` | 4 | 並列数。速度と移行先アプリの負荷を見て調整する |
| `--batch-files` | 100 | 1つのzipに入れる最大件数 |
| `--batch-mb` | 50 | 1つのzipの最大サイズ（MB）。これより大きいファイルは単独で送る |
| `--timeout` | 300 | 1リクエストのタイムアウト（秒） |
| `--http-retries` | 3 | 500や通信エラーのときに、その場でリトライする回数 |
| `--max-attempts` | 5 | 1ファイルあたりの送信回数の上限。超えたものは送らなくなる |
| `--passes` | 3 | error になった分を再送する周回数 |
| `--limit` | なし | この件数だけ送って終了する（テスト用） |

---

## 6. report：結果を確認する

```bash
python3 migrate_files.py report --export-failed failed.csv
```

```
状態別:
  ok          2,999,950 件     180.1 GB
  skip               30 件       0.0 GB
  error              10 件       0.1 GB
```

| 状態 | 意味 | 対応 |
|---|---|---|
| ok | 書き込み完了 | なし |
| skip | 移行先アプリにそのIDがない、または FileDocument ではない | 再送しても変わらない。`failed.csv` の内容を業務的に確認する |
| error | 通信エラー、サーバー側での書き込み失敗、応答件数の不一致など | `send` を再実行する。上限に達したものは `last_error` を見て個別に調査する |

`failed.csv` は UTF-8 です。手元のPCに取ってきて（`scp`）、Excel で文字化けする場合は「データ → テキストまたはCSVから」で文字コードに UTF-8 を指定して開いてください。

---

## 7. スクリプトが自動でやっていること（参考）

- **送信の順番**：`changeddate` の新しいものから送ります（よく使われるファイルから先に復旧させるため）。
- **件数の照合**：zipが途中で切れていてもAPIは200を返すことがあるため、「送った件数」と「ok＋skip＋error」を必ず照らし合わせます。一致しない場合は、そのzipを丸ごと次回再送します。
- **認証エラー（401/403）**：その時点ですぐに中断します（全件 error になるのを防ぐため）。
- **zipの形式**：圧縮しない（STORED）形式です。PDFなどは元から圧縮されているので、CPUを使わずに済みます。

---

## 8. トラブルシューティング

| 症状 | 原因と対処 |
|---|---|
| `requests が必要です` と出る | `pip3 install --user requests` を実行する |
| `No space left on device` | `/data` の容量不足。`df -h /data` で確認し、EBSを拡張する |
| `HTTP 401` で中断する | ユーザー名やパスワードが違う、またはユーザーに MigrationAPI ロールが付いていない |
| `HTTP 403` で中断する | Access Restriction Profile にEC2のIP（Elastic IP）が入っていない、またはサービスの Allowed roles の設定が違う |
| ほぼ全件が skip になる | 移行先アプリのDBが、対応表を作ったバックアップと違う（前提1・2を確認） |
| `件数不一致` が頻発する | 通信が不安定、またはzipが大きすぎる。`--batch-mb` を小さくする |
| error で `HTTP 500` が多い | 移行先アプリのログ（ログノード `FileDocumentMigrator`）を確認する。負荷が原因なら `--workers` を減らす |
| 速度が出ない | `--workers` を増やす。移行先アプリの CPU が上限に達しているなら、インスタンスの増強も検討する |
| SSHが切れたら止まっていた | tmux の外で実行していた。tmux の中で、同じコマンドを再実行すれば続きから送る |
| 1GB を超えるファイルがある | Mendix Cloud のアップロード上限に当たる可能性があるため、`report` の error を確認し、個別に対応する |

---

## 9. 後片付け

- 移行先アプリから `FileDocumentMigrator` モジュール、移行用ユーザー、Access Restriction Profile を削除してデプロイする。
- EC2、EBS（`/data`）を削除する（親のデータが残っているため）。
- `migration_state.db` と `migration.log` は、移行の証跡として必要な期間だけ保管する。
