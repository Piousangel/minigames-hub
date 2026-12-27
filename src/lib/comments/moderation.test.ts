import { describe, expect, it } from 'vitest'
import { moderateComment } from './moderation'

describe('moderateComment', () => {
  it('allows normal English, Korean, and game-related comments without false positives', () => {
    const clean = [
      { name: 'Alice', text: 'Great classic solitaire layout! Passed level 12 in 40 moves.' },
      { name: 'Bob', text: 'The grass tiles and shell animation look awesome on mobile.' },
      { name: 'Clara', text: 'Shift + arrow keys made my typing test score jump to 92 WPM.' },
      { name: '민수', text: '오늘 데일리 퍼즐 진짜 재밌어요! 3분 만에 클리어했습니다.' },
      { name: 'Anon', text: 'Poker hands in Yacht Dice feel super satisfying.' },
      { name: 'ClassyPlayer', text: 'This assassin chess tactic worked on Hard AI!' },
    ]

    for (const sample of clean) {
      expect(moderateComment(sample), JSON.stringify(sample)).toEqual({ allowed: true })
    }
  })

  it('rejects English profanity including leetspeak and spacing obfuscations', () => {
    for (const text of ['what the fuck', 'f*ck this level', 'sh1t game', 'you are an asshole', 'f u c k']) {
      const res = moderateComment({ name: 'Player', text })
      expect(res.allowed, text).toBe(false)
      if (!res.allowed) {
        expect(res.reason).toBe('profanity')
        expect(res.message.length).toBeGreaterThan(10)
      }
    }
  })

  it('rejects Korean profanity including initial consonants and punctuated obfuscation', () => {
    for (const text of ['씨발 어렵네', '시.발 뭐야', '개새끼네', '이거 ㅂㅅ 같아', 'ㅅㅂ']) {
      const res = moderateComment({ name: '유저', text })
      expect(res.allowed, text).toBe(false)
      if (!res.allowed) {
        expect(res.reason).toBe('profanity')
      }
    }
  })

  it('rejects English and Korean hate speech and slurs', () => {
    for (const text of ['kill yourself', 'heil hitler', '느금마', '한남충 꺼져']) {
      const res = moderateComment({ name: 'Anon', text })
      expect(res.allowed, text).toBe(false)
      if (!res.allowed) {
        expect(res.reason).toBe('hate_speech')
      }
    }
  })

  it('rejects adult and gambling spam in English and Korean', () => {
    for (const text of [
      'claim your free casino bonus today',
      'best online casino slots',
      'check my onlyfans profile',
      '무료 카지노 바카라 추천',
      '안전 사설토토 먹튀검증',
      '출장마사지 조건만남',
    ]) {
      const res = moderateComment({ name: 'Promo', text })
      expect(res.allowed, text).toBe(false)
      if (!res.allowed) {
        expect(res.reason).toBe('adult_gambling_spam')
      }
    }
  })

  it('rejects direct and obfuscated URL spam patterns', () => {
    for (const text of [
      'visit spamdomain.com now',
      'join discord.gg/abc123',
      'go to evil dot com for prizes',
      'h t t p : //bad.example',
      'telegram @fastcash',
      'buy followers cheap',
    ]) {
      const res = moderateComment({ name: 'Anon', text })
      expect(res.allowed, text).toBe(false)
      if (!res.allowed) {
        expect(res.reason).toBe('url_spam')
      }
    }
  })

  it('also moderates the author name field so profanity and spam cannot bypass via name', () => {
    const res1 = moderateComment({ name: 'spam.com', text: 'nice game' })
    expect(res1.allowed).toBe(false)
    if (!res1.allowed) expect(res1.reason).toBe('url_spam')

    const res2 = moderateComment({ name: '씨발놈', text: 'good' })
    expect(res2.allowed).toBe(false)
    if (!res2.allowed) expect(res2.reason).toBe('profanity')
  })
})
