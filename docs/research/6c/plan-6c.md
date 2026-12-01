# 6c 계획 — 거리·컬러 센서와 웹캠이 공을 본다

6단계(경기 요소)의 셋째 하위 단계다. 6a 공 물리, 6b HIVE 넘어감·CELL·FLOWER는 끝났고, 6d(점수·규칙 알림·사람 선수 NECTAR·AUTO→TELEOP 이어 가기)는 사용자가 "다음"이라고 할 때 시작한다. 엔지니어링 명세는 `spec-6c.md`(영어)이고 둘이 어긋나면 이 문서가 이긴다.

## 사용자 결정 (2026-11-20, 병합 지시 2026-12-01)

| 질문                    | 결정                                                                                                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 광선·가림에 무엇을 넣나 | **공만.** FLOWER는 봉투 상자 그대로, HIVE·CELL 트레이·관·피벗 부품은 넣지 않는다. 골든 1~10은 바이트 그대로이고 열한째만 새로 만든다                                       |
| 웹캠이 공을 본다는 것   | **AprilTag 가림만.** ColorBlob·PredominantColor·Limelight 검출기는 이번 범위 밖(지금처럼 unsupported, Console 문구만 "시뮬레이터에는 영상이 없다"로 고침). 프로토콜 4 유지 |
| 인스펙터·기즈모         | 시작 배치(GARDEN·FLOWER·CELL)와 팀 Preload Slot 공을 모두 넣고, **자동 프리로드도 센서에 보인다**. 세계 설명·프로젝트 버전 변경 없음                                       |
| 진행 순서               | 6b(PR #30, 스쿼시 병합 `a7b417b`) 병합 뒤 6c 코드 시작. 6c도 병합은 사용자가 말할 때만                                                                                     |

## 내가 정한 기본 정책 (이의 없음)

센서 원점이 공 안이면 "접촉"(심 0.3·r 안쪽만, 더 깊으면 무시), 필드 밖 공은 안 보임, 잠든 공은 보임, 컬러 센서 축이 빗나가면 배경값(4c 규칙 유지), 발자국 절벽(간격 0.94·r)·작은 구 위 ToF 모델·빠른 공(≳6 m/s) 틱 사이 놓침은 한계로 문서화, 실행 중 기즈모는 정적 필드 원뿔 유지, 공 반사율은 `[가정]` 그대로(측정값을 받으면 교체). 세부 규칙은 `spec-6c.md` §1·§2.1.

## 모르는 것 (추측하지 않는다)

POLLEN·NECTAR의 가시·근적외 반사율, 구멍 26개와 광택의 광학 효과, 실제 VL53L0X가 지름 7~9 cm 구를 보고하는 방식에는 출처가 없다. 그래서 6c의 절대 읽기 값은 `[가정]`이고, 믿을 수 있는 것은 색조 순서(POLLEN ≈49°, 빨강 NECTAR ≈3°, 파랑 NECTAR ≈223°, 타일 채도 0)와 거리 기하(정면 평면 공 기준 5/10/20 cm → 51/102/206 mm)뿐이다. REV Color Sensor V3로 실제 공을 재면(`docs/assumptions.md` 6a 표의 측정 방법) 값을 교체한다.

## 버전·해시

`WORLD_SPEC_VERSION` 8, `PROJECT_VERSION` 14, 사이드카 프로토콜 4, `MESH_CACHE_TAG` `model-v5` 모두 그대로. 기준 해시 1~10 그대로(차분 시험이 확인), 열한째(`ballSensors()`: 6a `gardenIntake` + 앞 거리 센서·인테이크 컬러 센서·웹캠)만 새로 잰다. 구 계산은 사칙연산과 `sqrt`만 쓰므로 Node·Electron을 올릴 때 다시 볼 해시가 늘지 않는다.

## 구현 순서

1. **계약 커밋**(이 문서 + 타입·시그니처·빈 구현): `RayCaster`, `SurfaceRef 'ball'`, `BallRays`, `withBalls`/`ballBlocks`(통과·false), `wallNormal`, `FieldSensors.read`·`FieldCameras.read`·`FieldVision.observe`의 선택 인자, `surfaceKey`·라벨 case, ko/en 라벨 키.
2. **병렬 구현**(worktree 둘, 파일 소유권 분리): A = `src/shared/sim/**`(구 프리미티브, `blocked`·거울 가림, `ElementWorld.rayLayer()`, 세계 연결, 단위 시험, 열한째 골든, 성능), B = `src/renderer/**`(`ballLayerFor`, 인스펙터 줄, 기즈모, INIT 자기 가림·경고, 라벨·힌트·Console 문구, 시험).
3. **통합**: 첫 틱 통합 시험(렌더러 빌더 → JSON → `parseWorldSpec` → `PhysicsWorld`), 열한째 골든과 인스펙터 값 일치.
4. **적대적 리뷰**: 바이트 동일성(골든 1~10, 공 없는 세계), 정책 규칙(원점 안 공·동률·필드 밖), API 오용, i18n 키.
5. **실제 앱 E2E**(빌드한 Electron, xvfb): 설정을 바꿀 때 인스펙터 줄 반응, 앞 거리 센서가 GARDEN 공까지 거리를 장치 탭에 보임, 자동 프리로드가 t=0에 보임, STOP·INIT 반복에 콘솔 오류 없음.
6. **문서·전체 검사·PR**: `CLAUDE.md` 6c 절·현재 상태·한계 문장, `docs/assumptions.md` 6c 표, `docs/reference/ball-rays-6c.md`와 관련 문서, typecheck·lint·prettier·전체 시험, 한국어 PR 하나. 병합은 사용자가 말할 때만.

## 위험과 대응

- 거울 가림 누락: 공이 `panelMirrors`를 막지 못하면 20 cm에서 +80 mm 오차(조사로 확인). 합성 캐스터가 후보를 걸러 내고 시험으로 못 박는다.
- 시작 공 34개 중 22개는 FLOWER·CELL 안에 있다. FLOWER 안 16개는 상자에 가려 보이지 않고 CELL 안 6개는 트레이 벽을 통해 보이는 것을 한계로 문서화한다(트레이·케이지를 광선에 넣는 것은 이번 범위 밖).
- 자동 프리로드(앞 센서 기준 약 3.6 cm 앞의 POLLEN 4개)가 t=0에 앞 거리 센서에 보인다. 놀람을 줄이려고 INIT Console 알림(`worldSensorSeesBall`·`worldCameraSeesBall`)을 둔다.
- 인스펙터 값과 첫 틱 입력이 어긋나는 것을 막으려고 렌더러는 공 위치를 시뮬레이터와 같은 `elementSpawns`로 만든다(섀시 자리는 비트 단위, 관절 자리는 1 mm 안).
