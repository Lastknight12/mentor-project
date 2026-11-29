import { ChevronLeftIcon, ChevronRightIcon } from './Icons.jsx'

function pageList(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1)
  }

  const pages = new Set([1, total, current - 1, current, current + 1])
  if (current <= 3) [2, 3, 4].forEach((page) => pages.add(page))
  if (current >= total - 2) {
    [total - 3, total - 2, total - 1].forEach((page) => pages.add(page))
  }

  const sorted = [...pages]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b)
  const pageItems = []
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) pageItems.push('ellipsis')
    pageItems.push(page)
  })
  return pageItems
}

export function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null

  return (
    <nav className="pagination" aria-label="Пагінація">
      <button
        type="button"
        className="page-arrow"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Попередня сторінка"
      >
        <ChevronLeftIcon />
      </button>
      <div className="page-numbers">
        {pageList(page, totalPages).map((pageItem, index) =>
          pageItem === 'ellipsis' ? (
            <span className="page-ellipsis" key={`ellipsis-${index}`}>
              …
            </span>
          ) : (
            <button
              type="button"
              key={pageItem}
              className={pageItem === page ? 'is-active' : ''}
              onClick={() => onChange(pageItem)}
              aria-current={pageItem === page ? 'page' : undefined}
            >
              {pageItem}
            </button>
          ),
        )}
      </div>
      <button
        type="button"
        className="page-arrow"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label="Наступна сторінка"
      >
        <ChevronRightIcon />
      </button>
    </nav>
  )
}
