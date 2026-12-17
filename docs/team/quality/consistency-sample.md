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
  - L 5(12-16, D-1210-08 ③ — #512가 12-09 닫혀 01-04 전제 없음): main `a6f0cf5` 빌드의 check:thin 편집 본문 하위 10 = skew 501 · aim-trainer 502 · carousel 502 · strata 502 · number-memory 506 · bearing 509 · bankshot 512 · loopgrid 528 · kakuro 530 · pong 536. R인 kakuro를 빼고 하위 5쪽 = skew · aim-trainer · carousel · strata · number-memory. 남은 L 후보 bearing · bankshot · loopgrid · pong은 01-04에 bottom10을 다시 센 뒤 판정한다.
  - 하위 10 명령: `pnpm build && node -e "import('./scripts/checks/thin.mjs').then(t=>console.log(t.analyze(t.loadGamePages('out')).rows.sort((a,b)=>a.editorialWords-b.editorialWords).slice(0,10).map(r=>r.slug+' '+r.editorialWords).join(' · ')))"`
- 판정(2026-12-16, main a6f0cf5 — #533 12-14분): **에이전트 판정(사람 기준 체크리스트 10항)**. R 15쪽 전부(12-09 판정 뒤 본문이 바뀐 5쪽 포함)와 L 5쪽을 새 SHA로 다시 판정했다. 판정자 agent-A-1216 · agent-B-1216 · agent-C-1216은 서로 독립한 새 에이전트이고 작성자·추출자가 아니다. 판정 능력 검사(저장소 밖 사본에 새로 심은 모순 3쪽 + 정상 대조 2쪽): A 3/3 · B 3/3 · C 3/3, 정상 대조 오탐 0(기록 #533). A·B 일치 11/20, 불일치 9쪽은 C가 판정. 결과 OK 13 · 모순 7(reversi · stakehouse · polytap · interlock · skew · aim-trainer · strata) — 고친 뒤 그 쪽만 재판정.
- 이전 판정(2026-12-09, main 48f6b5c, agent-A · agent-B · agent-C): R 15쪽 OK 13 · 모순 2(lights-out #536, nonogram #537 — #540으로 고침). 칸은 git 이력과 #533에 있다.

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
| checkers | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| lights-out | OK · a6f0cf5 · agent-A-1216 · R | 모순: 표시명 Lights Out이 실존 원작 상품명(registry.ts:751-752 gameIntros.ts:58 ↔ measured.test.ts:17) 10항 · a6f0cf5 · agent-B-1216 · R | OK · a6f0cf5 · agent-C-1216 · R |
| fizzbeat | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| reversi | 모순: 본문은 컴퓨터 난이도를 Easy와 Hard 두 단계로 씀(registry.ts:1055 gameIntros.ts:80 measured.ts:159,160,165) ↔ 게임은 Easy Medium Hard 3단계(GameReversi.tsx:73,359-372) 2항 7항 · a6f0cf5 · agent-A-1216 · R | 모순: 측정 블록 two levels와 설명 Easy and Hard(measured.ts:159,165 registry.ts:1055 gameIntros.ts:80) ↔ 화면은 Easy Medium Hard 3단계(GameReversi.tsx:73,359-375) 2항 7항 · a6f0cf5 · agent-B-1216 · R |  |
| pyramid | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| stakehouse | OK · a6f0cf5 · agent-A-1216 · R | 모순: 꽝을 내는 항아리가 richer and riskier라 함(gameIntros.ts:208) ↔ 꽝이 빠질수록 배당은 내리고 보석 확률은 오름(stakehouse/engine.ts:154-161,175-182) 1항 · a6f0cf5 · agent-B-1216 · R | 모순: 꽝이 이어지면 항아리가 richer and riskier라 함(gameIntros.ts:208) ↔ 꽝이 빠질수록 배당이 내림(stakehouse/engine.ts:154-161) 1항 · a6f0cf5 · agent-C-1216 · R |
| dominoes | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| kakuro | OK · a6f0cf5 · agent-A-1216 · R | 모순: Combos 도우미가 조합을 나열한다 함(registry.ts:2467,2476 gameIntros.ts:174) ↔ 앞 8개만 표시(GameKakuro.tsx:578,587) 8항 · a6f0cf5 · agent-B-1216 · R | OK · a6f0cf5 · agent-C-1216 · R |
| polytap | OK · a6f0cf5 · agent-A-1216 · R | 모순: 첫 사이클이 워밍업이라 함(registry.ts:1720 gameIntros.ts:128) ↔ 워밍업은 4사이클(polytap/engine.ts:153-155,225,399-401 GamePolytap.tsx:273-274,432) 1항 · a6f0cf5 · agent-B-1216 · R | 모순: 첫 사이클이 지지 않는 워밍업이라 함(gameIntros.ts:128 registry.ts:1720) ↔ 워밍업은 4박 사이클 4번인 별도 단계이고 다음 사이클부터 실전(polytap/engine.ts:153-156,225,379-381,399 GamePolytap.tsx:432) 6항 · a6f0cf5 · agent-C-1216 · R |
| ricochet | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| sprout-sums | OK · a6f0cf5 · agent-A-1216 · R | 모순: 소개의 six practice gardens가 공개 쪽에서 열리지 않음(gameIntros.ts:224 ↔ sproutsums/play.ts:141-142 GameRenderer.tsx:346) 9항 · a6f0cf5 · agent-B-1216 · R | OK · a6f0cf5 · agent-C-1216 · R |
| interlock | OK · a6f0cf5 · agent-A-1216 · R | 모순: 소개의 풀림 정의가 엔진보다 느슨함(gameIntros.ts:138 ↔ interlock/engine.ts:40-46,141-144) 6항 · a6f0cf5 · agent-B-1216 · R | 모순: 소개의 완성 정의는 호 색이 뒤바뀐 판도 허용하나 엔진은 색마다 정해진 호만 승리(gameIntros.ts:138 ↔ interlock/engine.ts:40-46,141-144 GameInterlock.tsx:467-468) 6항 · a6f0cf5 · agent-C-1216 · R |
| shadowfit | OK · a6f0cf5 · agent-A-1216 · R | 모순: 최소 par 문구가 하한이 아님(registry.ts:3132 gameIntros.ts:238 ↔ shadowfit/engine.ts:220-224,321-327) 1항 · a6f0cf5 · agent-B-1216 · R | OK · a6f0cf5 · agent-C-1216 · R |
| nonogram | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| prospector | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| skew | OK · a6f0cf5 · agent-A-1216 · L | 모순: 화살표와 A D로 기울인다 함(registry.ts:2516 gameIntros.ts:204) ↔ 키는 보드에 포커스가 있을 때만 동작(GameSkew.tsx:190-205,260-264) 4항 · a6f0cf5 · agent-B-1216 · L | 모순: 화살표와 A D로 기울인다 함(registry.ts:2516 gameIntros.ts:204) ↔ 키 처리기가 보드 div에만 있어 Tilt 버튼 뒤엔 안 먹음(GameSkew.tsx:190-205,260-264,330-349) 4항 · a6f0cf5 · agent-C-1216 · L |
| aim-trainer | 모순: 정확도가 속도만큼 중요하고 마구 클릭하면 점수가 무너진다 함(registry.ts:647 gameIntros.ts:50) ↔ 점수는 초당 타깃 수뿐(GameAimTrainer.tsx:139-147 aim/engine.ts:60-64)이고 같은 쪽 FAQ(registry.ts:655)와도 어긋남 8항 · a6f0cf5 · agent-A-1216 · L | 모순: 마구 클릭이 점수를 망친다는 소개(gameIntros.ts:50) ↔ 빗나감을 안 세는 점수식(aim/engine.ts:82-85)과 같은 쪽 FAQ(registry.ts:655), 최고 기록 8.9와 8.8 이중 표시(GameAimTrainer.tsx:207,292 ↔ OverlayScoreSubmit.tsx:23) 1항 · a6f0cf5 · agent-B-1216 · L |  |
| carousel | OK · a6f0cf5 · agent-A-1216 · L | 모순: 종료 안내 New Game to try again이 가리키는 버튼이 그때 Play again(GameCarousel.tsx:278 ↔ 310,464) 9항 · a6f0cf5 · agent-B-1216 · L | OK · a6f0cf5 · agent-C-1216 · L |
| strata | 모순: 틀린 제출마다 150점 감점이라 함(gameIntros.ts:210) ↔ 판 중 점수가 0이고 max(0)로 깎여 효과 없음(strata/engine.ts:262,345,357) 1항 · a6f0cf5 · agent-A-1216 · L | 모순: 틀린 제출 150점 감점이 효과 없음(gameIntros.ts:210 ↔ strata/engine.ts:262,345,357) 1항, FAQ의 연속 플레이 streak는 데일리를 맞혀야만 오름(registry.ts:2925 ↔ GameStrata.tsx:224-227) 5항 · a6f0cf5 · agent-B-1216 · L |  |
| number-memory | OK · a6f0cf5 · agent-A-1216 · L | OK · a6f0cf5 · agent-B-1216 · L |  |
