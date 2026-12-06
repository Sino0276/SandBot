import type { TFunction } from 'i18next'
import type { GradleDiagnostic } from '../../../shared/gradle'
import {
  coordinateOf,
  SLOTHBOARD_GROUP,
  type LibraryEntry,
  type LibraryReason
} from '../../../shared/libraries'
import type { FinishReason, SimErrorKind } from '../../../shared/sidecarProtocol'
import type {
  Alliance,
  MatchPenalty,
  MatchPhase,
  MatchRule,
  MatchScore
} from '../../../shared/sim/match/types'
import type { FieldOverlap } from '../../../shared/sim/seasons/fieldGeometry'
import type { SeasonId } from '../../../shared/sim/seasons/fieldSpec'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import { overlapTargetLabel } from '../field/fieldLabels'
import type {
  DiagnosticHint,
  ListRegisteredFailureCode,
  PlayDiagnostic,
  PlayLinkWarning,
  PlayStackFrame
} from '../../../shared/play'
import type { NoticeKey } from '../editor/noticeStore'
import type { Messages } from '../i18n/locales/ko'
import type { ConsoleLevel } from './playSettings'

// Console(Unity Console) 항목. 스토어에는 번역하지 않은 값만 두고, 글자는 그릴 때 번역한다(언어를 바꾸면 따라 바뀜).
// 팀 코드·javac·사이드카의 영어 문장은 그대로 두고 kind로 번역한 머리말만 붙인다.

export type { ConsoleLevel }

// 항목 수 한도. 넘치면 오래된 것부터 버린다.
export const CONSOLE_LIMIT = 2000

export type ConsoleFinishReason = FinishReason | 'killed' | 'crashed'

// 실행 흐름이 남기는 안내(console.notices.*). 시뮬레이터 안내(simNotice)는 console.notices.sim.<code>(문구가 params로
// 나뉘는 code는 console.notices.sim.<code>.<갈래>, 예: visionSolverSubstituted.sqpnp), 라이브러리 의존성 보고는
// console.notices.library.<이유>다.
type NoticeMessages = Messages['console']['notices']
type SimNoticeMessages = NoticeMessages['sim']
// 글자인 키는 그대로, 묶음인 키는 한 단계 아래 키까지
type SimNoticeLeaf = {
  [K in keyof SimNoticeMessages & string]: SimNoticeMessages[K] extends string
    ? K
    : `${K}.${keyof SimNoticeMessages[K] & string}`
}[keyof SimNoticeMessages & string]
export type ConsoleNoticeKey =
  | Exclude<keyof NoticeMessages, 'sim' | 'library'>
  | `sim.${SimNoticeLeaf}`
  | `library.${keyof NoticeMessages['library'] & string}`

export type ConsoleBody =
  | { type: 'log'; stream: 'out' | 'err' | 'robotLog'; text: string }
  | {
      type: 'error'
      kind: SimErrorKind
      message: string
      exception: string | null
      stack: PlayStackFrame[]
      thread: string
    }
  | { type: 'diagnostic'; diagnostic: PlayDiagnostic }
  | { type: 'compiled'; ok: boolean; millis: number; errors: number; warnings: number }
  // 실행 시작(INIT). config는 구성 XML 경로(없으면 null: 장치 없는 hardwareMap)
  | { type: 'run'; name: string; config: string | null }
  | { type: 'finished'; reason: ConsoleFinishReason; detail: string }
  | { type: 'notice'; key: ConsoleNoticeKey; params: Record<string, string | number> }
  // playInit이 실패했다(알림과 같은 문장, notice.play*)
  | { type: 'initFailed'; notice: NoticeKey; detail: string }
  // 등록기 OpMode 목록을 읽지 못했다(이유는 play.list.registeredFailure.<code>)
  | {
      type: 'registeredFailed'
      code: ListRegisteredFailureCode
      detail: string
    }
  // 의존성 보고의 좌표 하나(불러오지 않음·받지 못함, 처음 받은 해시 기록)
  | { type: 'library'; library: LibraryEntry }
  // 팀 Gradle 파일을 읽다 풀지 못한 것
  | { type: 'gradle'; diagnostic: GradleDiagnostic }
  // 라이브러리 하나의 링크 검사 경고(라이브러리별로 묶음)
  | { type: 'linkWarnings'; library: string; warnings: PlayLinkWarning[] }
  // Road Runner 튜닝 OpMode가 결과 JSON을 모의 저장소에 썼다(simNotice rrTuningSaved). path는 모의 저장소 기준 경로,
  // file은 메인이 더한 절대 경로(모르면 null). 더블클릭·Enter로 파일 관리자에서 보인다.
  | { type: 'rrTuning'; path: string; file: string | null }
  // 몸체 충돌 짝이 실행 중 1 mm 넘게 파고들었다(simNotice collisionOverlap, 5). body는 몸체 이름(run.colliders에서, 없으면 '' →
  // collider.self.chassis), target은 푼 대상(벽·구조물은 그 시즌의 이름, 몸체는 이름, 풀지 못하면 원래 글자), season은 실행의
  // 시즌(대상 이름을 그릴 때 번역한다)
  | {
      type: 'collisionOverlap'
      body: string
      target:
        | FieldOverlap
        | { kind: 'floor' }
        | { kind: 'body'; name: string }
        | { kind: 'raw'; text: string }
      season: SeasonId
    }
  // 경기 관측기(6d-1, spec-6d1 §3)의 사건. 점수는 모두 예상이다(공식 판정은 사람이 한다, CM 10.5). 단계 알림은 Console에
  // 남기지 않는다(툴바 배지가 보인다). hive·credit은 그 얼라이언스, 글자는 그릴 때 번역한다.
  // HIVE가 넘어감: hive는 그 HIVE의 색(= 점수를 받는 얼라이언스 [가정]), points는 그때 구간의 TIP 점수
  | { type: 'matchTip'; hive: Alliance; phase: MatchPhase; points: number }
  // 점수가 붙는 페널티(6d-1은 G410만): structure는 FLOWER 구조물(시즌에 없는 순번은 원래 글자), nectarColor는 들어간 NECTAR의
  // 색(사건 params.color, 없거나 모르는 값이면 null이고 색 없이 "NECTAR"로 쓴다. 공 번호는 화면 어디에도 없다)
  | {
      type: 'matchFoul'
      rule: MatchRule
      penalty: MatchPenalty
      credit: Alliance
      points: number
      structure: { kind: 'structure'; index: number } | { kind: 'raw'; text: string }
      nectarColor: Alliance | null
      season: SeasonId
    }
  // 점수 없는 규칙 알림(G407 CONTROL 근사): count는 로봇에 닿은 공 수 글자
  | { type: 'matchRule'; rule: MatchRule; level: 'info' | 'warning'; count: string }
  // 실행의 마지막 평가(정지 대기 뒤) 점수. alliance는 시뮬레이션한 로봇의 얼라이언스(모르면 null)
  | { type: 'matchFinal'; score: MatchScore; alliance: Alliance | null }

export type ConsoleEntry = ConsoleBody & {
  id: number
  level: ConsoleLevel
  // 가상 시간(실행 전 안내는 null)
  tNanos: number | null
  // 실행의 프로젝트 루트(진단·오류의 경로는 이 프로젝트의 TeamCode 기준이다). 없으면 프로젝트와 관계없는 항목.
  root?: string
}

const ERROR_FINISH: ReadonlySet<ConsoleFinishReason> = new Set([
  'exception',
  'compileFailed',
  'loadFailed',
  'stuck',
  'crashed'
])

// 의존성 보고 좌표 하나의 수준: 불러오지 않았거나 받지 못한 것과 처음 받은 해시를 기록하지 못한 것은 경고, 나머지(쓰는 것,
// SandBot 구현으로 실행하는 FTC Dashboard, SDK가 주는 것)는 정보(libraryConsole의 줄도 이것을 쓴다)
export function libraryLevel(library: LibraryEntry): ConsoleLevel {
  if (library.status === 'unsupported' || library.status === 'failed') return 'warning'
  return library.integrity === 'firstUseUnrecorded' ? 'warning' : 'info'
}

// 항목의 수준(아이콘과 개수 토글). System.err는 Android logcat처럼 경고로 본다.
export function consoleLevel(
  body: ConsoleBody,
  noticeLevel: ConsoleLevel = 'warning'
): ConsoleLevel {
  switch (body.type) {
    case 'log':
      return body.stream === 'err' ? 'warning' : 'info'
    case 'error':
      // stall은 짐작(무한 루프일 수 있음)이고 OpMode는 계속 돈다
      return body.kind === 'stall' ? 'warning' : 'error'
    case 'diagnostic':
      return body.diagnostic.kind === 'error'
        ? 'error'
        : body.diagnostic.kind === 'warning'
          ? 'warning'
          : 'info'
    case 'compiled':
      return body.ok ? 'info' : 'error'
    case 'run':
    case 'rrTuning':
      return 'info'
    case 'finished':
      return ERROR_FINISH.has(body.reason) ? 'error' : body.reason === 'killed' ? 'warning' : 'info'
    case 'notice':
    case 'initFailed':
    case 'registeredFailed':
      return noticeLevel
    case 'library':
      return libraryLevel(body.library)
    case 'gradle':
    case 'linkWarnings':
    case 'collisionOverlap':
    case 'matchFoul':
      return 'warning'
    case 'matchTip':
    case 'matchFinal':
      return 'info'
    case 'matchRule':
      return body.level
  }
}

// 새 항목을 뒤에 붙이고 한도를 넘으면 앞을 버린다(붙일 것이 없으면 같은 배열)
export function appendConsole(
  entries: readonly ConsoleEntry[],
  added: readonly ConsoleEntry[],
  limit: number = CONSOLE_LIMIT
): readonly ConsoleEntry[] {
  if (added.length === 0) return entries
  const next = entries.concat(added)
  return next.length > limit ? next.slice(next.length - limit) : next
}

export type ConsoleCounts = Record<ConsoleLevel, number>

export function consoleCounts(entries: readonly ConsoleEntry[]): ConsoleCounts {
  const counts: ConsoleCounts = { info: 0, warning: 0, error: 0 }
  for (const entry of entries) counts[entry.level]++
  return counts
}

// Unity처럼 999를 넘으면 999+
export function formatCount(count: number): string {
  return count > 999 ? '999+' : String(count)
}

// Java 스택 줄 모양: at org.foo.Lift.run(Lift.java:42)
export function frameText(frame: PlayStackFrame): string {
  const where = frame.file
    ? frame.line > 0
      ? `${frame.file}:${frame.line}`
      : frame.file
    : 'Unknown Source'
  return `at ${frame.className}.${frame.method}(${where})`
}

// javac·Unity처럼 file(line,column): message. 파일이 없는 진단(file '')은 위치가 없다.
export function diagnosticLocation(diagnostic: PlayDiagnostic): string {
  if (diagnostic.file === '' || diagnostic.line <= 0) return diagnostic.file
  return diagnostic.column > 0
    ? `${diagnostic.file}(${diagnostic.line},${diagnostic.column})`
    : `${diagnostic.file}(${diagnostic.line})`
}

// 목록 한 줄에 보이는 글자 수 한도. 팀 코드가 아주 긴 줄(로그는 64 KB까지 온다)을 찍어도 행마다 그 글자 전체를
// 배치하지 않게 자른다(전체는 고른 항목 아래와 검색에 그대로 있다).
export const SUMMARY_MAX_CHARS = 500

// 목록 한 줄에 보이는 요약(여러 줄 글자는 첫 줄, 길면 자름)
export function entrySummary(entry: ConsoleEntry, t: TFunction): string {
  const line = firstLine(entryHeadline(entry, t))
  return line.length > SUMMARY_MAX_CHARS ? `${line.slice(0, SUMMARY_MAX_CHARS)}…` : line
}

function firstLine(text: string): string {
  const end = text.search(/\r?\n/)
  return end < 0 ? text : text.slice(0, end)
}

// 항목의 머리 문장(번역한 머리말 + 원문). 본문만 있으면 된다(경기 탭의 사건 목록이 같은 글자를 쓴다)
export function entryHeadline(entry: ConsoleBody, t: TFunction): string {
  switch (entry.type) {
    case 'log':
      return entry.text
    case 'error':
      return `${t(`play.errorKind.${entry.kind}`)}: ${entry.message}`
    case 'diagnostic': {
      const { diagnostic } = entry
      const location = diagnosticLocation(diagnostic)
      const message = `${t(`console.diagnosticKind.${diagnostic.kind}`)}: ${diagnostic.message}`
      return location ? `${location}: ${message}` : message
    }
    case 'compiled':
      return entry.ok
        ? entry.warnings > 0
          ? t('console.compiledWithWarnings', { millis: entry.millis, count: entry.warnings })
          : t('console.compiled', { millis: entry.millis })
        : t('console.compileFailed', { millis: entry.millis, count: entry.errors })
    case 'run':
      return entry.config === null
        ? t('console.runStartedNoConfig', { name: entry.name })
        : t('console.runStarted', { name: entry.name, config: entry.config })
    case 'finished':
      return t('console.finished', { reason: t(`play.finishReason.${entry.reason}`) })
    case 'notice':
      return t(`console.notices.${entry.key}`, entry.params)
    case 'initFailed':
      return t(`notice.${entry.notice}`, { detail: entry.detail })
    case 'registeredFailed':
      return t('console.notices.registeredFailed', {
        reason: t(`play.list.registeredFailure.${entry.code}`),
        detail: entry.detail
      })
    case 'library': {
      const { library } = entry
      const location = library.declaredAt
        ? `${library.declaredAt.file}:${library.declaredAt.line}: `
        : ''
      return `${location}${libraryText(library, t)}`
    }
    case 'gradle': {
      const { diagnostic } = entry
      const text = t(`console.gradle.${diagnostic.code}`)
      const detail = diagnostic.detail ? ` (${diagnostic.detail})` : ''
      return `${diagnostic.at.file}:${diagnostic.at.line}: ${text}${detail}`
    }
    case 'linkWarnings':
      return t('console.notices.library.links', {
        library: entry.library,
        count: entry.warnings.length
      })
    case 'rrTuning':
      return t('console.notices.sim.rrTuningSaved', { file: entry.file ?? entry.path })
    case 'collisionOverlap':
      return t('console.notices.sim.collisionOverlap', {
        body: entry.body || t('collider.self.chassis'),
        target: collisionTargetText(entry, t)
      })
    case 'matchTip':
      return t('console.match.tip', {
        hive: allianceHiveText(entry.hive, t),
        phase: t(`match.phase.${entry.phase}`),
        alliance: allianceText(entry.hive, t),
        points: entry.points
      })
    case 'matchFoul':
      return t(entry.rule === 'G410' ? 'console.match.foul.G410' : 'console.match.foul.other', {
        rule: entry.rule,
        penalty: t(`match.penalty.${entry.penalty}`),
        structure: foulStructureText(entry, t),
        nectar: foulNectarText(entry, t),
        credit: allianceText(entry.credit, t),
        points: entry.points
      })
    case 'matchRule':
      return t(entry.rule === 'G407' ? 'console.match.rule.G407' : 'console.match.rule.other', {
        rule: entry.rule,
        count: entry.count
      })
    case 'matchFinal': {
      const params = {
        red: entry.score.red.total,
        blue: entry.score.blue.total,
        alliance: entry.alliance ? allianceText(entry.alliance, t) : ''
      }
      return entry.alliance
        ? t('console.match.final', params)
        : t('console.match.finalPlain', params)
    }
  }
}

// 얼라이언스 이름(빨강·파랑)과 그 색 HIVE의 이름(field.hives.*)
export function allianceText(alliance: Alliance, t: TFunction): string {
  return alliance === 'red' ? t('match.alliance.red') : t('match.alliance.blue')
}

function allianceHiveText(alliance: Alliance, t: TFunction): string {
  return alliance === 'red' ? t('field.hives.hiveRed') : t('field.hives.hiveBlue')
}

// G410 사건의 FLOWER 이름: 시즌의 구조물 이름(field/fieldLabels.ts), 풀지 못하면 원래 글자
function foulStructureText(
  entry: Extract<ConsoleBody, { type: 'matchFoul' }>,
  t: TFunction
): string {
  const { structure } = entry
  return structure.kind === 'structure'
    ? overlapTargetLabel(resolveSeason(entry.season), [structure], t)
    : structure.text
}

// G410 사건의 NECTAR 이름: 색을 알면 "빨강 NECTAR"·"파랑 NECTAR"(센서 값 줄의 공 이름과 같은 글자), 모르면 "NECTAR"
function foulNectarText(entry: Extract<ConsoleBody, { type: 'matchFoul' }>, t: TFunction): string {
  if (entry.nectarColor === 'red') return t('hardware.sensorReading.surfaces.balls.nectarRed')
  if (entry.nectarColor === 'blue') return t('hardware.sensorReading.surfaces.balls.nectarBlue')
  return 'NECTAR'
}

// 한 얼라이언스의 득점 내역 한 줄(Console 고른 항목 아래와 검색 글자)
export function allianceScoreLine(alliance: Alliance, score: MatchScore, t: TFunction): string {
  const own = score[alliance]
  return t('console.match.finalLine', {
    alliance: allianceText(alliance, t),
    total: own.total,
    leave: own.leave,
    park: own.park,
    tips: own.tipsAuto + own.tipsTeleop,
    tipPoints: own.tipPoints,
    cellCount: own.cellCount,
    cellPoints: own.cellPoints,
    flowersOwned: own.flowersOwned,
    flowerCount: own.flowerCount,
    flowerPoints: own.flowerPoints,
    bottomNectar: own.bottomNectar,
    bottomNectarPoints: own.bottomNectarPoints,
    gardenCount: own.gardenCount,
    gardenPoints: own.gardenPoints,
    foulPoints: own.foulPoints
  })
}

// 몸체 충돌 겹침 대상의 글자: 벽·구조물은 그 시즌의 이름(field/fieldLabels.ts), 바닥은 collider.target.floor, 몸체는 이름
function collisionTargetText(
  entry: Extract<ConsoleBody, { type: 'collisionOverlap' }>,
  t: TFunction
): string {
  const { target } = entry
  switch (target.kind) {
    case 'wall':
    case 'structure':
      return overlapTargetLabel(resolveSeason(entry.season), [target], t)
    case 'floor':
      return t('collider.target.floor')
    case 'body':
      return target.name
    case 'raw':
      return target.text
  }
}

// 좌표('g:a:v')를 쓰지 않은 이유 문장(console.notices.library.<이유>). Sloth용 FTC Dashboard는 원래 Dashboard를 쓰라는
// 안내를 따로 보인다.
function reasonText(coordinate: string, reason: LibraryReason, t: TFunction): string {
  if (coordinate.split(':')[0] === SLOTHBOARD_GROUP && reason === 'notSupported')
    return t('console.notices.library.slothboard', { coordinate })
  return t(`console.notices.library.${reason}`, { coordinate })
}

// 의존성 보고 좌표 하나의 문장. 처음 받은 해시를 기록하지 못한 것(쓰는 좌표)은 firstUseUnrecorded, FTC Dashboard 대체는
// replaced, 기록한 것은 firstUse.
export function libraryText(library: LibraryEntry, t: TFunction): string {
  const coordinate = coordinateOf(library)
  if (library.status === 'used' || library.status === 'replaced') {
    if (library.integrity === 'firstUseUnrecorded')
      return t('console.notices.library.firstUseUnrecorded', { coordinate })
    if (library.status === 'replaced') return t('console.notices.library.replaced', { coordinate })
    return library.integrity === 'firstUse'
      ? t('console.notices.library.firstUse', { coordinate })
      : coordinate
  }
  return reasonText(coordinate, library.reason, t)
}

// 컴파일 진단에 붙은 라이브러리 안내 문장
export function hintText(hint: DiagnosticHint, t: TFunction): string {
  switch (hint.kind) {
    case 'undeclared':
      return t('console.library.hintUndeclared', { packageName: hint.packageName })
    case 'maybeUndeclared':
      return t('console.library.hintMaybeUndeclared', { packageName: hint.packageName })
    case 'libraryNotLoaded':
      return t('console.library.hintNotLoaded', {
        coordinate: hint.coordinate,
        reason: reasonText(hint.coordinate, hint.reason, t)
      })
    case 'dependencyNotLoaded':
      return t('console.library.hintDependencyNotLoaded', {
        coordinate: hint.coordinate,
        requestedBy: hint.requestedBy,
        reason: reasonText(hint.coordinate, hint.reason, t)
      })
  }
}

// 메인이 JVM을 끝낸 이유(finished killed의 detail, 기계용 키). 그 밖의 detail(crashed의 stderr 끝부분 등)은 그대로 보인다.
export const KILLED_DETAILS = ['stopTimeout', 'stalled', 'shutdownTimeout'] as const
type KilledDetail = (typeof KILLED_DETAILS)[number]

export function finishDetail(reason: ConsoleFinishReason, detail: string, t: TFunction): string {
  if (reason === 'killed' && (KILLED_DETAILS as readonly string[]).includes(detail))
    return t(`play.killedDetail.${detail as KilledDetail}`)
  return detail
}

// 고른 항목 아래에 보이는 전체 글자(검색도 이 글자로 한다). 스택 줄은 UI가 따로 그린다(팀 코드 줄은 누를 수 있게).
export function entryDetailLines(entry: ConsoleEntry, t: TFunction): string[] {
  switch (entry.type) {
    case 'error': {
      const lines = [entryHeadline(entry, t)]
      if (entry.exception) lines.push(`${t('console.exception')}: ${entry.exception}`)
      if (entry.thread) lines.push(`${t('console.thread')}: ${entry.thread}`)
      if (entry.kind === 'stall') lines.push(t('play.stallHint'))
      return lines
    }
    case 'diagnostic': {
      const lines = [entryHeadline(entry, t)]
      if (entry.diagnostic.hint) lines.push(hintText(entry.diagnostic.hint, t))
      if (entry.diagnostic.code) lines.push(`${t('console.code')}: ${entry.diagnostic.code}`)
      return lines
    }
    case 'library': {
      const { library } = entry
      const lines = [entryHeadline(entry, t)]
      if (library.detail) lines.push(`${t('console.library.detail')}: ${library.detail}`)
      if (library.requestedBy.length > 0)
        lines.push(`${t('console.library.requestedBy')}: ${library.requestedBy.join(' → ')}`)
      if (library.requested.length > 1)
        lines.push(`${t('console.library.requested')}: ${library.requested.join(', ')}`)
      if (library.source)
        lines.push(
          `${t('console.library.source')}: ${t(`console.library.sources.${library.source}`)}`
        )
      if (library.integrity)
        lines.push(
          `${t('console.library.integrity')}: ${t(`console.library.integrities.${library.integrity}`)}`
        )
      return lines
    }
    case 'linkWarnings':
      return [
        entryHeadline(entry, t),
        ...entry.warnings.map(
          (warning) =>
            `${t(`console.library.linkKind.${warning.kind}`)}: ${warning.from} → ${warning.target}`
        )
      ]
    case 'finished':
      return entry.detail
        ? [entryHeadline(entry, t), finishDetail(entry.reason, entry.detail, t)]
        : [entryHeadline(entry, t)]
    case 'rrTuning':
      return [entryHeadline(entry, t), t('console.rrTuningHint')]
    case 'matchFinal':
      return [
        entryHeadline(entry, t),
        allianceScoreLine('red', entry.score, t),
        allianceScoreLine('blue', entry.score, t),
        t('console.match.estimateHint')
      ]
    default:
      return [entryHeadline(entry, t)]
  }
}

export function entrySearchText(entry: ConsoleEntry, t: TFunction): string {
  const lines = entryDetailLines(entry, t)
  if (entry.type === 'error') lines.push(...entry.stack.map(frameText))
  return lines.join('\n').toLowerCase()
}

export function visibleEntries(
  entries: readonly ConsoleEntry[],
  show: Record<ConsoleLevel, boolean>,
  query: string,
  t: TFunction
): readonly ConsoleEntry[] {
  const needle = query.trim().toLowerCase()
  if (needle === '' && show.info && show.warning && show.error) return entries
  return entries.filter(
    (entry) => show[entry.level] && (needle === '' || entrySearchText(entry, t).includes(needle))
  )
}

export type ConsoleTarget = { path: string; line: number }

// 항목의 경로를 지금 프로젝트에서 열 수 있는지. 다른 프로젝트의 실행이 남긴 항목은 열지 않는다(같은 상대 경로의
// 다른 파일, 예를 들어 시즌별 사본의 같은 OpMode를 여는 일이 없게).
export function entryInProject(entry: ConsoleEntry, root: string | null | undefined): boolean {
  return root === undefined || entry.root === undefined || entry.root === root
}

// 더블클릭·Enter로 외부 편집기에서 열 곳: 컴파일 진단의 줄, 오류 스택의 첫 팀 코드 줄. TeamCode 밖이거나
// 다른 프로젝트(root를 주면 비교한다)의 항목이면 없다.
export function entryTarget(entry: ConsoleEntry, root?: string | null): ConsoleTarget | null {
  if (!entryInProject(entry, root)) return null
  if (entry.type === 'diagnostic') {
    const { path, line } = entry.diagnostic
    return path ? { path, line: Math.max(1, line) } : null
  }
  if (entry.type === 'error') {
    const frame = entry.stack.find((candidate) => candidate.path !== null)
    return frame?.path ? { path: frame.path, line: Math.max(1, frame.line) } : null
  }
  return null
}

// 더블클릭·Enter(와 [폴더에서 보기])로 파일 관리자에서 보일 파일: 지금 프로젝트의 실행이 남긴 Road Runner 튜닝 결과의
// 절대 경로. 메인이 그 프로젝트의 모의 저장소 안인지 다시 확인한다(revealSimFile).
export function entryRevealFile(entry: ConsoleEntry, root: string | null): string | null {
  if (entry.type !== 'rrTuning' || entry.file === null || root === null) return null
  return entry.root === root ? entry.file : null
}
