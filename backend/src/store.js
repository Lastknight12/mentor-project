import { randomInt, randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { config } from './config.js'

const emptyState = {
  users: [],
  favorites: [],
  reviews: [],
  groupRooms: [],
}

let state = structuredClone(emptyState)
let writeQueue = Promise.resolve()

function normalizeState(value) {
  return {
    users: Array.isArray(value?.users) ? value.users : [],
    favorites: Array.isArray(value?.favorites) ? value.favorites : [],
    reviews: Array.isArray(value?.reviews) ? value.reviews : [],
    groupRooms: Array.isArray(value?.groupRooms) ? value.groupRooms : [],
  }
}

async function persist() {
  const snapshot = JSON.stringify(state, null, 2)
  writeQueue = writeQueue.then(() =>
    writeFile(config.dataFile, snapshot, 'utf8'),
  )
  return writeQueue
}

export async function initStore() {
  await mkdir(path.dirname(config.dataFile), { recursive: true })
  try {
    const raw = await readFile(config.dataFile, 'utf8')
    state = normalizeState(JSON.parse(raw))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    state = structuredClone(emptyState)
    await persist()
  }
}

export function publicUser(user) {
  if (!user) return null
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  }
}

export function findUserByEmail(email) {
  return state.users.find(
    (user) => user.email.toLowerCase() === email.toLowerCase(),
  )
}

export function findUserById(id) {
  return state.users.find((user) => user.id === id)
}

export async function createUser({ name, email, passwordHash }) {
  const user = {
    id: randomUUID(),
    name,
    email: email.toLowerCase(),
    passwordHash,
    createdAt: new Date().toISOString(),
  }
  state.users.push(user)
  await persist()
  return user
}

export function getFavoriteIds(userId) {
  return state.favorites
    .filter((item) => item.userId === userId)
    .map((item) => item.movieId)
}

export function isFavorite(userId, movieId) {
  return state.favorites.some(
    (item) => item.userId === userId && item.movieId === Number(movieId),
  )
}

export async function addFavorite(userId, movieId) {
  const normalizedId = Number(movieId)
  const exists = state.favorites.some(
    (item) => item.userId === userId && item.movieId === normalizedId,
  )
  if (!exists) {
    state.favorites.push({
      userId,
      movieId: normalizedId,
      createdAt: new Date().toISOString(),
    })
    await persist()
  }
  return true
}

export async function removeFavorite(userId, movieId) {
  const normalizedId = Number(movieId)
  const next = state.favorites.filter(
    (item) => !(item.userId === userId && item.movieId === normalizedId),
  )
  if (next.length !== state.favorites.length) {
    state.favorites = next
    await persist()
  }
  return false
}

function mapReview(review) {
  const user = findUserById(review.userId)
  return {
    id: review.id,
    userId: review.userId,
    userName: user?.name || 'Кіноглядач',
    movieId: review.movieId,
    rating: review.rating,
    text: review.text,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  }
}

export function listReviews(movieId) {
  return state.reviews
    .filter((review) => review.movieId === Number(movieId))
    .map(mapReview)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
}

export function getReviewSummary(movieId) {
  const reviews = state.reviews.filter(
    (review) => review.movieId === Number(movieId),
  )
  if (!reviews.length) return { average: 0, count: 0 }
  const total = reviews.reduce((sum, review) => sum + review.rating, 0)
  return {
    average: Math.round((total / reviews.length) * 10) / 10,
    count: reviews.length,
  }
}

export async function upsertReview({ userId, movieId, rating, text }) {
  const normalizedId = Number(movieId)
  const now = new Date().toISOString()
  const existing = state.reviews.find(
    (review) => review.userId === userId && review.movieId === normalizedId,
  )

  if (existing) {
    existing.rating = rating
    existing.text = text
    existing.updatedAt = now
    await persist()
    return mapReview(existing)
  }

  const review = {
    id: randomUUID(),
    userId,
    movieId: normalizedId,
    rating,
    text,
    createdAt: now,
    updatedAt: now,
  }
  state.reviews.push(review)
  await persist()
  return mapReview(review)
}

// ---------- Груповий підбір фільмів ----------
const GROUP_ROOM_LIFETIME_MS = 8 * 60 * 60 * 1000
const GROUP_ROOM_MAX_PARTICIPANTS = 12

function cleanRoomCode(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 6)
}

function getActiveRoom(code) {
  const normalizedCode = cleanRoomCode(code)
  const room = state.groupRooms.find((item) => item.code === normalizedCode)
  if (!room) return null
  if (new Date(room.expiresAt).getTime() <= Date.now()) {
    state.groupRooms = state.groupRooms.filter((item) => item.code !== normalizedCode)
    void persist()
    return null
  }
  return room
}

function uniqueRoomCode() {
  let code
  do {
    code = String(randomInt(100000, 1000000))
  } while (state.groupRooms.some((room) => room.code === code))
  return code
}

function normalizeParticipantName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 24)
}

export async function createGroupRoom(hostName) {
  const name = normalizeParticipantName(hostName)
  if (name.length < 2) throw new Error('Введіть ім’я (від 2 символів)')

  const now = Date.now()
  const hostId = randomUUID()
  const room = {
    code: uniqueRoomCode(),
    hostParticipantId: hostId,
    participants: [
      {
        id: hostId,
        name,
        joinedAt: new Date(now).toISOString(),
        answers: null,
      },
    ],
    recommendations: null,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + GROUP_ROOM_LIFETIME_MS).toISOString(),
  }
  state.groupRooms.push(room)
  await persist()
  return { code: room.code, participantId: hostId }
}

export async function joinGroupRoom(code, participantName) {
  const room = getActiveRoom(code)
  if (!room) return null

  const name = normalizeParticipantName(participantName)
  if (name.length < 2) throw new Error('Введіть ім’я (від 2 символів)')
  if (room.participants.length >= GROUP_ROOM_MAX_PARTICIPANTS) {
    throw new Error('У кімнаті вже максимальна кількість учасників (12)')
  }
  if (room.recommendations) {
    throw new Error('Підбір для цієї кімнати вже завершено')
  }

  const participantId = randomUUID()
  room.participants.push({
    id: participantId,
    name,
    joinedAt: new Date().toISOString(),
    answers: null,
  })
  await persist()
  return { code: room.code, participantId }
}

export function getGroupRoom(code) {
  const room = getActiveRoom(code)
  if (!room) return null
  return room
}

export async function saveGroupAnswers(code, participantId, answers) {
  const room = getActiveRoom(code)
  if (!room) return null
  const participant = room.participants.find((item) => item.id === participantId)
  if (!participant) return null
  if (room.recommendations) throw new Error('Підбір уже завершено — відповіді зафіксовані')

  participant.answers = answers
  await persist()
  return room
}

export async function saveGroupRecommendations(code, recommendations) {
  const room = getActiveRoom(code)
  if (!room) return null
  if (!room.participants.length || room.participants.some((item) => !item.answers)) {
    throw new Error('Ще не всі учасники заповнили анкету')
  }
  if (!room.recommendations) {
    room.recommendations = recommendations
    await persist()
  }
  return room.recommendations
}

export function publicGroupRoom(room, participantId) {
  if (!room) return null
  const participant = room.participants.find((item) => item.id === participantId)
  if (!participant) return null
  return {
    code: room.code,
    createdAt: room.createdAt,
    expiresAt: room.expiresAt,
    participantId,
    isHost: participant.id === room.hostParticipantId,
    myAnswers: participant.answers,
    hasResults: Boolean(room.recommendations),
    allAnswered: room.participants.length > 0 && room.participants.every((item) => Boolean(item.answers)),
    participants: room.participants.map((item) => ({
      id: item.id,
      name: item.name,
      isHost: item.id === room.hostParticipantId,
      hasAnswered: Boolean(item.answers),
    })),
  }
}
