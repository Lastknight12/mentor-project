export const MIN_VOTES = 30

export function hasReliableRating(movie) {
  return Boolean(movie?.rating) && (movie.voteCount || 0) >= MIN_VOTES
}

export function ratingLabel(movie) {
  if (hasReliableRating(movie)) return movie.rating.toFixed(1)
  return movie?.rating ? 'Нова' : '—'
}
