---
name: github-backup
description: 所有 repo 一律以 GitHub 當備份；能復原的東西都要在 GitHub（程式、文件、裁示、收據，大檔放私有 Release），VM 或帳號隨時可能沒了
metadata:
  node_type: memory
  type: feedback
  originSessionId: 6e96c797-374e-41b2-8445-4aaf5e230b5c
  modified: 2026-10-15T10:40:01.669Z
---

本人 2026-10-15 指示：「記住所有repo該怎麼備份或運用github就運用，不然到時候我vm額度沒了，要切換帳號就沒東西可以復原」。

**Why:** GCP 用的是儲值額度，用完後所有 VM（含正式機）都會停；本人也可能換帳號。只存在 VM 硬碟上的東西（未 commit 的文件、裁示紀錄、收據、release tar、排程腳本、記憶檔）都會一起消失。2026-10-15 曾發現 P4 主工作區有 510 個檔案從沒進 git。

**How to apply:**
- 每到一個工作段落就 commit＋push，不留長期未提交的工作；文件與決策紀錄走 PR 合進主線。
- 大檔（release tar、驗收證據壓縮檔）放私有 repo 的 GitHub Release 當附件，並在 repo 文件記 SHA；能從 commit 重建或從外部重抓的（瀏覽器、原始行情）只記重建方法，不硬塞。
- repo 外但復原需要的東西（systemd 排程、部署步驟、共用環境入口、Claude 記憶檔）在 repo 內留復原手冊或副本；秘密（token、密碼、金鑰）絕不放 GitHub，只寫「在哪裡、怎麼重新取得」。
- 其他 repo 的對話也要知道這條；看到別的 repo 有大量未 push 的東西就提醒其 owner。相關：[[gcp-budget]]、[[ci-placement]]
