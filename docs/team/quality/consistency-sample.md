# 모순 독립 표본 판정 — R4 (D-1208-02 · D-1209-02)

`pnpm check:ready` R4가 이 파일을 읽는다(#532). `consistency-116.md`는 `--write`로 다시 생성되므로 판정은 이 파일에만 적는다. 판정 절차·체크리스트는 #533.

- 추출일: 2026-12-09 01:30 KST(#533, 추출자 = 작업 루틴 H0 — 판정자 아님)
- 시드(추출일 main SHA): `48f6b5c5cb76a4eaf3fe3a6ad4ef34b3554ddee8` → 정수 시드 `parseInt('48f6b5c', 16)`
- 추출 방법: registry `slug:` 116개를 사전순 정렬 → mulberry32(시드)로 Fisher–Yates 섞기 → 앞 15개 = R. #512 대상 여부로 거르지 않는다.
- 추출 명령(bash, 저장소 루트):

```
git show 48f6b5c:src/lib/games/registry.ts | node -e "const t=require(\"fs\").readFileSync(0,\"utf8\");const s=[...new Set([...t.matchAll(/^\s+slug: '([a-z0-9-]+)'/gm)].map(m=>m[1]))].sort();let a=parseInt(\"48f6b5c\",16)>>>0;const r=()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};for(let i=s.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[s[i],s[j]]=[s[j],s[i]]}console.log(s.length+\" \"+s.slice(0,15).join(\" \"))"
```

- 추출 결과
  - R 15: checkers · lights-out · fizzbeat · reversi · pyramid · stakehouse · dominoes · kakuro · polytap · ricochet · sprout-sums · interlock · shadowfit · nonogram · prospector
  - L 5: #512 최종(01-03) 머지 뒤 01-04에 그 SHA의 check:thin 편집 본문 하위 10쪽에서 뽑는다(D-1209-02 5).
- R 판정(2026-12-09, main 48f6b5c): **에이전트 판정(사람 기준 체크리스트 10항)**. 판정자 agent-A·agent-B·agent-C는 서로 독립한 에이전트이고 작성자·추출자가 아니다. 세 판정자 모두 판정 능력 검사 통과(심은 모순 3/3 · 정상 2쪽 오탐 0, 기록 #533). A·B 일치 14/15쪽(불일치 nonogram → C). 모순 2쪽: lights-out(#536), nonogram(#537) — 고친 뒤 그 쪽만 재판정.

## 판정 칸 형식 (형식 밖 값은 무효)

```
OK · <SHA7> · <판정자> · <R|L>
모순: <내용> · <SHA7> · <판정자> · <R|L>
```

- **SHA7** = 판정할 때 본 main 커밋(7자). 그 뒤 그 쪽 편집 본문(registry·gameIntros·measured·measured.snapshot의 그 게임 항목)이 바뀌면 그 칸은 자동으로 '미판정'이다. 바뀐 쪽만 다시 판정한다.
- **판정자** = 에이전트 이름. A·B는 서로 다른 독립 판정자이고 작성자는 판정자가 될 수 없다. A·B가 다르면 세 번째 판정자가 C 칸을 채운다.
- **R** = 무작위 표본(≥15), **L** = check:thin 편집 본문 하위 10쪽 안(≥5). 한 쪽의 칸끼리 표식이 같아야 한다.
- 판정자별 판정 능력 검사(심은 모순 3/3 · 정상 2쪽 오탐 0) 기록은 #533에 남긴다.

| slug | 판정 A | 판정 B | 판정 C(불일치 시) |
|---|---|---|---|
| checkers | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| lights-out | 모순: Strategy의 chase the lights가 대부분 푼다는 팁이 같은 쪽 측정 24.7%와 어긋남(registry.ts:763 ↔ measured.snapshot.json:752) #536 · 48f6b5c · agent-A · R | 모순: Strategy의 chase the lights가 대부분 푼다는 팁이 같은 쪽 측정 24.7%와 어긋남(registry.ts:763 ↔ measured.snapshot.json:752) #536 · 48f6b5c · agent-B · R | |
| fizzbeat | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| reversi | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| pyramid | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| stakehouse | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| dominoes | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| kakuro | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| polytap | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| ricochet | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| sprout-sums | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| interlock | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| shadowfit | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
| nonogram | OK · 48f6b5c · agent-A · R | 모순: About의 칸이 빈칸 채움 X로 순환한다는 설명이 실제 Fill·Mark 모드 토글과 다름(GameNonogram.tsx:180-184) #537 · 48f6b5c · agent-B · R | 모순: About의 칸이 빈칸 채움 X로 순환한다는 설명이 실제 Fill·Mark 모드 토글과 다름(GameNonogram.tsx:180-184) #537 · 48f6b5c · agent-C · R |
| prospector | OK · 48f6b5c · agent-A · R | OK · 48f6b5c · agent-B · R | |
