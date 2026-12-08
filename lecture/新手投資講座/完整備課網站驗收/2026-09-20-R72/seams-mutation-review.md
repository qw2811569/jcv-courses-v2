# Content seams mutation review

{
  "checkedAt": "2026-09-19T20:05:06.797Z",
  "selector": {
    "matches": 1,
    "overviewMentionExcluded": true,
    "issuerHeading": "h1-h3 containing 光聖"
  },
  "cases": [
    {
      "name": "base",
      "gateRejected": false,
      "detail": "accepted",
      "expectedRejected": false
    },
    {
      "name": "overview-only 光聖 mention",
      "gateRejected": false,
      "detail": "accepted",
      "expectedRejected": false
    },
    {
      "name": "remove issuer slide",
      "gateRejected": true,
      "detail": "issuer count 0",
      "expectedRejected": true
    },
    {
      "name": "duplicate issuer slide",
      "gateRejected": true,
      "detail": "issuer count 2",
      "expectedRejected": true
    },
    {
      "name": "remove raw-material phrase",
      "gateRejected": true,
      "detail": "raw material constraint missing",
      "expectedRejected": true
    },
    {
      "name": "remove adverse-consequence phrase",
      "gateRejected": true,
      "detail": "adverse consequence missing",
      "expectedRejected": true
    }
  ],
  "allMutationsRejected": true
}

結論：overview 只有段落提及光聖，不計入 issuer selector；移除 issuer、複製 issuer、移除原料約束或移除「缺是阻力不是助力」皆被隔離檢查拒絕。canonical 未修改。
