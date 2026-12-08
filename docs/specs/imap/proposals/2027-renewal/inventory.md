# 到 2027-03-31 的日期欄位盤點

掃描 research 全部 112 檔，其中 86 份 JSON／JSONL。效期、會計期末、季度、日曆涵蓋年與缺失的期末逐欄列於下表；觀測日等上下文日期另完整保留於 inventory.json，沒有當成到期日。

路徑均相對於 `lecture/新手投資講座/industry-map/`；JSON pointer 的陣列索引從 0 起算。`periodEnd` 是會計期間，不能靠延長日期假裝換成新財報。

| file:line | JSON pointer | 值／到期日 | 流程影響 |
| --- | --- | --- | --- |
| `research/approvals/2026-10-09-a-dates-v2.json:34` | `/validFrom` | 2026-10-08 | G-ENG-02 before validFrom; start boundary, not expiration |
| `research/approvals/2026-10-09-a-dates-v2.json:35` | `/validUntil` | 2026-12-31 | G-ENG-02; checkApproval; selected/recursive approval STOP (superseded record is ancestry only) |
| `research/approvals/2026-10-09-a.json:34` | `/validFrom` | 2026-10-09 | G-ENG-02 before validFrom; start boundary, not expiration |
| `research/approvals/2026-10-09-a.json:35` | `/validUntil` | 2026-12-31 | G-ENG-02; checkApproval; selected/recursive approval STOP (superseded record is ancestry only) |
| `research/approvals/2026-10-09-b-dates-v2.json:46` | `/validFrom` | 2026-10-08 | G-ENG-02 before validFrom; start boundary, not expiration |
| `research/approvals/2026-10-09-b-dates-v2.json:47` | `/validUntil` | 2026-12-31 | G-ENG-02; checkApproval; selected/recursive approval STOP (superseded record is ancestry only) |
| `research/approvals/2026-10-09-b.json:46` | `/validFrom` | 2026-10-09 | G-ENG-02 before validFrom; start boundary, not expiration |
| `research/approvals/2026-10-09-b.json:47` | `/validUntil` | 2026-12-31 | G-ENG-02; checkApproval; selected/recursive approval STOP (superseded record is ancestry only) |
| `research/approvals/2026-10-09-c.json:12` | `/validFrom` | 2026-10-08 | G-ENG-02 before validFrom; start boundary, not expiration |
| `research/approvals/2026-10-09-c.json:13` | `/validUntil` | 2026-12-31 | G-ENG-02; checkApproval; selected/recursive approval STOP (superseded record is ancestry only) |
| `research/calendar/2026.json:3` | `/year` | 2026 | G-CAL-01 outside covered calendar year; batch STOP; JC-54 dependency |
| `research/judgment/2026-10-08-legacy929.json:38` | `/directions/0/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:55` | `/directions/0/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:79` | `/directions/0/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:100` | `/directions/0/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:117` | `/directions/0/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:148` | `/directions/0/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:186` | `/directions/1/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:207` | `/directions/1/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:247` | `/directions/1/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:276` | `/directions/1/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:293` | `/directions/1/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:324` | `/directions/1/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:362` | `/directions/2/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:383` | `/directions/2/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:411` | `/directions/2/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:432` | `/directions/2/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:449` | `/directions/2/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:488` | `/directions/2/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:526` | `/directions/3/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:547` | `/directions/3/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:571` | `/directions/3/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:592` | `/directions/3/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:613` | `/directions/3/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:645` | `/directions/3/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:691` | `/directions/4/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:712` | `/directions/4/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:736` | `/directions/4/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:757` | `/directions/4/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:778` | `/directions/4/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:813` | `/directions/4/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:851` | `/directions/5/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:872` | `/directions/5/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:904` | `/directions/5/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:933` | `/directions/5/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:950` | `/directions/5/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:981` | `/directions/5/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1019` | `/directions/6/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1040` | `/directions/6/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1068` | `/directions/6/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1089` | `/directions/6/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1106` | `/directions/6/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1129` | `/directions/6/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1167` | `/directions/7/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1188` | `/directions/7/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1220` | `/directions/7/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1237` | `/directions/7/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1254` | `/directions/7/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1277` | `/directions/7/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1315` | `/directions/8/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1336` | `/directions/8/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1372` | `/directions/8/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1397` | `/directions/8/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1414` | `/directions/8/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1449` | `/directions/8/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1483` | `/directions/9/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1500` | `/directions/9/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1524` | `/directions/9/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1545` | `/directions/9/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1562` | `/directions/9/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1585` | `/directions/9/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1623` | `/directions/10/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1644` | `/directions/10/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1664` | `/directions/10/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1685` | `/directions/10/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1702` | `/directions/10/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1725` | `/directions/10/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1759` | `/directions/11/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1780` | `/directions/11/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1804` | `/directions/11/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1825` | `/directions/11/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1846` | `/directions/11/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1869` | `/directions/11/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1903` | `/directions/12/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1920` | `/directions/12/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1964` | `/directions/12/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:1981` | `/directions/12/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2018` | `/directions/12/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2041` | `/directions/12/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2075` | `/directions/13/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2092` | `/directions/13/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2136` | `/directions/13/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2153` | `/directions/13/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2166` | `/directions/13/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2189` | `/directions/13/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2219` | `/directions/14/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2232` | `/directions/14/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2252` | `/directions/14/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2269` | `/directions/14/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2290` | `/directions/14/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2325` | `/directions/14/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2359` | `/directions/15/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2376` | `/directions/15/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2400` | `/directions/15/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2417` | `/directions/15/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2438` | `/directions/15/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2442` | `/directions/15/valuation/bvps/periodEnd` | 2026-06-30 | not expiry; accounting reference, no automatic freshness gate |
| `research/judgment/2026-10-08-legacy929.json:2452` | `/directions/15/valuation/pb/peerBvps/periodEnd` | 2026-06-30 | not expiry; accounting reference, no automatic freshness gate |
| `research/judgment/2026-10-08-legacy929.json:2471` | `/directions/15/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2505` | `/directions/16/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2522` | `/directions/16/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2542` | `/directions/16/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2559` | `/directions/16/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2572` | `/directions/16/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2595` | `/directions/16/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2629` | `/directions/17/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2646` | `/directions/17/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2678` | `/directions/17/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2695` | `/directions/17/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2712` | `/directions/17/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2741` | `/directions/17/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2775` | `/directions/18/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2788` | `/directions/18/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2800` | `/directions/18/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2824` | `/directions/18/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2845` | `/directions/18/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2878` | `/directions/18/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2916` | `/directions/19/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2937` | `/directions/19/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2958` | `/directions/19/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:2983` | `/directions/19/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:3008` | `/directions/19/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-08-legacy929.json:3027` | `/directions/19/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:38` | `/directions/0/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:55` | `/directions/0/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:79` | `/directions/0/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:100` | `/directions/0/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:117` | `/directions/0/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:148` | `/directions/0/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:186` | `/directions/1/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:207` | `/directions/1/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:247` | `/directions/1/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:276` | `/directions/1/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:293` | `/directions/1/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:324` | `/directions/1/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:362` | `/directions/2/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:383` | `/directions/2/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:411` | `/directions/2/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:432` | `/directions/2/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:449` | `/directions/2/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:488` | `/directions/2/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:526` | `/directions/3/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:547` | `/directions/3/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:571` | `/directions/3/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:592` | `/directions/3/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:613` | `/directions/3/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:645` | `/directions/3/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:691` | `/directions/4/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:712` | `/directions/4/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:736` | `/directions/4/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:757` | `/directions/4/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:778` | `/directions/4/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:813` | `/directions/4/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:851` | `/directions/5/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:872` | `/directions/5/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:904` | `/directions/5/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:933` | `/directions/5/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:950` | `/directions/5/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:981` | `/directions/5/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1019` | `/directions/6/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1040` | `/directions/6/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1068` | `/directions/6/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1089` | `/directions/6/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1106` | `/directions/6/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1129` | `/directions/6/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1167` | `/directions/7/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1188` | `/directions/7/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1220` | `/directions/7/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1237` | `/directions/7/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1254` | `/directions/7/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1277` | `/directions/7/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1315` | `/directions/8/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1336` | `/directions/8/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1372` | `/directions/8/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1397` | `/directions/8/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1414` | `/directions/8/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1449` | `/directions/8/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1483` | `/directions/9/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1500` | `/directions/9/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1524` | `/directions/9/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1545` | `/directions/9/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1562` | `/directions/9/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1585` | `/directions/9/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1623` | `/directions/10/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1644` | `/directions/10/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1664` | `/directions/10/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1685` | `/directions/10/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1702` | `/directions/10/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1725` | `/directions/10/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1759` | `/directions/11/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1780` | `/directions/11/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1804` | `/directions/11/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1825` | `/directions/11/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1846` | `/directions/11/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1869` | `/directions/11/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1903` | `/directions/12/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1920` | `/directions/12/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1964` | `/directions/12/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:1981` | `/directions/12/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2018` | `/directions/12/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2041` | `/directions/12/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2075` | `/directions/13/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2092` | `/directions/13/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2136` | `/directions/13/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2153` | `/directions/13/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2166` | `/directions/13/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2189` | `/directions/13/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2219` | `/directions/14/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2232` | `/directions/14/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2252` | `/directions/14/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2269` | `/directions/14/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2290` | `/directions/14/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2325` | `/directions/14/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2359` | `/directions/15/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2376` | `/directions/15/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2400` | `/directions/15/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2417` | `/directions/15/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2438` | `/directions/15/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2442` | `/directions/15/valuation/bvps/periodEnd` | 2026-06-30 | not expiry; accounting reference, no automatic freshness gate |
| `research/judgment/2026-10-09-a.json:2452` | `/directions/15/valuation/pb/peerBvps/periodEnd` | 2026-06-30 | not expiry; accounting reference, no automatic freshness gate |
| `research/judgment/2026-10-09-a.json:2471` | `/directions/15/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2505` | `/directions/16/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2522` | `/directions/16/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2542` | `/directions/16/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2559` | `/directions/16/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2572` | `/directions/16/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2595` | `/directions/16/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2629` | `/directions/17/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2646` | `/directions/17/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2678` | `/directions/17/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2695` | `/directions/17/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2712` | `/directions/17/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2741` | `/directions/17/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2775` | `/directions/18/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2788` | `/directions/18/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2800` | `/directions/18/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2824` | `/directions/18/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2845` | `/directions/18/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2878` | `/directions/18/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2916` | `/directions/19/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2937` | `/directions/19/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2958` | `/directions/19/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:2983` | `/directions/19/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:3008` | `/directions/19/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-a.json:3027` | `/directions/19/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:38` | `/directions/0/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:55` | `/directions/0/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:79` | `/directions/0/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:100` | `/directions/0/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:117` | `/directions/0/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:123` | `/directions/0/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:149` | `/directions/0/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:187` | `/directions/1/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:208` | `/directions/1/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:248` | `/directions/1/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:277` | `/directions/1/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:294` | `/directions/1/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:300` | `/directions/1/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:326` | `/directions/1/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:364` | `/directions/2/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:385` | `/directions/2/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:413` | `/directions/2/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:434` | `/directions/2/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:451` | `/directions/2/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:457` | `/directions/2/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:491` | `/directions/2/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:529` | `/directions/3/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:550` | `/directions/3/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:574` | `/directions/3/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:595` | `/directions/3/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:616` | `/directions/3/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:623` | `/directions/3/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:649` | `/directions/3/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:695` | `/directions/4/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:716` | `/directions/4/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:740` | `/directions/4/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:761` | `/directions/4/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:782` | `/directions/4/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:788` | `/directions/4/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:818` | `/directions/4/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:856` | `/directions/5/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:877` | `/directions/5/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:909` | `/directions/5/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:938` | `/directions/5/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:955` | `/directions/5/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:961` | `/directions/5/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:987` | `/directions/5/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1025` | `/directions/6/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1046` | `/directions/6/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1074` | `/directions/6/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1095` | `/directions/6/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1112` | `/directions/6/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1118` | `/directions/6/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:1136` | `/directions/6/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1174` | `/directions/7/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1195` | `/directions/7/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1227` | `/directions/7/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1244` | `/directions/7/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1261` | `/directions/7/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1267` | `/directions/7/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:1285` | `/directions/7/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1323` | `/directions/8/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1344` | `/directions/8/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1380` | `/directions/8/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1405` | `/directions/8/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1422` | `/directions/8/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1428` | `/directions/8/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:1458` | `/directions/8/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1492` | `/directions/9/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1509` | `/directions/9/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1533` | `/directions/9/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1554` | `/directions/9/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1571` | `/directions/9/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1577` | `/directions/9/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:1595` | `/directions/9/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1633` | `/directions/10/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1654` | `/directions/10/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1674` | `/directions/10/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1695` | `/directions/10/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1712` | `/directions/10/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1718` | `/directions/10/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:1736` | `/directions/10/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1770` | `/directions/11/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1791` | `/directions/11/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1815` | `/directions/11/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1836` | `/directions/11/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1857` | `/directions/11/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1863` | `/directions/11/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:1881` | `/directions/11/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1915` | `/directions/12/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1932` | `/directions/12/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1976` | `/directions/12/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:1993` | `/directions/12/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2030` | `/directions/12/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2036` | `/directions/12/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:2054` | `/directions/12/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2088` | `/directions/13/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2105` | `/directions/13/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2149` | `/directions/13/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2166` | `/directions/13/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2179` | `/directions/13/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2185` | `/directions/13/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:2203` | `/directions/13/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2233` | `/directions/14/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2246` | `/directions/14/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2266` | `/directions/14/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2283` | `/directions/14/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2304` | `/directions/14/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2310` | `/directions/14/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:2340` | `/directions/14/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2374` | `/directions/15/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2391` | `/directions/15/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2415` | `/directions/15/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2432` | `/directions/15/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2453` | `/directions/15/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2457` | `/directions/15/valuation/bvps/periodEnd` | 2026-06-30 | not expiry; accounting reference, no automatic freshness gate |
| `research/judgment/2026-10-09-b.json:2467` | `/directions/15/valuation/pb/peerBvps/periodEnd` | 2026-06-30 | not expiry; accounting reference, no automatic freshness gate |
| `research/judgment/2026-10-09-b.json:2486` | `/directions/15/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2520` | `/directions/16/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2537` | `/directions/16/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2557` | `/directions/16/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2574` | `/directions/16/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2587` | `/directions/16/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2593` | `/directions/16/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:2611` | `/directions/16/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2645` | `/directions/17/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2662` | `/directions/17/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2694` | `/directions/17/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2711` | `/directions/17/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2728` | `/directions/17/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2734` | `/directions/17/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:2758` | `/directions/17/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2792` | `/directions/18/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2805` | `/directions/18/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2817` | `/directions/18/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2841` | `/directions/18/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2862` | `/directions/18/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2868` | `/directions/18/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-b.json:2896` | `/directions/18/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2934` | `/directions/19/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2955` | `/directions/19/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:2976` | `/directions/19/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:3001` | `/directions/19/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:3026` | `/directions/19/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-b.json:3045` | `/directions/19/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:38` | `/directions/0/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:55` | `/directions/0/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:79` | `/directions/0/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:100` | `/directions/0/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:117` | `/directions/0/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:123` | `/directions/0/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:149` | `/directions/0/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:187` | `/directions/1/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:208` | `/directions/1/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:248` | `/directions/1/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:277` | `/directions/1/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:294` | `/directions/1/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:300` | `/directions/1/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:326` | `/directions/1/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:364` | `/directions/2/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:385` | `/directions/2/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:413` | `/directions/2/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:434` | `/directions/2/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:451` | `/directions/2/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:457` | `/directions/2/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:491` | `/directions/2/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:529` | `/directions/3/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:550` | `/directions/3/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:574` | `/directions/3/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:595` | `/directions/3/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:616` | `/directions/3/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:623` | `/directions/3/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:649` | `/directions/3/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:695` | `/directions/4/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:716` | `/directions/4/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:740` | `/directions/4/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:761` | `/directions/4/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:782` | `/directions/4/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:788` | `/directions/4/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:818` | `/directions/4/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:856` | `/directions/5/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:877` | `/directions/5/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:909` | `/directions/5/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:938` | `/directions/5/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:955` | `/directions/5/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:961` | `/directions/5/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:987` | `/directions/5/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1025` | `/directions/6/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1046` | `/directions/6/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1074` | `/directions/6/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1095` | `/directions/6/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1112` | `/directions/6/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1118` | `/directions/6/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:1136` | `/directions/6/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1174` | `/directions/7/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1195` | `/directions/7/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1227` | `/directions/7/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1244` | `/directions/7/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1261` | `/directions/7/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1267` | `/directions/7/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:1285` | `/directions/7/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1323` | `/directions/8/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1344` | `/directions/8/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1380` | `/directions/8/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1405` | `/directions/8/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1422` | `/directions/8/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1428` | `/directions/8/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:1458` | `/directions/8/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1492` | `/directions/9/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1509` | `/directions/9/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1533` | `/directions/9/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1554` | `/directions/9/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1571` | `/directions/9/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1577` | `/directions/9/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:1595` | `/directions/9/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1633` | `/directions/10/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1654` | `/directions/10/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1674` | `/directions/10/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1695` | `/directions/10/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1712` | `/directions/10/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1718` | `/directions/10/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:1736` | `/directions/10/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1770` | `/directions/11/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1791` | `/directions/11/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1815` | `/directions/11/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1836` | `/directions/11/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1857` | `/directions/11/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1863` | `/directions/11/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:1881` | `/directions/11/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1915` | `/directions/12/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1932` | `/directions/12/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1976` | `/directions/12/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:1993` | `/directions/12/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2030` | `/directions/12/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2036` | `/directions/12/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:2054` | `/directions/12/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2088` | `/directions/13/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2105` | `/directions/13/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2149` | `/directions/13/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2166` | `/directions/13/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2179` | `/directions/13/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2185` | `/directions/13/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:2203` | `/directions/13/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2233` | `/directions/14/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2246` | `/directions/14/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2266` | `/directions/14/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2283` | `/directions/14/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2304` | `/directions/14/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2310` | `/directions/14/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:2340` | `/directions/14/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2374` | `/directions/15/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2391` | `/directions/15/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2415` | `/directions/15/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2432` | `/directions/15/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2453` | `/directions/15/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2457` | `/directions/15/valuation/bvps/periodEnd` | 2026-06-30 | not expiry; accounting reference, no automatic freshness gate |
| `research/judgment/2026-10-09-c.json:2467` | `/directions/15/valuation/pb/peerBvps/periodEnd` | 2026-06-30 | not expiry; accounting reference, no automatic freshness gate |
| `research/judgment/2026-10-09-c.json:2486` | `/directions/15/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2520` | `/directions/16/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2537` | `/directions/16/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2557` | `/directions/16/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2574` | `/directions/16/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2587` | `/directions/16/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2593` | `/directions/16/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:2611` | `/directions/16/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2645` | `/directions/17/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2662` | `/directions/17/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2694` | `/directions/17/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2711` | `/directions/17/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2728` | `/directions/17/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2734` | `/directions/17/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:2758` | `/directions/17/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2792` | `/directions/18/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2805` | `/directions/18/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2817` | `/directions/18/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2841` | `/directions/18/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2862` | `/directions/18/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2868` | `/directions/18/valuation/eps/periodEnd` | 2026-06-30 | not expiry; newer filing -> epsWindowStale for this direction; missing/invalid -> G-DATA-03 batch STOP |
| `research/judgment/2026-10-09-c.json:2896` | `/directions/18/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2934` | `/directions/19/factors/漲/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2955` | `/directions/19/factors/缺/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:2976` | `/directions/19/factors/財/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:3001` | `/directions/19/factors/轉/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:3026` | `/directions/19/valuation/validUntil` | 2026-11-14 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/judgment/2026-10-09-c.json:3045` | `/directions/19/catalyst/validUntil` | 2026-12-31 | no STOP reasonCode; expiredEvidence excludes this direction from priority; scores retained |
| `research/legacy-929/q4-selection-20260917/proof-extension/r18-unmodeled-directions-20260918.json:1075` | `/models/8/share_basis/effective_date` | 2026-09-04(Fri) | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:14` | `/changes/0/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:25` | `/changes/1/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:36` | `/changes/2/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:47` | `/changes/3/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:58` | `/changes/4/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:69` | `/changes/5/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:80` | `/changes/6/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:91` | `/changes/7/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:102` | `/changes/8/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:113` | `/changes/9/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:124` | `/changes/10/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:135` | `/changes/11/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:146` | `/changes/12/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:157` | `/changes/13/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:168` | `/changes/14/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:179` | `/changes/15/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:190` | `/changes/16/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend-adopted.json:201` | `/changes/17/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:14` | `/changes/0/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:25` | `/changes/1/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:36` | `/changes/2/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:47` | `/changes/3/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:58` | `/changes/4/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:69` | `/changes/5/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:80` | `/changes/6/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:91` | `/changes/7/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:102` | `/changes/8/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:113` | `/changes/9/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:124` | `/changes/10/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:135` | `/changes/11/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:146` | `/changes/12/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:157` | `/changes/13/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:168` | `/changes/14/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:179` | `/changes/15/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:190` | `/changes/16/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/proposals/2026-10-09-periodend.json:201` | `/changes/17/to` | 2026-06-30 | historical/context only; no direct pipeline expiry gate |
| `research/rubric/2026-09-27-legacy929.json:61` | `/financialFactor/periods/to` | 2026Q2 | semantic period only; no automatic expiry gate; research review required |
| `research/rubric/2026-09-27-legacy929.json:65` | `/effectiveFrom` | 2026-09-27 | G-ENG-03 before effectiveFrom; start boundary, not expiration |
| `research/rubric/2026-09-27-legacy929.json:66` | `/effectiveTo` | 2026-12-31 | G-ENG-03; S2 / assemble; batch STOP |
| `research/rubric/2026-09-27-legacy929.json:67` | `/catalystQuarter` | 2026Q4 | semantic period only; no automatic expiry gate; research review required |
| `research/rubric/2026-10-09-negval.json:81` | `/financialFactor/periods/to` | 2026Q2 | semantic period only; no automatic expiry gate; research review required |
| `research/rubric/2026-10-09-negval.json:85` | `/effectiveFrom` | 2026-10-08 | G-ENG-03 before effectiveFrom; start boundary, not expiration |
| `research/rubric/2026-10-09-negval.json:86` | `/effectiveTo` | 2026-12-31 | G-ENG-03; S2 / assemble; batch STOP |
| `research/rubric/2026-10-09-negval.json:87` | `/catalystQuarter` | 2026Q4 | semantic period only; no automatic expiry gate; research review required |
| `research/rubric/2026-10-09-negval.json:183` | `/changesFromPrevious/2/to` | 2026-10-08 | semantic period only; no automatic expiry gate; research review required |
