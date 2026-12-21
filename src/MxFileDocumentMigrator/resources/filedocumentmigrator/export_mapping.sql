-- 対応表CSV 出力のサンプル（psql -f で実行）
--   ・WHERE 句を、移行対象の条件に合わせて書き換えてください。
--   ・出力先のパスは必要に応じて変更してください（区切りは / で書く）。
--   ・\copy は 1行で書く必要があります。条件が長くなる場合は、先に VIEW を作ってから \copy してください。
\encoding UTF8

-- 例) 条件を VIEW にしておく
CREATE OR REPLACE VIEW migration_target AS
SELECT f.id, f.__uuid__, f.__filename__, f.submetaobjectname, f.size, f.changeddate
FROM "system$filedocument" f
WHERE f.hascontents = true
  -- ↓ ここに移行対象の条件を書く（例）
  -- AND f.submetaobjectname IN ('Main.FileDocument', 'Main.FacilityFileDocument')
  -- AND f.changeddate >= '2020-01-01'
;

\copy (SELECT * FROM migration_target) TO 'D:/work/mapping.csv' CSV HEADER

-- 件数と容量の確認
SELECT submetaobjectname, COUNT(*) AS files, ROUND(SUM(size)/1024.0^3, 1) AS gb
FROM migration_target GROUP BY 1 ORDER BY 2 DESC;
