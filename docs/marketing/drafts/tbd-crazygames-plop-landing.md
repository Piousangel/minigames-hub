# CrazyGames Basic Launch 제출 체크리스트 — Plop Landing (날짜 미정 — 포털 빌드 카드 뒤, 오너 계정)

> **초안·체크리스트다.** 개발자 가입·약관 동의·업로드는 오너가 한다. SDK 통합 코드는 범위 밖이다(별도 카드).
> 날짜: 12-13 오너 결정(카드 #646)으로 12-22에서 미뤘다. 포털 전용 빌드 카드가 끝난 뒤(12-29 Show HN 이후) 빈 날을 잡는다.
> 출처(12-12에 원문 직접 읽음):
> - https://docs.crazygames.com/requirements/intro/
> - /requirements/technical/
> - /requirements/gameplay/
> - /requirements/game-covers/
> - /resources/basic-launch-metrics/
>
> 근거·승인: [브리프](../briefs/2026-12-12-single-link-distribution.md) · [한 장](../briefs/2026-12-12-single-link-approval.md).

## 왜 Plop Landing을 먼저 내나
- 한 손가락으로 바로 시작하고, 판이 세로다. CG 앱의 전체 화면에 맞는다.
- 글이 거의 없고(영어 UI), PEGI 12에 걸릴 것이 없다.
- Fence Garden은 두 번째로 낸다. 하루 한 판 습관형이라 '평균 플레이 10분+' 참고치와 더 멀다.
- 솔직한 기대: Plop도 한 판이 20~60초(봇 시뮬 중앙값 관문, `balance.test.ts`)라 10분+와는 거리가 있다. 그래서 Basic Launch는 수익 없이 실제 플레이어 500명의 지표를 받는 실험으로 본다.

## 단계와 SDK
| | Basic Launch(지금) | Full Launch(선정 뒤) |
|---|---|---|
| SDK | **선택**(없어도 된다) | 필수. GameplayStart 이벤트, 음소거 설정 |
| 수익 | 없음. 외부 광고 금지 | 광고는 SDK로만. 애드블록에서도 동작해야 한다 |
| 첫 화면 | 기본 화면·기능 검수 | 새 사용자를 곧바로 게임 화면에(안 되면 최대 1클릭) |
| 계정 | 외부 로그인 금지 | CG 계정에 진행 연결, CG 이름·아바타, 자동 로그인 |
| 끝 | 공개 7일 이상 + 500플레이 이상. 못 채우면 21일에 자동 종료 | — |

## 빌드 체크 (포털 빌드 카드의 완료 조건으로 넘긴다)
- [ ] 초기 다운로드 50MB 이하(모바일 홈 노출은 20MB 이하), 전체 250MB 이하, 파일 1,500개 이하, 상대 경로만
- [ ] 게임 화면까지 20초 이하. 참고치는 로드 10초 미만, 빌드 20MB 미만이다
- [ ] Chrome·Edge에서 정상, Safari에서도 정상(아니면 Safari에서 꺼진다), 4GB RAM 크롬북에서 부드럽게
- [ ] 데스크톱 가로 화면에서 플레이 가능(세로 판에 양옆 배경 허용), CG 앱 전체 화면에서 정상
- [ ] 영어 UI, PEGI 12
- [ ] 외부 광고 0, 외부 로그인 0
- [ ] 다른 게임·플랫폼 교차 홍보 0. 사이트 머리, Play next, 공유 버튼을 뺀다
- [ ] 개발자 사이트 링크는 게임 메뉴에만 둘 수 있고, **플레이 가능한 웹 버전으로 바로 가면 안 된다**
  - 우리 게임 페이지 링크는 금지다. 넣지 않는 것이 안전하다.
  - 그래서 우리 사이트로 가는 태그 링크도 없다.
- [ ] SDK 이벤트 밖 개인 데이터 수집 0. 분석 비콘, 리더보드 이름, 댓글을 뺀다
  - 그러면 개인정보 고지가 필요 없다. 저장은 localStorage만 쓴다.
- [ ] 사이트락을 쓰면 CG 도메인을 전부 허용한다

## 제출 자료
- [ ] 제목 `Plop Landing`, 설명·조작법(영어, 아래)
- [ ] 커버 3장(필수)
  - 가로 16:9 1920×1080, 세로 2:3 800×1200, 정사각 800×800.
  - 글자는 게임 이름만 쓴다('New'·'Play now' 금지).
  - 아이콘·스토어 로고·테두리·흐림 0. 권리가 있는 그림만 쓴다(우리 캡처, 말랑 아트).
- [ ] 미리보기 영상(필수)
  - 가로 16:9 1080p와 세로 2:3 1080p 두 개. 15~20초(넘으면 20초에서 자른다), 50MB 이하, 소리 없음.
  - 빨리 감기·검은 화면·로고 전환·위아래 검은 띠·마우스 커서·홍보 문구·앱/SNS 아이콘 0.
  - 첫 프레임은 정지 커버다.
  - #646의 9:16 클립은 비율이 달라 쓸 수 없다. 포털 빌드에서 같은 녹화 방식으로 다시 찍는다.

## 스토어 문구 (영어)
- Short description:
```
Hold to charge, let go to jump. Read the wind, land on the flower, and hop on before the island sinks.
```
- Description:
```
Plop Landing is a one-button jumping game. Press and hold to squash Mallang the jelly, then release to spring across a sunset sea of clouds. The ring is your distance: half full goes about half as far. Land close to the flower for a Perfect and build your combo.

From the fifth island the wind starts to blow (the flag on the next island shows which way), and islands begin to sink if you wait. Star islands let you skip ahead in one big jump for bonus points. Play the Daily for the same islands as everyone, or Practice for new islands every run.
```
- Controls:
```
Hold and release: left mouse button, touch, or Space. Cancel a jump: drag up before releasing.
```
- About(제작기 한 줄):
```
I tuned the wind with a bot that plays a thousand runs per skill level. A build only ships if strong-wind jumps fail at most 1.4 times as often as light-wind ones, so the wind stays readable instead of random.
```

## Basic Launch 참고치 (성공한 게임 기준이다. 합격선이 아니다)
| 평균 플레이 시간 | D1 리텐션 | 전환 | 로드 | 빌드 | 카테고리 CTR |
|---|---|---|---|---|---|
| 10분+ | 10~15% | 80%+ | 10초 미만 | 20MB 미만 | Basic Launch 같은 카테고리 상위 20% |
- 성과는 CG 개발자 대시보드에서 매일 본다. 값은 posted.json `crazygames` 줄의 note에 적는다.

## 예상 질문·답 (CG 검수·플레이어)
1. **검수: "Does it land in gameplay?"** — Basic에서는 필수가 아니다. 그래도 빌드는 첫 화면이 바로 판이다(첫 방문은 Practice, 안내 말풍선 하나).
2. **검수: "Portrait game on desktop?"** — 세로 판에 양옆 배경을 둔다. 규칙상 세로 게임도 받는다(검은 띠·배경 허용).
3. **검수: "External links, ads, data?"** — 셋 다 0이다. 위 빌드 체크를 그대로 근거로 낸다.
4. **플레이어: "How do I cancel a jump?"**
   ```
   Drag up before you let go and the jump is cancelled. Releasing with an almost empty ring doesn't jump either.
   ```
5. **플레이어: "Is the Daily the same for everyone?"**
   ```
   Yes, the islands are picked from the UTC date, so everyone gets the same run that day.
   ```

## 오너 확인
- 개발자 계정과 약관. 비독점 여부는 요건 페이지에 없으니 제출 화면 약관에서 확인한다. 수익 배분은 Full Launch부터다.
- 백링크 기대는 0이다. 개발자 프로필에 웹사이트 칸이 있는지는 계정 화면에서 본다.
