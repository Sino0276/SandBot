import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { SEASON_IDS, resolveSeason } from '../../../shared/sim/seasons/seasons'
import { START_FACINGS } from '../../../shared/sim/seasons/startPose'
import { ELEMENT_KINDS } from '../../../shared/sim/worldSpec'
import en from '../i18n/locales/en'
import ko, { type Messages } from '../i18n/locales/ko'
import {
  hiveLabelKey,
  overlapTargetLabel,
  sensorSurfaceLabel,
  seasonLabelKey,
  startPresetLabelKey,
  structureLabelKey,
  tapeLabelKey,
  wallLabelKey,
  zoneLabelKey
} from './fieldLabels'

// K10(spec-4ab §5): 시즌 데이터의 key는 i18n 키라 t()의 타입 검사를 받지 못하므로 여기서 확인한다(hardware/labels.test.ts와
// 같은 방법)

function lookup(messages: Messages, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    return node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined
  }, messages)
}

const keys: string[] = ['field.wallGeneric', 'field.unknownSeason']
for (const id of SEASON_IDS) {
  const spec = resolveSeason(id)
  keys.push(seasonLabelKey(id))
  if (spec.walls) for (const name of Object.values(spec.walls)) keys.push(wallLabelKey(name))
  for (const s of spec.structures) keys.push(structureLabelKey(s.key))
  for (const t of spec.tape) keys.push(tapeLabelKey(t.key))
  for (const z of spec.zones) keys.push(zoneLabelKey(z.key))
  for (const h of spec.hives) keys.push(hiveLabelKey(h.key))
  for (const p of spec.startPresets) keys.push(startPresetLabelKey(p.key))
}
// C10(갈래 C): 로봇 "시작 위치"의 면·얼라이언스 묶음·외곽 줄, 하이어라키 Field 줄
for (const facing of START_FACINGS) keys.push(`inspector.startFacing.${facing}`)
for (const alliance of ['red', 'blue']) keys.push(`inspector.startAlliance.${alliance}`)
keys.push('inspector.startOutline', 'inspector.startFacing.label', 'hierarchy.fieldRow')
// 6c: 센서가 맞은 경기 요소 공의 이름(SurfaceRef 'ball')
for (const kind of ELEMENT_KINDS) keys.push(`hardware.sensorReading.surfaces.balls.${kind}`)

describe('시즌 필드 번역', () => {
  it.each([
    ['ko', ko],
    ['en', en]
  ])('%s에 두 시즌의 모든 key와 시즌 이름이 있다', (_, messages) => {
    const missing = keys.filter((key) => typeof lookup(messages, key) !== 'string')
    expect(missing).toEqual([])
  })
})

describe('overlapTargetLabel', () => {
  // 키를 그대로 돌려주는 t
  const t = ((key: string) => key) as unknown as TFunction

  it('벽은 시즌 벽 이름, 구조물·구역은 key, 같은 글자는 한 번만 처음 순서로', () => {
    const biobuzz = resolveSeason('biobuzz')
    expect(
      overlapTargetLabel(
        biobuzz,
        [
          { kind: 'wall', wall: 'y-' },
          { kind: 'structure', index: 2 },
          { kind: 'structure', index: 4 },
          { kind: 'wall', wall: 'x+' },
          { kind: 'zone', index: 0 }
        ],
        t
      )
    ).toBe('field.walls.red, field.structures.leg, field.walls.audience, field.zones.loadingZone')
    expect(overlapTargetLabel(resolveSeason('none'), [{ kind: 'wall', wall: 'x+' }], t)).toBe(
      'field.wallGeneric'
    )
    expect(overlapTargetLabel(biobuzz, [], t)).toBe('')
  })
})

describe('sensorSurfaceLabel 공(6c)', () => {
  const t = ((key: string) => key) as unknown as TFunction
  const biobuzz = resolveSeason('biobuzz')

  it('공 종류마다 hardware.sensorReading.surfaces.balls.<종류> 키를 쓴다(층 없이 SurfaceRef만으로)', () => {
    for (const element of ELEMENT_KINDS)
      expect(sensorSurfaceLabel(biobuzz, { kind: 'ball', index: 7, element }, t)).toBe(
        `hardware.sensorReading.surfaces.balls.${element}`
      )
    // 시즌과 관계없이 같다(공 번호는 라벨에 쓰지 않는다)
    expect(
      sensorSurfaceLabel(resolveSeason('none'), { kind: 'ball', index: 0, element: 'pollen' }, t)
    ).toBe('hardware.sensorReading.surfaces.balls.pollen')
  })

  it('ko·en 글자: POLLEN, 빨강·파랑 NECTAR', () => {
    expect(ko.hardware.sensorReading.surfaces.balls).toEqual({
      pollen: 'POLLEN',
      nectarRed: '빨강 NECTAR',
      nectarBlue: '파랑 NECTAR'
    })
    expect(en.hardware.sensorReading.surfaces.balls).toEqual({
      pollen: 'POLLEN',
      nectarRed: 'Red NECTAR',
      nectarBlue: 'Blue NECTAR'
    })
  })
})
