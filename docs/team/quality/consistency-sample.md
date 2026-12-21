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
- 재판정(2026-12-22, main bfec433 — #533 최종 재판정 회차 + PR #873 yahtzee, D-1209-02 · D-1210-01 ④ · D-1210-08): **에이전트 판정(사람 기준 체크리스트 10항)**. PR #872에서 본문 모순을 교정한 기존 표본 3쪽(`bearing` · `sprout-sums` · `fizzbeat`)과 PR #873 리마스터 요청 `yahtzee` 1쪽(총 4쪽)을 새 SHA(`bfec433`)로 1~10항 전체 독립 판정했다. 나머지 표본 17쪽 칸은 기존 SHA(`a6f0cf5` · `9442e7e` · `f464fee`) 그대로다(편집 본문·UI 변경 없음). 판정자 `agent-A-1222` · `agent-B-1222` · 불일치 1쪽 제3 판정자 `agent-C-1222`는 서로 독립한 새 에이전트이고 작성자·추출자가 아니다(저장소 밖 격리 사본만 열람). 신규 판정 능력 검사(저장소 밖 오답 5쪽 = 심은 모순 3쪽 `minesweeper` 1·7항 · `hangman` 5·6항 · `rock-paper-scissors` 4항 + 정상 대조 2쪽 `number-memory` · `pyramid`, 이전 회차 5쪽 및 대상 4쪽과 중복 0): A 3/3 · B 3/3 · C 3/3, 오탐 0(3인 전원 유효). A·B 일치 3/4(`sprout-sums` OK · `fizzbeat` OK · `yahtzee` OK), 불일치 1쪽 `bearing`(A OK · B 9항 dimmed region 모순)은 C=OK로 최종 **OK(2:1 확정)**.
  - 본 판정 4쪽 결과: `sprout-sums` OK · `fizzbeat` OK · `bearing` OK(A OK · B 모순 · C OK, 528단어로 `bfec433` 하위 10 6위 유지) · `yahtzee` OK(PR #873 `D-1210-01 ④` 통과).
  - **표본 활성 20쪽 합계: R 15 = OK 15 · 모순 0, L 5 = OK 5 · 모순 0 → R4 표본 20/20 OK · 모순 0 · stale 0 달성**(`lOutside` 1쪽 `aim-trainer` OK 유지; 이 PR은 판정 기록 및 테스트 기대값 갱신 전용, 게임 코드·본문 변경 0).
  - `bfec433` 빌드 check:thin 하위 10 = carousel 502 · bankshot 512 · skew 516 · number-memory 518 · strata 523 · bearing 528 · loopgrid 528 · kakuro 530 · pong 536 · grasp 537.
- 이전 판정(2026-12-21, main f464fee — #533 재판정 회차 + PR #868 connect-four, D-1209-02 · D-1210-01 ④ · D-1210-08): **에이전트 판정(사람 기준 체크리스트 10항)**. 12-17 판정 뒤 본문이 바뀐 2쪽(#745 `aim-trainer` · #746 `number-memory`), `L ≥ 5` 보충 1순위 `bearing`(509단어), PR #868 리마스터 요청 `connect-four` 4쪽은 1~10항 전체를, 본문은 그대로이고 UI 코드만 바뀐 기존 표본 4쪽(`fizzbeat` · `reversi` · `sprout-sums` · `strata`)은 D-1210-08 ③에 따라 9항을 새 SHA(`f464fee`)로 독립 판정했다. 나머지 표본 칸은 기존 SHA(`a6f0cf5` · `9442e7e`) 그대로다. 판정자 `agent-A-1221` · `agent-B-1221`은 서로 독립한 새 에이전트이고 작성자·추출자가 아니다(저장소 밖 격리 사본만 열람). 판정 능력 검사(저장소 밖 오답 5쪽 = 심은 모순 3쪽 `2048` 1·7항 · `sudoku` 5항 · `mancala` 6항 + 정상 대조 2쪽 `dominoes` · `stakehouse`): A 3/3 · B 3/3, 오탐 0(유효). A·B 일치율 **100%**(13/13 전부 일치, 제3 판정자 C 불필요).
  - 본 판정 4쪽 결과: `connect-four` OK(PR #868 `D-1210-01 ④` 통과) · `number-memory` OK · `aim-trainer` OK(모순 해소, 579단어로 `f464fee` 하위 10 밖이라 `lOutside`) · `bearing` **모순**(1·8항 대각선 정보량 우위 서술 + 5항 연속 플레이 스트릭).
  - 9항 전용 재확인 4쪽 결과: `reversi` OK · `strata` OK(기존 `9442e7e` 전체 OK 유지) · `fizzbeat` **모순**(숫자 위 칩 위치) · `sprout-sums` **모순**(공개 페이지 연습 화단 6개 미제공).
  - 표본 활성 20쪽 합계: R 15 = OK 13 · 모순 2(`fizzbeat` · `sprout-sums`), L 5 = OK 4 · 모순 1(`bearing`), `lOutside` 1(`aim-trainer` OK). 신규 발견 모순 3건(`bearing` · `fizzbeat` · `sprout-sums`)은 후속 S-PR로 수정 뒤 재판정한다(이 PR은 판정 기록 전용, 코드·본문 변경 0).
  - `f464fee` 빌드 check:thin 하위 10 = carousel 502 · bearing 509 · bankshot 512 · skew 516 · number-memory 518 · strata 523 · loopgrid 528 · kakuro 530 · pong 536 · grasp 537.
- 이전 판정(2026-12-17, main 9442e7e — #533 재판정 회차, D-1209-05 ⑧ · D-1210-08): **에이전트 판정(사람 기준 체크리스트 10항)**. 12-16 판정 뒤 편집 본문이 바뀐 7쪽(#706 · #718 · #727 — reversi · stakehouse · polytap · interlock · skew · aim-trainer · strata)만 새 SHA로 다시 판정했다. 나머지 13쪽 칸은 a6f0cf5 그대로다(본문 변경 없음). 판정자 agent-A-1217 · agent-B-1217 · agent-C-1217은 서로 독립한 새 에이전트이고 작성자·추출자가 아니다. 판정 능력 검사(저장소 밖 사본에 새로 심은 모순 3쪽 + 정상 대조 2쪽): A 3/3 · B 3/3 · C 3/3, 오탐 0(기록 #533). A·B 일치 6/7, 불일치 aim-trainer는 C가 판정. 결과 OK 6 · 모순 1(aim-trainer).
  - 표본 20쪽 합계: R 15 = OK 15 · 모순 0, L 5 = OK 4 · 모순 1(aim-trainer).
  - aim-trainer는 #706에서 본문이 늘어 9442e7e 빌드 check:thin 하위 10 밖이다(565단어, 10위 grasp 537). 그래서 check:ready는 이 쪽을 L로 세지 않는다(lOutside) → L 4/≥5. 9442e7e 하위 10 = carousel 502 · number-memory 506 · bearing 509 · bankshot 512 · skew 516 · strata 523 · loopgrid 528 · kakuro 530 · pong 536 · grasp 537.
- 이전 판정(2026-12-16, main a6f0cf5 — #533 12-14분, 바뀐 7쪽 칸은 git 이력과 #533에 있다): **에이전트 판정(사람 기준 체크리스트 10항)**. R 15쪽 전부(12-09 판정 뒤 본문이 바뀐 5쪽 포함)와 L 5쪽을 새 SHA로 다시 판정했다. 판정자 agent-A-1216 · agent-B-1216 · agent-C-1216은 서로 독립한 새 에이전트이고 작성자·추출자가 아니다. 판정 능력 검사(저장소 밖 사본에 새로 심은 모순 3쪽 + 정상 대조 2쪽): A 3/3 · B 3/3 · C 3/3, 정상 대조 오탐 0(기록 #533). A·B 일치 11/20, 불일치 9쪽은 C가 판정. 결과 OK 13 · 모순 7(reversi · stakehouse · polytap · interlock · skew · aim-trainer · strata) — 고친 뒤 그 쪽만 재판정.
- 이전 판정(2026-12-09, main 48f6b5c, agent-A · agent-B · agent-C): R 15쪽 OK 13 · 모순 2(lights-out #536, nonogram #537 — #540으로 고침). 칸은 git 이력과 #533에 있다.

## 리마스터 표본 외 R4 재판정 (D-1210-01 ④)

- **connect-four** (`PR #868`, main `f464fee`): **OK** — 체크리스트 1~10항 전체(`agent-A-1221` OK · `agent-B-1221` OK, 일치 100%, 모순 0). 기존 12-09 무작위 15쪽(R) 표본 외 리마스터 대상이라 아래 R/L 집계 표에는 합산하지 않고 여기에 고정 기록한다.
- **yahtzee** (`PR #873`, main `bfec433`): **OK** — 체크리스트 1~10항 전체(`agent-A-1222` OK · `agent-B-1222` OK, 일치 100%, 모순 0). Yacht Dice 정원 리마스터(`#480`)의 `D-1210-01 ④` 표본 외 재판정 대상이라 아래 R/L 집계 표에는 합산하지 않고 여기에 고정 기록한다.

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
| fizzbeat | OK · bfec433 · agent-A-1222 · R | OK · bfec433 · agent-B-1222 · R |  |
| reversi | OK · 9442e7e · agent-A-1217 · R | OK · 9442e7e · agent-B-1217 · R |  |
| pyramid | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| stakehouse | OK · 9442e7e · agent-A-1217 · R | OK · 9442e7e · agent-B-1217 · R |  |
| dominoes | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| kakuro | OK · a6f0cf5 · agent-A-1216 · R | 모순: Combos 도우미가 조합을 나열한다 함(registry.ts:2467,2476 gameIntros.ts:174) ↔ 앞 8개만 표시(GameKakuro.tsx:578,587) 8항 · a6f0cf5 · agent-B-1216 · R | OK · a6f0cf5 · agent-C-1216 · R |
| polytap | OK · 9442e7e · agent-A-1217 · R | OK · 9442e7e · agent-B-1217 · R |  |
| ricochet | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| sprout-sums | OK · bfec433 · agent-A-1222 · R | OK · bfec433 · agent-B-1222 · R |  |
| interlock | OK · 9442e7e · agent-A-1217 · R | OK · 9442e7e · agent-B-1217 · R |  |
| shadowfit | OK · a6f0cf5 · agent-A-1216 · R | 모순: 최소 par 문구가 하한이 아님(registry.ts:3132 gameIntros.ts:238 ↔ shadowfit/engine.ts:220-224,321-327) 1항 · a6f0cf5 · agent-B-1216 · R | OK · a6f0cf5 · agent-C-1216 · R |
| nonogram | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| prospector | OK · a6f0cf5 · agent-A-1216 · R | OK · a6f0cf5 · agent-B-1216 · R |  |
| skew | OK · 9442e7e · agent-A-1217 · L | OK · 9442e7e · agent-B-1217 · L |  |
| aim-trainer | OK · f464fee · agent-A-1221 · L | OK · f464fee · agent-B-1221 · L |  |
| carousel | OK · a6f0cf5 · agent-A-1216 · L | 모순: 종료 안내 New Game to try again이 가리키는 버튼이 그때 Play again(GameCarousel.tsx:278 ↔ 310,464) 9항 · a6f0cf5 · agent-B-1216 · L | OK · a6f0cf5 · agent-C-1216 · L |
| strata | OK · 9442e7e · agent-A-1217 · L | OK · 9442e7e · agent-B-1217 · L |  |
| number-memory | OK · f464fee · agent-A-1221 · L | OK · f464fee · agent-B-1221 · L |  |
| bearing | OK · bfec433 · agent-A-1222 · L | 모순: Strategy가 dimmed region을 남은 영역으로 서술(registry.ts:2892 ↔ GameBearing.tsx:96-98,365-375,392 배제 영역 outsideRegion을 어둡게 처리, gameIntros.ts:178과 상충) 9항 · bfec433 · agent-B-1222 · L | OK · bfec433 · agent-C-1222 · L |
