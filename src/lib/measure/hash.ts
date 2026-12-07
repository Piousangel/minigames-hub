import { createHash } from 'node:crypto'

/** 측정 값의 결정적 해시(sha256, JSON.stringify — 키 순서는 측정 함수가 정한다). 스냅숏 손편집을 잡는다. */
export const measuredHash = (values: unknown) => createHash('sha256').update(JSON.stringify(values)).digest('hex')
